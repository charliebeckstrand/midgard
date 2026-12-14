/**
 * The text that a cartesian chart places in its plot: the callouts, the
 * standing reference labels, and the point value labels. One function places
 * them, so the measured drawing and the prepaint read the same placement. The
 * measured frame gives the measured chart, and the prepaint gives each drawing
 * of its step search.
 */

import type { Vec } from '../../../plot/coords'
import { resolveOption } from '../../../utilities/resolve-option'
import type { ChartValueAxisId } from './chart-axes/schema'
import type { CartesianDrawing } from './chart-cartesian/drawing'
import type { DrawnSeries } from './chart-cartesian/series'
import type { BarMark, BarValueLabelPosition, BarValueLabels } from './chart-geometry/bar'
import { barValueLabels } from './chart-geometry/bar'
import type { PlacedCallout } from './chart-geometry/callout'
import { placeCallouts } from './chart-geometry/callout'
import type { LabelBox, LabelLine, PlacedValueLabel } from './chart-geometry/label'
import { ruleBox } from './chart-geometry/label'
import type { ChartLineSeries } from './chart-geometry/line'
import type { Occupant, PlotOccupancy } from './chart-geometry/occupancy'
import { occupy, plotOccupancy } from './chart-geometry/occupancy'
import type { ChartOrientation, PlotRect } from './chart-orientation'
import { crossOrientation } from './chart-orientation'
import type { ChartReferenceLine } from './chart-reference'
import { isCallout, isCategoryReference } from './chart-reference'
import type { ChartReferenceFrame, StandingReferenceLabel } from './chart-reference-lines'
import { placeReferenceLabels, rulePosition } from './chart-reference-lines'
import type { ChartValueLabelOptions } from './chart-value-labels'
import { cartesianValueLabels } from './chart-value-labels'
import type { CartesianChart } from './use-chart-cartesian'

/**
 * The part of a cartesian chart that its plot text reads: the drawing, the
 * reference rules, and the text widths. The measured chart is one, and the
 * prepaint gives one for each drawing of its search.
 *
 * @internal
 */
export type PlotTextFrame = ChartReferenceFrame &
	Pick<
		CartesianChart,
		| 'tier'
		| 'width'
		| 'height'
		| 'bandPositions'
		| 'baseline'
		| 'drawn'
		| 'callouts'
		| 'listedReferences'
		| 'hidden'
		| 'axes'
		| 'valueAxisLabels'
	>

/**
 * What the marks of a chart put in its plot before the frame places a text.
 *
 * @internal
 */
export type PlotTextMarks = {
	/** The box of each drawn bar, and of each bar value ({@link ChartCartesianFrameProps.occupants}). */
	occupants?: readonly Occupant[]
	/**
	 * The drawn line and area series, which carry the point value labels
	 * ({@link ChartCartesianFrameProps.valueLabels}).
	 */
	lines?: readonly ChartLineSeries[]
	/**
	 * Per category, the value-axis position of each drawn edge that the
	 * keyboard stops read. The callouts sit past them.
	 */
	focusPoints: readonly (readonly number[])[]
}

/**
 * The text of a plot, and the space that the plot then holds.
 *
 * @internal
 */
export type PlotText = {
	callouts: PlacedCallout[]
	/** The standing reference labels, aligned with the `references` prop ({@link placeReferenceLabels}). */
	referenceLabels: (StandingReferenceLabel | null)[] | undefined
	/** The placed point value labels. */
	pointLabels: PlacedValueLabel[]
	/** The visible line and area series, or `undefined` where the chart draws none. */
	labelled: ChartLineSeries[] | undefined
	/** The point markers of the visible series. The reference rules break around them. */
	points: Vec[] | undefined
	/** The plot with its marks, its rules, and each text but the point labels. */
	space: PlotOccupancy
}

/** The standing reference labels with no settings: each shows its value. @internal */
const REFERENCE_LABEL_DEFAULTS = { value: true }

/** A series with no values, which labels nothing. Only a stale index reads it. @internal */
const NO_VALUES: { values: (number | null)[]; axis: ChartValueAxisId } = { values: [], axis: 'y' }

/**
 * The point markers that a list of line and area series draws: each point of a
 * series with markers on, and each isolated point of a series with them off,
 * as the marks draw them. @internal
 */
function drawnPoints(list: readonly ChartLineSeries[]): Vec[] {
	return list.flatMap(({ markers, geometry }) => (markers ? geometry.points : geometry.isolated))
}

/**
 * The lines that a list of line and area series draws: each run of two points
 * or more, and whether it curves. The reference labels keep clear of them.
 * @internal
 */
function drawnLines(list: readonly ChartLineSeries[]): LabelLine[] {
	return list.flatMap(({ geometry }) =>
		geometry.runs
			.filter((run) => run.length > 1)
			.map((run) => ({ points: run, smooth: geometry.smooth })),
	)
}

/**
 * The box of each drawn reference rule of `references`, with no thickness. A
 * callout draws no rule, so it takes none.
 *
 * @internal
 */
function drawnRules(
	frame: PlotTextFrame,
	references: readonly ChartReferenceLine[] | undefined,
): LabelBox[] {
	const { orientation, plot } = frame

	return (references ?? []).flatMap((line, index) => {
		const at = isCallout(line) ? null : rulePosition(frame, line, index)

		if (at === null) return []

		return [
			ruleBox(at, isCategoryReference(line) ? crossOrientation(orientation) : orientation, plot),
		]
	})
}

/**
 * The box that keeps the annotations past the marks, the callouts and the
 * outside bar values: the drawing, less the side past the floor of the value
 * axis, where the category labels or the axis band sit. So a badge under a
 * falling mark at a pinned `min` stays in the plot, and a value over a bar at
 * a pinned `max` can take the room over the plot.
 *
 * @internal
 */
export function annotationFrame(
	plot: PlotRect,
	box: { width: number; height: number },
	orientation: ChartOrientation,
): PlotRect {
	return orientation === 'vertical'
		? { x: 0, y: 0, width: box.width, height: plot.y + plot.height }
		: { x: plot.x, y: 0, width: box.width - plot.x, height: box.height }
}

/**
 * The `labels.values` switch of a chart that draws bars: off, on, or on at a
 * `position` along each bar.
 *
 * @internal
 */
export type BarValueSwitch = boolean | { position?: BarValueLabelPosition } | undefined

/** What the value labels of the bars read, apart from the drawing. @internal */
export type BarValueOptions = {
	/** The `labels.values` prop. */
	values: BarValueSwitch
	stacked: boolean
	formatAxisValue: CartesianChart['formatAxisValue']
	hidden: ReadonlySet<number>
}

/** No value labels: the labels of a chart with `labels.values` off. @internal */
const NO_BAR_VALUES: BarValueLabels = { placement: null, labels: [] }

/**
 * The value labels of the bars of a drawing, in the format of the axis of each
 * series. The spark tier draws none. The measured marks and the prepaint read
 * the same labels. A bar chart and a combo chart share it.
 *
 * @param marks - The bars, series-major, aligned with `entries`.
 * @param entries - The drawn bar series.
 * @internal
 */
export function barValues(
	marks: readonly (readonly (BarMark | null)[])[],
	entries: readonly DrawnSeries[],
	drawing: CartesianDrawing,
	{ values, stacked, formatAxisValue, hidden }: BarValueOptions,
): BarValueLabels {
	if (!values || drawing.tier === 'spark') return NO_BAR_VALUES

	const { orientation } = drawing

	return barValueLabels(
		marks,
		// A hidden series stays drawn while its bars shrink, and its labels go at once,
		// as the point labels of the frame do.
		entries.map(({ meta }) =>
			hidden.has(meta.index)
				? []
				: meta.values.map((value) => (value === null ? null : formatAxisValue(value, meta.axis))),
		),
		{
			orientation,
			position: typeof values === 'object' ? values.position : undefined,
			stacked,
			// The box that an outside value stays in.
			frame: annotationFrame(drawing.plot, drawing, orientation),
		},
	)
}

/**
 * Places the text of a plot, in the order of `LABEL_RULES`
 * (`chart-geometry/occupancy.ts`). The list of the plot starts with the
 * marks, the points, the lines, and the rules. The callouts place first,
 * past the drawn edges of `marks.focusPoints`, and then the standing
 * reference labels, which keep off the badges. The point labels place last,
 * and drop where they meet a callout or a reference label. The spark tier
 * draws no label, so it places none. Without the `labels.references` switch,
 * a category rule stands its label, and a value rule on a value axis that
 * draws no tick labels stands its value.
 *
 * @param labels - The `labels` prop of the chart.
 * @internal
 */
export function plotText(
	frame: PlotTextFrame,
	references: ChartReferenceLine[] | undefined,
	labels: ChartValueLabelOptions | undefined,
	marks: PlotTextMarks,
): PlotText {
	const spark = frame.tier === 'spark'

	const labelOptions = resolveOption(labels?.references, REFERENCE_LABEL_DEFAULTS)

	// A hidden series drops its labels and its points at once, though the layout
	// holds its place while its marks play their exit.
	const labelled = marks.lines?.filter((entry) => !frame.hidden.has(entry.index))

	const points = labelled && drawnPoints(labelled)

	const marked = plotOccupancy({
		occupants: marks.occupants,
		points,
		lines: labelled && drawnLines(labelled),
		rules: drawnRules(frame, references),
	})

	const callouts = placeCallouts(
		frame.callouts,
		{ bandPositions: frame.bandPositions, points: marks.focusPoints, baseline: frame.baseline },
		frame.orientation,
		annotationFrame(frame.plot, frame, frame.orientation),
		marked,
	)

	const called = occupy(
		marked,
		'callout',
		callouts.map((callout) => callout.box),
	)

	const referenceLabels = placeReferenceLabels(
		frame,
		references,
		{
			values: labelOptions !== null && !spark,
			categories: !spark,
			withValue: (labelOptions ?? REFERENCE_LABEL_DEFAULTS).value,
			listed: frame.listedReferences,
			// A value axis that draws no tick labels, where the axes draw.
			bare: {
				y: frame.axes && !spark && !frame.valueAxisLabels.y,
				y2: frame.axes && !spark && !frame.valueAxisLabels.y2,
			},
		},
		called,
	)

	const space = occupy(
		called,
		'reference-label',
		referenceLabels?.flatMap((placed) => (placed ? [placed.box] : [])) ?? [],
	)

	const pointLabels =
		labelled && !spark
			? cartesianValueLabels(
					frame,
					labels,
					labelled,
					// The drawn series, not the raw metas: on a log axis a value at or below
					// zero is a gap there, so the values align with the drawn points.
					labelled.map(
						(entry) =>
							frame.drawn.find(({ meta }) => meta.index === entry.index)?.meta ?? NO_VALUES,
					),
					space,
				)
			: []

	return { callouts, referenceLabels, pointLabels, labelled, points, space }
}
