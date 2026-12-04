/**
 * The drawing of a cartesian chart at one box: the layout, and each part that
 * the chart derives from it at that box. One function makes the drawing, so
 * the measured chart and the prepaint read the same steps. Only the box and
 * the widths of the band labels differ: the measured chart gives the box of
 * its element and the widths that the browser measures, and the prepaint
 * gives each box of its search and the table of text widths.
 */

import type { ChartCartesianAxesOptions } from '../chart-axes/schema'
import { GUTTER_LABEL_ROOM, LABEL_CHAR_WIDTH, TICK_CHAR_WIDTH } from '../chart-constants'
import {
	type BandLabel,
	bandLabelRoom,
	type CartesianLayout,
	type CartesianLayoutInput,
	horizontalLayout,
	verticalLayout,
} from '../chart-layout'
import type { ChartOrientation } from '../chart-orientation'
import type { ValueHeadroom } from '../chart-scale'
import type { SeriesMeta } from '../chart-series'
import { TICK_TEXT_STYLE, tableTextWidth } from '../chart-text-width'
import { type ChartPolicy, type ChartTier, labelAxis } from '../chart-tier'
import { buildCategoryGrid, buildGrid, type ResolvedValueAxes } from './axes'
import { type DrawnSeries, drawnSeries } from './series'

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
	orientation: ChartOrientation
	/** The `axes` intent of the caller. */
	draw: boolean
	axes: Partial<ChartCartesianAxesOptions>
	/**
	 * The axis that keeps its tick labels where the box has room for one axis
	 * only: the `priority` of the `axes` of the caller, else the default of
	 * the chart.
	 */
	priorityAxis: 'x' | 'y'
	/** The visible series as they plot. */
	plotted: SeriesMeta[]
	/** Whether the category axis rules at the zero of the value scale. */
	zeroRule: boolean
	/** The value axes at the number format and the titles of a policy. */
	valueAxes: (policy: Pick<ChartPolicy, 'compactFormat' | 'axisTitles'>) => ResolvedValueAxes
	/** The room that the callouts take at a tier. The spark tier draws no callout. */
	room: (tier: ChartTier) => CalloutRoom
}

/**
 * The axis of a cartesian chart that keeps its tick labels where the box has
 * room for one axis only. A `requested` axis wins. At `'auto'`, a category axis
 * keeps its labels, since a mark with no name cannot be read. A date axis
 * (`dated`) reads in order, and the tooltip gives each date, so the value axis
 * keeps them.
 *
 * @param requested - The `priority` of the `axes` of the caller.
 * @internal
 */
export function cartesianPriorityAxis(
	requested: 'auto' | 'x' | 'y' | undefined,
	dated: boolean,
): 'x' | 'y' {
	if (requested === 'x' || requested === 'y') return requested

	return dated ? 'y' : 'x'
}

/** The box of a drawing, and the policy of the frame at that box. @internal */
export type CartesianBox = { width: number; height: number; policy: ChartPolicy }

/**
 * The drawing of a cartesian chart at a box. A vertical chart thins its band
 * labels by their whole widths, and cuts them to their room after
 * ({@link fitBandLabels}). A horizontal chart cuts its labels to its gutter
 * here.
 *
 * @param bandLabel - The widths of the band labels, and their fit to the
 * gutter of a horizontal chart.
 * @internal
 */
export function cartesianDrawing(
	source: CartesianSource,
	box: CartesianBox,
	bandLabel: BandLabel,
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
		dates: source.input.times !== undefined,
	}
}

/** The layout of a chart at a box: the source, joined with what the policy of the box decides. @internal */
function cartesianLayout(
	source: CartesianSource,
	{ width, height, policy }: CartesianBox,
	axes: boolean,
	bandLabel: BandLabel,
): CartesianLayout {
	const input = {
		...source.input,
		...source.valueAxes(policy),
		...source.room(policy.tier),
		bandLabel,
	}

	const frame = { width, height, axes, policy, labelAxis: labelAxis(policy, source.priorityAxis) }

	return source.orientation === 'horizontal'
		? horizontalLayout(input, frame)
		: verticalLayout(input, frame)
}

/** What a chart draws on its layout ({@link DrawingRules}). @internal */
function drawingRules(
	source: CartesianSource,
	layout: CartesianLayout,
	{ grid }: ChartPolicy,
): DrawingRules {
	return {
		drawn: drawnSeries(source.plotted, layout),
		gridPositions: buildGrid(source.axes, layout, grid),
		categoryGridPositions: buildCategoryGrid(source.axes, layout, source.input.count, grid),
		categoryBaseline: source.zeroRule ? layout.baseline : undefined,
	}
}

/**
 * A vertical drawing with each band label cut to its room by `fit`. A wrapped
 * label fits each of its lines.
 *
 * @internal
 */
export function fitBandLabels<L extends CartesianLayout>(
	layout: L,
	fit: (text: string) => string,
): L {
	return {
		...layout,
		bandTicks: layout.bandTicks.map((tick) =>
			tick.lines
				? { ...tick, lines: tick.lines.map((line) => fit(line)) }
				: { ...tick, label: fit(tick.label) },
		),
	}
}

/**
 * The drawing of a chart at a box that no element has yet, for the prepaint.
 * The table of text widths takes the place of the measure, which is what the
 * first render of the measured chart reads. A horizontal chart cuts its labels
 * to its gutter, and a vertical chart cuts them to their room.
 *
 * @internal
 */
export function tableDrawing(source: CartesianSource, box: CartesianBox): CartesianDrawing {
	if (source.orientation === 'horizontal') {
		return cartesianDrawing(
			source,
			box,
			tableTextWidth(TICK_TEXT_STYLE, LABEL_CHAR_WIDTH, GUTTER_LABEL_ROOM),
		)
	}

	const drawing = cartesianDrawing(source, box, tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH))

	const room = bandLabelRoom(drawing.bandTicks, box.width)

	return fitBandLabels(drawing, tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH, room).fit)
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
