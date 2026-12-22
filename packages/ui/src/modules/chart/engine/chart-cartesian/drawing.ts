/**
 * The drawing of a cartesian chart at one box: the layout, and each part that
 * the chart derives from it at that box. One function makes the drawing, so
 * the measured chart and the prepaint read the same steps. Only the box and
 * the widths of the band labels differ: the measured chart gives the box of
 * its element and the widths that the browser measures, and the prepaint
 * gives each box of its search and the table of text widths.
 */

import type { ChartCartesianAxesOptions } from '../chart-axes/schema'
import { LABEL_CHAR_WIDTH, TICK_CHAR_WIDTH } from '../chart-constants'
import type { ChartLabelAxes, ChartLabelShown, labelFit, labelSurvivor } from '../chart-label-fit'
import { gutterLabelRoom, labelLayout } from '../chart-label-fit'
import type { CartesianLayout, CartesianLayoutInput } from '../chart-layout'
import { horizontalLayout, verticalLayout } from '../chart-layout'
import type { ChartOrientation } from '../chart-orientation'
import type { ValueHeadroom } from '../chart-scale'
import type { SeriesMeta } from '../chart-series'
import type { ChartTextMeasure } from '../chart-text-width'
import { TICK_TEXT_STYLE, tableTextWidth } from '../chart-text-width'
import type { ChartPolicy, ChartTier } from '../chart-tier'
import type { ResolvedValueAxes } from './axes'
import { buildCategoryGrid, buildGrid } from './axes'
import type { DrawnSeries } from './series'
import { drawnSeries } from './series'

/**
 * What the box of a drawing decides about the chart, apart from the layout.
 *
 * @internal
 */
export type DrawingFrame = {
	/** The width of the drawing box in px. */
	width: number
	/** The height of the drawing box in px. */
	height: number
	/** Which way the chart faces: the parts of the frame read it to draw the transpose. */
	orientation: ChartOrientation
	/**
	 * The anatomy tier of the box: the `data-tier` styling hook, and the summary
	 * behind the axis, band, and format budgets of the layout.
	 */
	tier: ChartTier
	/**
	 * Whether the axis chrome draws: the `axes` intent of the caller, stood down
	 * at the spark tier, so that a bare sparkline shows its marks alone.
	 */
	axes: boolean
	/**
	 * Whether the band labels are dates. A date label waits for hydration
	 * (CONVENTIONS §3.13), so the prepaint draws none of them.
	 */
	dates: boolean
}

/**
 * What a drawing draws on its layout: the series that take marks, and the
 * rules of the plot.
 *
 * @internal
 */
export type DrawingRules = {
	/**
	 * The visible series that take marks, each with the scale and the baseline
	 * that it draws through ({@link drawnSeries}). The geometry, the fills, and
	 * the value labels of a chart read this one list, so their indices stay
	 * aligned.
	 */
	drawn: DrawnSeries[]
	/**
	 * The positions of the gridlines along the value axis, with the participation
	 * of each axis applied. The `grid` switch of the chart still gates the layer.
	 */
	gridPositions: number[]
	/**
	 * The positions of the category dividers along the band axis: one for each
	 * boundary between two rows. Empty unless the category axis sets a
	 * `separator`.
	 */
	categoryGridPositions: number[]
	/** The line style of the category dividers, or `undefined` for no dividers. */
	categorySeparator: 'solid' | 'dashed' | undefined
	/**
	 * Where the category axis rules: the zero of the value scale for a `'zero'`
	 * rule on a domain that holds zero, else `undefined`, for the plot floor.
	 */
	categoryBaseline: number | undefined
}

/**
 * A cartesian chart laid out at one box: the layout ({@link cartesianLayout}),
 * what the box decides ({@link drawingFrame}), and what the chart draws on the
 * layout ({@link drawingRules}).
 *
 * @internal
 */
export type CartesianDrawing = CartesianLayout & DrawingFrame & DrawingRules

/** The room that the callouts take, as the layout reads it. @internal */
export type CalloutRoom = Pick<CartesianLayoutInput, 'endRoom' | 'valueHeadroom'>

/**
 * The fields of the layout input that change with the box: what its policy
 * decides, and the widths of the band labels.
 *
 * @internal
 */
type BoxInput = 'value' | 'value2' | 'bandTitle' | 'bandLabel' | 'endRoom' | 'valueHeadroom'

/**
 * What the drawing of a cartesian chart reads that does not change with its
 * box. The parts that change with the policy of the box are functions of it.
 *
 * @internal
 */
export type CartesianSource = {
	/** The input of the layout, less the fields that change with the box. */
	input: Omit<CartesianLayoutInput, BoxInput>
	/** Whether the band labels are dates ({@link DrawingFrame.dates}). */
	dates: boolean
	orientation: ChartOrientation
	/** The `axes` intent of the caller. */
	draw: boolean
	axes: Partial<ChartCartesianAxesOptions>
	/**
	 * The axis that keeps its tick labels where the box has no room for the
	 * labels of both axes: the `priority` of the `axes` of the caller
	 * ({@link labelSurvivor}).
	 */
	priority: 'x' | 'y' | false | undefined
	/** The visible series as they plot. */
	plotted: SeriesMeta[]
	/** Whether the category axis rules at the zero of the value scale. */
	zeroRule: boolean
	/** The value axes at the number format and the titles of a policy. */
	valueAxes: (policy: Pick<ChartPolicy, 'compactFormat' | 'axisTitles'>) => ResolvedValueAxes
	/** The room that the callouts take at a tier. The spark tier draws no callout. */
	room: (tier: ChartTier) => CalloutRoom
}

/** The box of a drawing, and the policy of the frame at that box. @internal */
export type CartesianBox = { width: number; height: number; policy: ChartPolicy }

/**
 * The drawing of a cartesian chart at a box. The band labels fit their room
 * ({@link labelFit}). A vertical chart cuts its names to the width of their
 * fit after ({@link bandCutWidth}), and a horizontal chart cuts them to its
 * gutter here.
 *
 * @param bandLabel - The widths and the cuts of the band labels, and their fit
 * to the gutter of a horizontal chart.
 * @internal
 */
export function cartesianDrawing(
	source: CartesianSource,
	box: CartesianBox,
	bandLabel: ChartTextMeasure,
): CartesianDrawing {
	const frame = drawingFrame(source, box)

	const layout = cartesianLayout(source, box, frame.axes, bandLabel)

	return { ...layout, ...frame, ...drawingRules(source, layout, box.policy) }
}

/** What the box decides about a chart ({@link DrawingFrame}). @internal */
function drawingFrame(
	source: CartesianSource,
	{ width, height, policy }: CartesianBox,
): DrawingFrame {
	return {
		width,
		height,
		orientation: source.orientation,
		tier: policy.tier,
		axes: source.draw && policy.tier !== 'spark',
		dates: source.dates,
	}
}

/**
 * The layout of a chart at a box: the source, joined with what the policy of
 * the box decides. The labels of both axes draw where both fit. Else one axis
 * shows its labels alone ({@link labelLayout}).
 *
 * @internal
 */
function cartesianLayout(
	source: CartesianSource,
	{ width, height, policy }: CartesianBox,
	axes: boolean,
	bandLabel: ChartTextMeasure,
): CartesianLayout {
	const input = {
		...source.input,
		...source.valueAxes(policy),
		...source.room(policy.tier),
		bandLabel,
	}

	const layout = source.orientation === 'horizontal' ? horizontalLayout : verticalLayout

	const layoutAt = (labeled: ChartLabelAxes, oneAxis: boolean) =>
		layout(input, { width, height, axes, policy, labeled, oneAxis })

	// The spark tier and an `axes={false}` chart draw no labels, so no axis gives way.
	if (!axes) return layoutAt('both', false)

	return labelLayout(
		{ kinds: { x: source.input.bandKind, y: 'ordered' }, priority: source.priority },
		layoutAt,
		labelsShown,
	)
}

/** Whether each axis of a layout shows its labels: the band labels on x, and the value labels on y. @internal */
function labelsShown(layout: CartesianLayout): ChartLabelShown {
	return { x: layout.bandFit !== undefined, y: layout.valueClear }
}

/** What a chart draws on its layout ({@link DrawingRules}). @internal */
function drawingRules(
	source: CartesianSource,
	layout: CartesianLayout,
	policy: ChartPolicy,
): DrawingRules {
	const grid = source.draw && policy.grid

	return {
		drawn: drawnSeries(source.plotted, layout),
		gridPositions: buildGrid(source.axes, layout, grid),
		categoryGridPositions: buildCategoryGrid(source.axes, layout, source.input.count, grid),
		categorySeparator: source.axes.x?.separator,
		categoryBaseline: source.zeroRule ? layout.baseline : undefined,
	}
}

/**
 * The width that each band label of a vertical drawing draws cut to: the
 * width of the fit of a name. An ordered label thins and never cuts, so it
 * draws whole, even where its measure is wider than the estimate that fitted
 * it, as for a calendar tick that the measure does not hold.
 *
 * @internal
 */
export function bandCutWidth(source: CartesianSource, layout: CartesianLayout): number | undefined {
	return source.input.bandKind === 'names' ? layout.bandFit?.width : undefined
}

/**
 * A vertical drawing with each band label cut to its room by `fit`.
 *
 * @internal
 */
export function fitBandLabels<L extends CartesianLayout>(
	layout: L,
	fit: (text: string) => string,
): L {
	return {
		...layout,
		bandTicks: layout.bandTicks.map((tick) => ({ ...tick, label: fit(tick.label) })),
	}
}

/**
 * The drawing of a chart at a box that no element has yet, for the prepaint.
 * The table of text widths takes the place of the measure, which is what the
 * first render of the measured chart reads. A horizontal chart cuts its labels
 * to its gutter, and a vertical chart cuts its names to the width of their
 * fit ({@link bandCutWidth}).
 *
 * @internal
 */
export function tableDrawing(source: CartesianSource, box: CartesianBox): CartesianDrawing {
	if (source.orientation === 'horizontal') {
		return cartesianDrawing(
			source,
			box,
			tableTextWidth(TICK_TEXT_STYLE, LABEL_CHAR_WIDTH, gutterLabelRoom(box.policy.width)),
		)
	}

	const drawing = cartesianDrawing(source, box, tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH))

	return fitBandLabels(
		drawing,
		tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH, bandCutWidth(source, drawing)).fit,
	)
}

/**
 * The room that the callouts take at each tier: `room` above the spark tier,
 * and only the headroom of the chart (`own`) at the spark tier, which draws
 * no callout.
 *
 * @internal
 */
export function calloutRoomAt(
	room: CalloutRoom,
	own: ValueHeadroom | undefined,
): (tier: ChartTier) => CalloutRoom {
	const spark: CalloutRoom = { endRoom: 0, valueHeadroom: own }

	return (tier) => (tier === 'spark' ? spark : room)
}
