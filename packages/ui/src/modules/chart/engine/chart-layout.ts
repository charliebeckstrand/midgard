/**
 * Pure frame layout for the cartesian charts. The plot rectangle sits inside
 * the frame once the y gutter and x-axis band are reserved. The per-category
 * tooltip anchors resolve here too. Kept React-free beside `chart-scale.ts` so
 * the layout math is unit-testable in isolation.
 */

import type { ChartAxisTick } from './chart-axes/axis'
import type { ChartValueAxis, ChartValueAxisId } from './chart-axes/schema'
import {
	AXIS_TITLE_BAND,
	AXIS_TITLE_GAP,
	BAND_EDGE_PAD,
	FLOOR_LABEL_PAD,
	GUTTER_EDGE_PAD,
	GUTTER_GAP,
	GUTTER_MAX,
	LINE_STROKE_WIDTH,
	MARKER_REACH,
	PLOT_TOP_PAD,
	TICK_CHAR_WIDTH,
	X_AXIS_HEIGHT,
} from './chart-constants'
import { hasIsolatedPoint } from './chart-geometry/line'
import type { ChartLabelAxes, ChartLabelFit, ChartLabelKind, labelLayout } from './chart-label-fit'
import {
	clearTicks,
	fitTicks,
	gutterLabelRoom,
	labelFit,
	rowLabels,
	showsLabels,
} from './chart-label-fit'
import type { PlotRect } from './chart-orientation'
import { bandExtent, valueExtent } from './chart-orientation'
import type { BandScale, ValueHeadroom, ValueScale } from './chart-scale'
import { bandScale, tickGap, valueScale } from './chart-scale'
import { categoryStops } from './chart-snap'
import type { ChartTextCut, ChartTextMeasure, TextWidth } from './chart-text-width'
import { TICK_TEXT_STYLE, estimateTextFit, tableTextWidth } from './chart-text-width'
import type { ChartPolicy } from './chart-tier'
import { tickHeight, valueTickTarget } from './chart-tier'
import { timeTicks } from './chart-time'

/**
 * The gutter width a run of tick `labels` needs: the widest label's estimated
 * advance plus the gap and edge slack. The clamp keeps extreme labels from
 * crowding out the plot.
 *
 * The character count rounds up to an even number first. The gutter (and the
 * plot with its right-anchored labels) therefore holds steady when the widest
 * label swings by a single character. A nice-tick axis topping out at `8,000`
 * and one at `40,000` reserve the same width. The gutter steps only once the
 * count grows by two, a change of scale large enough to be worth the reflow.
 * Without it a filter that nudges the magnitude by a digit, or two charts
 * sharing a tile, would slide the plot sideways.
 *
 * @remarks Computed, never measured: value ticks render in tabular figures, so
 * their widest string estimates reliably from its length at {@link
 * TICK_CHAR_WIDTH} per glyph. Ceil plus edge slack: an estimate rounded down
 * clips the widest label against the SVG's own overflow. The even round-up only
 * ever reserves more, so it never clips either. Proportional category labels
 * use {@link labelGutter} instead.
 * @internal
 */
function tickGutter(labels: string[]): number {
	const widest = longestLength(labels)

	// Round the count up to an even number so a one-character swing in the widest
	// label (`8,000` ↔ `40,000`) leaves the gutter where it is (see the doc above).
	const chars = widest + (widest % 2)

	return Math.min(GUTTER_MAX, Math.ceil(chars * TICK_CHAR_WIDTH) + GUTTER_GAP + GUTTER_EDGE_PAD)
}

/**
 * The y gutter for proportional category labels (the band labels of a
 * horizontal chart), from the width that each label draws at. A proportional
 * font has no one advance that bounds every label, so the gutter reads each
 * width and not a count of characters. The widest label ends {@link GUTTER_GAP} before the plot and
 * starts at the frame edge. A label cut to `GUTTER_LABEL_ROOM` keeps the
 * gutter at {@link GUTTER_MAX}.
 *
 * @internal
 */
function labelGutter(labels: string[], width: TextWidth): number {
	const widest = labels.reduce((max, label) => Math.max(max, width(label)), 0)

	return widest > 0 ? Math.min(GUTTER_MAX, Math.ceil(widest) + GUTTER_GAP) : 0
}

/** The character length of the longest label, or 0 for none. @internal */
function longestLength(labels: string[]): number {
	return labels.reduce((longest, label) => Math.max(longest, label.length), 0)
}

/**
 * The gutter that a run of labels needs: the drawn width of each label where
 * `width` is set ({@link labelGutter}), else the estimate for tabular ticks
 * ({@link tickGutter}).
 *
 * @internal
 */
function measureGutter(labels: string[], width: TextWidth | undefined): number {
	return width ? labelGutter(labels, width) : tickGutter(labels)
}

/**
 * Reserves the y gutter and x-axis band inside a `width` × `height` frame and
 * returns the remaining plot rectangle. The gutter holds tabular value ticks,
 * estimated at {@link TICK_CHAR_WIDTH} for each character ({@link tickGutter}).
 *
 * @remarks With `axes` off both reservations collapse and the plot fills the
 * frame.
 * @internal
 */
export function plotRect(
	width: number,
	height: number,
	axes: boolean,
	tickLabels: string[],
): PlotRect {
	const gutter = axes ? tickGutter(tickLabels) : 0

	const axisBand = axes ? X_AXIS_HEIGHT : 0

	return {
		x: gutter,
		y: PLOT_TOP_PAD,
		width: Math.max(0, width - gutter),
		height: Math.max(0, height - PLOT_TOP_PAD - axisBand),
	}
}

/**
 * One placed axis title (value or band): its text, anchor point, and rotation
 * about it.
 * The layout reserves the band the title sits in, so drawing it is a plain
 * `<text>` at the anchor.
 *
 * @internal
 */
export type ChartAxisTitlePlacement = {
	text: string
	x: number
	y: number
	/** Degrees about the anchor: ±90 along a vertical gutter, 0 along a horizontal band. */
	rotate: number
}

/** The frame edge an axis title sits along. @internal */
export type AxisTitleEdge = 'left' | 'right' | 'top' | 'bottom'

/**
 * One axis title, placed in the band that the layout reserved for it along
 * `edge`. A side title rotates into its gutter at the frame edge and centers on
 * the plot height. A top or bottom title centers on the plot width, past the
 * row of its tick labels ({@link X_AXIS_HEIGHT}).
 *
 * @internal
 */
export function axisTitleAt(
	edge: AxisTitleEdge,
	text: string,
	plot: PlotRect,
	frameWidth: number,
): ChartAxisTitlePlacement {
	const midX = plot.x + plot.width / 2

	const midY = plot.y + plot.height / 2

	const half = AXIS_TITLE_BAND / 2

	switch (edge) {
		case 'left':
			return { text, x: half, y: midY, rotate: -90 }
		case 'right':
			return { text, x: frameWidth - half, y: midY, rotate: 90 }
		case 'top':
			return { text, x: midX, y: plot.y - X_AXIS_HEIGHT - half, rotate: 0 }
		case 'bottom':
			return { text, x: midX, y: plot.y + plot.height + X_AXIS_HEIGHT + half, rotate: 0 }
	}
}

/**
 * The axis titles of a layout: one for each edge of `entries` that has a text,
 * in that order ({@link axisTitleAt}).
 *
 * @internal
 */
export function axisTitles(
	entries: readonly (readonly [AxisTitleEdge, string | undefined])[],
	plot: PlotRect,
	frameWidth: number,
): ChartAxisTitlePlacement[] {
	return entries.flatMap(([edge, text]) =>
		text ? [axisTitleAt(edge, text, plot, frameWidth)] : [],
	)
}

/**
 * Everything the cartesian frame parts and marks read once the orientation,
 * sizing, and scales resolve. One shape serves both orientations, so a chart
 * draws from it without knowing which way it faces. Positions are already
 * projected onto their screen axes: value ticks and snap points along the value
 * axis, band ticks and centers along the categorical axis.
 *
 * @internal
 */
export type CartesianLayout = {
	plot: PlotRect
	/** The bottom edge of the plot, where a wash that names no value closes. */
	floor: number
	/** The primary value scale, its range already the correct screen axis; `null` for an empty domain. */
	valueScale: ValueScale | null
	/** The secondary value scale; `null` while nothing binds to it. */
	value2Scale: ValueScale | null
	/** The categorical band, its range already the cross axis. */
	band: BandScale
	/** The primary zero line's position along the value axis: bar baselines and the category axis line. */
	baseline: number
	/** The secondary scale's zero position, for marks bound to it; falls back to `baseline`. */
	value2Baseline: number
	/** Primary value ticks at their value-axis positions. */
	valueTicks: ChartAxisTick[]
	/** Secondary value ticks; empty without a secondary scale. */
	value2Ticks: ChartAxisTick[]
	/**
	 * Whether each value axis draws its tick labels. An axis that draws none
	 * still keeps its ticks, which place the gridlines.
	 */
	valueAxisLabels: Record<ChartValueAxisId, boolean>
	/**
	 * Category labels, thinned, at their band-axis centers. Under an x axis, a
	 * label that would pass an edge of the frame anchors inward ({@link rowLabels}).
	 */
	bandTicks: ChartAxisTick[]
	/**
	 * The fit of the category labels in their room ({@link labelFit}), or
	 * `undefined` where no fit gives labels that a reader can use, or where the
	 * band row does not draw.
	 */
	bandFit: ChartLabelFit | undefined
	/**
	 * Whether the value labels clear each other. A vertical value axis drops
	 * ticks until its labels keep their gap, so its labels always clear. A
	 * horizontal value axis is `false` where no tick count gives labels that
	 * clear each other in their row ({@link clearTicks}). The value axes then
	 * draw no labels.
	 */
	valueClear: boolean
	/** Each category's band center: the crosshair's and tooltip's band snap. */
	bandPositions: number[]
	/** Per category, the visible series' value-axis positions: the value crosshair's snap targets. */
	snapPoints: number[][]
	/**
	 * Per category, the series index behind each {@link CartesianLayout.snapPoints}
	 * stop, in the same order. The keyboard cursor's value lane therefore maps back
	 * to the series it sits on. A gap drops a series from both, keeping them
	 * aligned.
	 */
	snapSeries: number[][]
	/** The axis titles (value and band), placed inside their reserved bands; empty without titles. */
	titles: ChartAxisTitlePlacement[]
}

/** One value axis's resolved layout inputs: domain candidates, pins, formatter, and title. @internal */
export type ChartValueAxisInput = {
	/** Every candidate value feeding this axis's domain (already stack-summed where stacked). */
	domainValues: number[]
	/** Domain floor override, pinned exactly. */
	min?: number
	/** Domain ceiling override, pinned exactly. */
	max?: number
	/** Whole-number ticks: the tick step is at least 1. */
	integer?: boolean
	/** The spacing of the axis. The caller resolves it to linear on a stacked chart. */
	scale?: ChartValueAxis['scale']
	format: (value: number) => string
	title?: string
}

/**
 * The box that a layout fills, and what the policy of the frame decides for
 * its axes. The drawing of a chart gives its box and policy here as they are.
 *
 * @internal
 */
export type LayoutFrame = {
	width: number
	height: number
	/** Whether the axis chrome draws. */
	axes: boolean
	/**
	 * The policy of the frame. A value axis across the plot (horizontal) and a
	 * time axis aim for its `tickTarget`. A vertical value axis aims for the gap
	 * on its own length instead ({@link valueTickTarget}), in a frame no taller
	 * than the `height` of the policy ({@link tickHeight}), and reads `0` as
	 * spark.
	 */
	policy: Pick<ChartPolicy, 'tickTarget' | 'height'> &
		Partial<Pick<ChartPolicy, 'width' | 'fitHeight'>>
	/**
	 * The axes that show their tick labels ({@link labelLayout}). Absent, both
	 * axes show labels. Under `'x'` no value axis draws labels,
	 * and the value gutters give their room to the plot. Under `'y'` the band
	 * row drops, and its height goes to the plot. The value gutter keeps a floor
	 * pad there for its zero label. Under `'none'` neither axis draws labels,
	 * and each gives its room to the plot.
	 */
	labeled?: ChartLabelAxes
	/**
	 * Whether the chart chose to show the labels of one axis only
	 * ({@link labelLayout}). Under `'y'` the secondary value axis then draws
	 * labels only where the primary has no scale.
	 */
	oneAxis?: boolean
}

/**
 * The px by which the box of `frame` passes the box of its policy, along each
 * axis. The box of the policy is at the floor of the width on the ladder. A
 * label fit reads each length less this slack. Thus a label changes only where
 * the box passes a step. A frame with no policy width has no slack.
 *
 * @internal
 */
export function fitSlack(frame: Pick<LayoutFrame, 'width' | 'height' | 'policy'>): {
	x: number
	y: number
} {
	const { width = frame.width, height, fitHeight = height } = frame.policy

	return { x: Math.max(0, frame.width - width), y: Math.max(0, frame.height - fitHeight) }
}

/** The resolved inputs both {@link verticalLayout} and {@link horizontalLayout} read. @internal */
export type CartesianLayoutInput = {
	zeroBaseline: boolean
	/**
	 * The primary value axis. Like {@link CartesianLayoutInput.value2} it is only
	 * passed while something binds to it. The primary is also the default home,
	 * so it stays on whenever no secondary axis exists.
	 */
	value?: ChartValueAxisInput
	/**
	 * The secondary value axis. It is only passed once something binds to the
	 * axis: a visible `y2`-bound series, a `y2` reference, or a domain pin.
	 */
	value2?: ChartValueAxisInput
	/** The category label per row: the band axis, and the gutter estimate when horizontal. */
	categories: string[]
	/**
	 * The drawn category label. `cut` gives the fit of a label in a room, which
	 * the label fit of each layout reads ({@link labelFit}). `width` gives the
	 * width of a label: the horizontal layout sizes its left gutter to it, and
	 * `fit` gives the label as it draws there, cut with an ellipsis to the
	 * gutter. The vertical layout reads no `fit`: a name draws cut to the
	 * width of its fit after the layout ({@link bandCutWidth}). Unset, each layout estimates the labels
	 * at {@link TICK_CHAR_WIDTH} for each character, and the horizontal layout
	 * draws them whole.
	 */
	bandLabel?: ChartTextMeasure
	/**
	 * The kind of the category labels: `'ordered'` for dates and numbers, which
	 * thin, and `'names'` for text, which cuts and never thins.
	 */
	bandKind: ChartLabelKind
	/**
	 * The band (category) axis's title, drawn past its labels with a band reserved
	 * for it. It sits under them when vertical, and rotates into the left gutter
	 * when horizontal. Already gated by the tier's title budget, so a set value
	 * always draws.
	 */
	bandTitle?: string
	/**
	 * Each row's instant as epoch ms, in row order (`null` where unparseable), when
	 * the band axis is a time axis; `undefined` leaves it categorical.
	 */
	times?: (number | null)[]
	/**
	 * The place of each row in time ({@link timePlaces}), for a vertical chart.
	 * `undefined` leaves the rows evenly spaced. Only a bar chart is horizontal,
	 * and its rows are evenly spaced.
	 */
	places?: readonly number[]
	/**
	 * BCP 47 tag for the time axis's calendar ticks: it sets both their label
	 * format and the first weekday a week tick floors to. `undefined` falls back
	 * to the runtime locale.
	 */
	locale?: string
	/**
	 * IANA zone of the time axis's calendar ticks: the boundaries they fall on
	 * and their labels. `undefined` falls back to the runtime zone.
	 */
	timeZone?: string
	count: number
	/** Visible series' values with their axis binding, series-major: the per-category snap points. */
	visibleValues: VisibleValues[]
	/**
	 * How far, in px, the chart's widest mark paints past its data coordinate: a
	 * point marker's ring edge, a line stroke's half-width. With the axis chrome
	 * off (spark, or an explicit axes-less frame) both layouts reserve it on every
	 * plot edge. An extreme's mark then clears the frame, which the gutters and
	 * bands would otherwise absorb it into. `0` (bars, cells: marks that end at
	 * their
	 * coordinate) reserves nothing.
	 * @defaultValue 0
	 */
	markInset?: number
	/**
	 * Pixels of room to keep between each data extreme and its unpinned
	 * value-axis edge, for the value label there (`valueLabelHeadroom` gives it).
	 * The line, area, and combo charts set it when they draw single-series point
	 * labels. Unset, every other chart reserves nothing.
	 */
	valueHeadroom?: ValueHeadroom
	/**
	 * Pixels of room to keep past the end of the value axis, out of the plot: at
	 * the top of a vertical chart, and at the right of a horizontal one. A
	 * callout past a mark at the end of the axis draws in it. The value domain
	 * does not change, so a pinned `max` stays the end of the axis.
	 * @defaultValue 0
	 */
	endRoom?: number
}

/** One visible series, as {@link markReach} reads it. @internal */
type ReachSeries = { swatch: 'rect' | 'line'; values: readonly (number | null)[] }

/**
 * How far the marks of the visible series paint past their data coordinate:
 * the {@link CartesianLayoutInput.markInset} of every cartesian chart. A bar
 * ends at its coordinate, so only a line series counts. Its reach is the edge
 * of the marker ring where a marker draws, else the half-width of the stroke.
 * A marker draws at each point under `points`, and at each point with a gap on
 * each side. A stack counts a gap as zero, so its only such point is the point
 * of a single category. With no line series, the reach is `0`.
 *
 * @internal
 */
export function markReach(
	visible: readonly ReachSeries[],
	points: boolean | undefined,
	stacked: boolean,
): number {
	const lines = visible.filter((series) => series.swatch === 'line')

	if (lines.length === 0) return 0

	const isolated = lines.some((series) =>
		stacked ? series.values.length === 1 : hasIsolatedPoint(series.values),
	)

	return points || isolated ? MARKER_REACH : LINE_STROKE_WIDTH / 2
}

/**
 * The mark reach each plot edge reserves: the input's {@link
 * CartesianLayoutInput.markInset}, and only without the axis chrome. The
 * gutters and bands of a framed chart absorb the overhang themselves.
 *
 * @internal
 */
function getMarkPad(input: CartesianLayoutInput, frame: LayoutFrame): number {
	return frame.axes ? 0 : (input.markInset ?? 0)
}

/**
 * The band axis's edge inset. A framed chart holds its end categories a fixed
 * {@link BAND_EDGE_PAD} margin off the plot's sides. An edge label therefore
 * never crowds the value gutter, and the endpoint marks breathe. A spark chart
 * insets by its mark reach ({@link getMarkPad}) instead, just clearing an
 * endpoint marker.
 *
 * @internal
 */
function getBandPad(input: CartesianLayoutInput, frame: LayoutFrame): number {
	return frame.axes ? BAND_EDGE_PAD : getMarkPad(input, frame)
}

/**
 * The length that the band centers spread over: the axis less the band inset at
 * both ends, as {@link markInsetRange} gives it. The label fit reads this
 * length, not the plot length. Labels that fit the plot length can thus sit
 * closer than one slot apart.
 *
 * @internal
 */
function bandSpan(input: CartesianLayoutInput, frame: LayoutFrame, axisLength: number): number {
	const [from, to] = markInsetRange([0, axisLength], getBandPad(input, frame))

	return to - from
}

/**
 * Insets both ends of a screen range, ascending or descending. It holds the
 * span where the range is too narrow to seat both insets, since a clipped mark
 * beats an inverted scale.
 *
 * @internal
 */
function markInsetRange(range: [number, number], inset: number): [number, number] {
	if (inset <= 0) return range

	const [from, to] = range

	const direction = Math.sign(to - from)

	const insetFrom = from + direction * inset

	const insetTo = to - direction * inset

	return Math.sign(insetTo - insetFrom) === direction ? [insetFrom, insetTo] : range
}

/**
 * One visible series feeding the snap targets: its per-row values, the axis it
 * reads against, and its own series index. The position snap points and the
 * parallel series-index map therefore read from one source and stay aligned.
 *
 * @internal
 */
export type VisibleValues = {
	values: (number | null)[]
	axis: ChartValueAxisId
	/** The series' index in the caller's list: what the keyboard cursor maps a stop back to. */
	index: number
}

/** Value ticks placed along the value axis by the scale's own map. @internal */
export function buildValueTicks(
	scale: ValueScale | null,
	format: (value: number) => string,
): ChartAxisTick[] {
	// Keyed by the value, not the mapped `at`: a zero-height plot maps every tick
	// onto one coordinate, so `at` collides there while the value stays distinct
	// (two ticks share a value only on a zero-span domain, which yields one tick).
	return (scale?.ticks ?? []).map((tick) => ({
		at: scale?.map(tick) ?? 0,
		label: format(tick),
		key: tick,
	}))
}

/** The snap targets of a layout: {@link CartesianLayout.snapPoints} and {@link CartesianLayout.snapSeries}. @internal */
type SnapTargets = Pick<CartesianLayout, 'snapPoints' | 'snapSeries'>

/**
 * Per category, the visible finite values in value-axis position (the snap
 * targets), and the series index behind each stop in the same order. Each
 * series projects through the scale of its own axis, so the crosshair, the
 * tooltip, and the keyboard cursor of a dual-axis chart land on the drawn
 * marks. {@link categoryStops} builds the two lists.
 *
 * @internal
 */
function buildSnap(
	scales: ValueScales,
	count: number,
	visibleValues: VisibleValues[],
): SnapTargets {
	if (!scales.y && !scales.y2) return { snapPoints: [], snapSeries: [] }

	const { points, series } = categoryStops(
		count,
		visibleValues.map((entry) => entry.index),
		(order, index) => {
			const entry = visibleValues[order]

			const scale = entry && scales[entry.axis]

			const value = entry?.values[index]

			return scale && value != null && Number.isFinite(value) ? scale.map(value) : null
		},
	)

	return { snapPoints: points, snapSeries: series }
}

/** Every category's band center, along the band axis. @internal */
function bandCenters(band: BandScale, count: number): number[] {
	const centers = new Array<number>(count)

	for (let index = 0; index < count; index++) centers[index] = band.center(index)

	return centers
}

/**
 * Each category label at its band center.
 *
 * @internal
 */
export function categoryTicks(categories: readonly string[], band: BandScale): ChartAxisTick[] {
	// Keyed by the category index, not the band center `at`: a zero-width band
	// collapses every center onto one coordinate, so `at` collides while the index
	// stays the category's stable identity across resizes and thinning changes.
	return categories.map((label, index) => ({ at: band.center(index), label, key: index }))
}

/** The estimate of the cut of a label, before a measure ({@link TICK_CHAR_WIDTH} for each character). @internal */
const estimateCut: ChartTextCut = (text, maxWidth) =>
	estimateTextFit(text, TICK_CHAR_WIDTH, maxWidth)

/**
 * The labels that the band axis can draw, each at its place: the
 * calendar-boundary ticks of a time axis, where the input carries row
 * instants that span an axis, else each category label at its band center.
 * One calendar tick does not show the order of the axis, so the axis then
 * reads as its category labels.
 *
 * Both orientations share it. The band scale's range already faces the right
 * screen axis, so the tick positions land correctly either way.
 *
 * @internal
 */
function bandLabelTicks(
	input: CartesianLayoutInput,
	frame: LayoutFrame,
	band: BandScale,
	axisLength: number,
): ChartAxisTick[] {
	const ticks = input.times
		? timeTicks({
				times: input.times,
				band,
				tickTarget: frame.policy.tickTarget,
				axisLength: bandSpan(input, frame, axisLength),
				locale: input.locale,
				timeZone: input.timeZone,
			})
		: null

	return ticks && ticks.length > 1 ? ticks : categoryTicks(input.categories, band)
}

/**
 * The fit of the band labels that `ticks` hold along `axisLength` px of band
 * axis ({@link labelFit}). The labels share the span of the band centers.
 * `across` is the room of a label in a gutter, where the labels stack down the
 * axis.
 *
 * @internal
 */
function bandLabelFit(
	input: CartesianLayoutInput,
	frame: LayoutFrame,
	ticks: readonly ChartAxisTick[],
	axisLength: number,
	across?: number,
): ChartLabelFit | undefined {
	return labelFit(
		{
			kind: input.bandKind,
			labels: ticks.map((tick) => tick.label),
			length: bandSpan(input, frame, axisLength),
			across,
		},
		input.bandLabel?.cut ?? estimateCut,
	)
}

/** One value axis's scale over its inputs, or `null` when nothing yields a domain. @internal */
function buildValueScale(
	axis: ChartValueAxisInput | undefined,
	range: [number, number],
	tickTarget: number,
	zeroBaseline: boolean,
	headroom?: ValueHeadroom,
): ValueScale | null {
	if (!axis) return null

	return valueScale(axis.scale, {
		values: axis.domainValues,
		range,
		tickTarget,
		zeroBaseline,
		min: axis.min,
		max: axis.max,
		integer: axis.integer,
		headroom,
	})
}

/** Both value scales resolved over one shared screen range. @internal */
type ValueScales = Record<ChartValueAxisId, ValueScale | null>

/**
 * A value axis's gutter: its tick labels plus, where titled, the title band and
 * a gap between the title and the labels. The gap keeps the two from crowding.
 * It is `0` with the axis off.
 *
 * @internal
 */
function valueGutter(on: boolean, ticks: ChartAxisTick[], title: string | undefined): number {
	if (!on) return 0

	return (
		tickGutter(ticks.map((tick) => tick.label)) + (title ? AXIS_TITLE_BAND + AXIS_TITLE_GAP : 0)
	)
}

/**
 * Whether each value axis of a `frame` draws its tick labels, from whether
 * each axis has a scale (`y`, `y2`). Where the band axis shows labels alone,
 * or no axis does, no value axis draws labels. Where the chart chose the
 * value axis alone, the secondary value axis stands in only where the
 * primary has no scale.
 *
 * @internal
 */
function getValueAxisLabels(
	frame: LayoutFrame,
	y: boolean,
	y2: boolean,
): Record<ChartValueAxisId, boolean> {
	const on = frame.axes && showsLabels(frame.labeled, 'y')

	return { y: on && y, y2: on && y2 && (!frame.oneAxis || !y) }
}

/** The zero position of `scale`, else of `other`, else the plot-edge fallback. @internal */
function getZero(scale: ValueScale | null, other: ValueScale | null, edge: number): number {
	return scale?.map(0) ?? other?.map(0) ?? edge
}

/**
 * The titles of the two value axes along `edges`, for {@link axisTitles}. An
 * axis takes its title only where it draws its tick labels.
 *
 * @internal
 */
function valueTitles(
	input: CartesianLayoutInput,
	labels: Record<ChartValueAxisId, boolean>,
	edges: readonly [AxisTitleEdge, AxisTitleEdge],
): [AxisTitleEdge, string | undefined][] {
	return [
		[edges[0], labels.y ? input.value?.title : undefined],
		[edges[1], labels.y2 ? input.value2?.title : undefined],
	]
}

/** Both value scales of a layout and their formatted ticks, against one resolved range. @internal */
type ValueAxes = Pick<CartesianLayout, 'valueScale' | 'value2Scale' | 'valueTicks' | 'value2Ticks'>

/**
 * Both value scales and their tick labels over one screen `range`. Both
 * layouts read it. The vertical layout resolves it above the band row, and
 * the tick labels then size the gutters.
 *
 * @internal
 */
function buildValueAxes(
	input: CartesianLayoutInput,
	range: [number, number],
	tickTarget: number,
): ValueAxes {
	const valueScale = buildValueScale(
		input.value,
		range,
		tickTarget,
		input.zeroBaseline,
		input.valueHeadroom,
	)

	const value2Scale = buildValueScale(
		input.value2,
		range,
		tickTarget,
		input.zeroBaseline,
		input.valueHeadroom,
	)

	const valueTicks =
		valueScale && input.value ? buildValueTicks(valueScale, input.value.format) : []

	const value2Ticks =
		value2Scale && input.value2 ? buildValueTicks(value2Scale, input.value2.format) : []

	return { valueScale, value2Scale, valueTicks, value2Ticks }
}

/**
 * The tick target of a vertical value axis ({@link valueTickTarget}). It reads
 * `span`, the range over the band row, or the range over a standing row where
 * the row drops (`drawBand` is `false`). A dropped row gives its length to the
 * plot and not to the ticks. Thus the step changes in one direction as the box
 * shrinks. A frame taller than the height of its policy gives its excess to
 * the plot and not to the ticks ({@link tickHeight}).
 *
 * @internal
 */
function verticalTickTarget(
	input: CartesianLayoutInput,
	frame: LayoutFrame,
	span: [number, number],
	drawBand: boolean,
): number {
	const { zeroBaseline, valueHeadroom } = input

	const floor = drawBand || !frame.axes ? span[0] : frame.height - X_AXIS_HEIGHT

	const excess = frame.height - tickHeight(frame.height, frame.policy)

	const range: [number, number] = [floor - excess, span[1]]

	return valueTickTarget(range[0] - range[1], frame.policy.tickTarget, (target) =>
		Math.min(
			tickGap(buildValueScale(input.value, range, target, zeroBaseline, valueHeadroom)),
			tickGap(buildValueScale(input.value2, range, target, zeroBaseline, valueHeadroom)),
		),
	)
}

/**
 * The default layout: value on y with the scales filling the height above the
 * x-axis band, categories across x. The scales resolve from the frame height
 * first, so their tick labels can size the side gutters before the plot rect
 * exists. The right gutter appears only once a right scale resolves.
 *
 * The category labels then fit the room that the gutters leave
 * ({@link labelFit}), and a label at an edge of the frame anchors inward
 * ({@link rowLabels}). A label fit with no labels that a reader can use draws
 * no labels. The chooser then lays the chart out again without the band row
 * ({@link labelLayout}).
 *
 * @internal
 */
export function verticalLayout(input: CartesianLayoutInput, frame: LayoutFrame): CartesianLayout {
	const { count, places } = input

	const { axes, width, height } = frame

	// The band row draws where the band axis shows labels. Dropped, it still
	// leaves a floor pad so the value gutter's zero label clears the frame, and
	// nothing at all without axes.
	const drawBand = axes && showsLabels(frame.labeled, 'x')

	// The band axis titles only when its labels draw; the title band adds under them.
	const bandTitle = drawBand ? input.bandTitle : undefined

	const titleBand = bandTitle ? AXIS_TITLE_BAND : 0

	const floorPad = axes ? FLOOR_LABEL_PAD : 0

	const axisBandHeight = drawBand ? X_AXIS_HEIGHT + titleBand : floorPad

	// Without the axis chrome the marks border the frame directly, so each edge
	// reserves the widest mark's painted reach instead: the floor takes it whole
	// where the band row would have been; the top pad already seats a marker, so
	// it only ever widens.
	const markPad = getMarkPad(input, frame)

	// The top of the plot: the pad that seats the top tick label, or the room
	// past the end of the value axis where it is more.
	const top = Math.max(PLOT_TOP_PAD, input.endRoom ?? 0)

	const range: [number, number] = axes
		? [height - axisBandHeight, top]
		: [height - markPad, Math.max(top, markPad)]

	const tickTarget = verticalTickTarget(input, frame, range, drawBand)

	const { valueScale, value2Scale, valueTicks, value2Ticks } = buildValueAxes(
		input,
		range,
		tickTarget,
	)

	const valueAxisLabels = getValueAxisLabels(frame, valueScale !== null, value2Scale !== null)

	// Each side reserves its own gutter (tick labels plus a title band where a
	// title is set), so the plot narrows only for the chrome actually drawn.
	const leftGutter = valueGutter(valueAxisLabels.y, valueTicks, input.value?.title)

	const rightGutter = valueGutter(valueAxisLabels.y2, value2Ticks, input.value2?.title)

	const plot: PlotRect = {
		x: leftGutter,
		y: top,
		width: Math.max(0, width - leftGutter - rightGutter),
		height: Math.max(0, height - top - axisBandHeight),
	}

	const band = bandScale({
		count,
		places,
		range: markInsetRange(bandExtent('vertical', plot), getBandPad(input, frame)),
	})

	// The labels fit the plot of the box of the policy ({@link fitSlack}). The
	// step of the labels clears on a band over that plot. The labels then place
	// at the band of the plot.
	const slackX = fitSlack(frame).x

	const fitWidth = Math.max(0, plot.width - slackX)

	const cut = input.bandLabel?.cut ?? estimateCut

	const fitBand = bandScale({
		count,
		places,
		range: markInsetRange([plot.x, plot.x + fitWidth], getBandPad(input, frame)),
	})

	const fitBandTicks = drawBand ? bandLabelTicks(input, frame, fitBand, fitWidth) : []

	const fitRow = drawBand
		? rowLabels(
				fitBandTicks,
				bandLabelFit(input, frame, fitBandTicks, fitWidth),
				input.bandKind,
				cut,
				width - slackX,
			)
		: undefined

	const row = fitRow
		? rowLabels(
				bandLabelTicks(input, frame, band, fitWidth),
				fitRow.fit,
				input.bandKind,
				cut,
				width,
			)
		: undefined

	const scales: ValueScales = { y: valueScale, y2: value2Scale }

	const floor = plot.y + plot.height

	return {
		plot,
		floor,
		valueScale,
		value2Scale,
		band,
		baseline: getZero(valueScale, value2Scale, floor),
		value2Baseline: getZero(value2Scale, valueScale, floor),
		valueTicks,
		value2Ticks,
		valueAxisLabels,
		bandTicks: row?.ticks ?? [],
		bandFit: row?.fit,
		valueClear: true,
		bandPositions: bandCenters(band, count),
		...buildSnap(scales, count, input.visibleValues),
		// A rotated title in each titled value gutter, and the band title under its labels.
		titles: axisTitles(
			[...valueTitles(input, valueAxisLabels, ['left', 'right']), ['bottom', bandTitle]],
			plot,
			width,
		),
	}
}

/** A probe scale's ticks paired with their formatter: the end-label inset inputs. @internal */
export type ValueAxisProbe = { ticks: number[]; format: (value: number) => string }

/**
 * A range-free probe of one value axis: its resolved ticks and formatter, or
 * `null` when nothing yields a domain. Tick values are range-independent, so
 * the probe answers both what the end labels need and whether the axis exists
 * before the plot is known.
 *
 * @internal
 */
function buildProbe(
	axis: ChartValueAxisInput | undefined,
	tickTarget: number,
	zeroBaseline: boolean,
): ValueAxisProbe | null {
	const scale = buildValueScale(axis, [0, 1], tickTarget, zeroBaseline)

	return scale && axis ? { ticks: scale.ticks, format: axis.format } : null
}

/**
 * Insets a horizontal value axis's screen range so its end tick labels fit
 * inside the frame instead of overhanging it. Those labels draw centered on their
 * axis bands. The right end borders the frame edge, so it always reserves the
 * last label's half-width. The left end reserves the first label's only when the
 * category gutter can't already absorb it.
 *
 * With two axes each end takes the wider of the two labels. A frame too narrow
 * to seat both keeps the span, since a clipped label beats an inverted axis.
 * The scatter x axis insets through it too, which also seats its extreme discs
 * off the frame edge.
 *
 * @internal
 */
export function valueAxisRange(probes: ValueAxisProbe[], span: [number, number]): [number, number] {
	const half = (tick: number, format: (value: number) => string) =>
		(format(tick).length * TICK_CHAR_WIDTH) / 2 + GUTTER_EDGE_PAD

	const live = probes.filter((probe) => probe.ticks.length > 0)

	if (live.length === 0) return span

	const [from, to] = span

	const insetFrom = Math.max(
		from,
		...live.map((probe) => half(probe.ticks[0] as number, probe.format)),
	)

	const insetTo =
		to - Math.max(...live.map((probe) => half(probe.ticks.at(-1) as number, probe.format)))

	return insetFrom < insetTo ? [insetFrom, insetTo] : span
}

/** The width of a tick label as it draws, from the table of text widths. @internal */
export const tickLabelWidth = tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH).width

/**
 * The horizontal layout's left gutter: the label gutter plus a title band
 * where the axis is titled. The label gutter is the widest band label of
 * `ticks` as it draws, or none where no label draws.
 *
 * @internal
 */
function horizontalBandGutter(
	input: CartesianLayoutInput,
	ticks: readonly ChartAxisTick[],
	bandTitle: string | undefined,
): number {
	const labels =
		ticks.length > 0
			? measureGutter(
					ticks.map((tick) => tick.label),
					input.bandLabel?.width,
				)
			: 0

	return labels + (bandTitle ? AXIS_TITLE_BAND + AXIS_TITLE_GAP : 0)
}

/**
 * The height of the band of a horizontal value axis: its row of tick labels,
 * and its title band where the axis has a title, or none without labels.
 *
 * @internal
 */
function valueBand(labeled: boolean, axis: ChartValueAxisInput | undefined): number {
	if (!labeled) return 0

	return X_AXIS_HEIGHT + (axis?.title ? AXIS_TITLE_BAND : 0)
}

/** The value axes of a layout that draws no value labels. @internal */
const NO_VALUE_LABELS: Record<ChartValueAxisId, boolean> = { y: false, y2: false }

/**
 * The transposed layout: value on x with the scales filling the plot width,
 * categories down y. The band labels (not the value ticks) line the left
 * gutter, and they are known up front. The plot rect therefore resolves first,
 * and the value scales fill the width it leaves. They are inset so the end
 * labels clear the frame. The secondary axis's labels line a band above the
 * plot (the transpose of the vertical layout's right gutter), and the band is
 * reserved only once its probe resolves. Where no tick count clears the value
 * labels, the value axes draw no labels, and their rows stay. The chooser
 * then lays the chart out again without them ({@link labelLayout}).
 *
 * @internal
 */
export function horizontalLayout(input: CartesianLayoutInput, frame: LayoutFrame): CartesianLayout {
	const { count } = input

	const { axes, width, height } = frame

	// The band labels line the left gutter here; a dropped band frees it. Its
	// title, when set, rides a rotated band past them at the far left (the
	// transpose of the vertical value title).
	const drawBand = axes && showsLabels(frame.labeled, 'x')

	const bandTitle = drawBand ? input.bandTitle : undefined

	const valueProbe = buildProbe(input.value, frame.policy.tickTarget, input.zeroBaseline)

	const value2Probe = buildProbe(input.value2, frame.policy.tickTarget, input.zeroBaseline)

	// A probe resolves where its scale does, so it gives which axes label
	// before the scales exist.
	const valueAxisLabels = getValueAxisLabels(frame, valueProbe !== null, value2Probe !== null)

	// Each value band holds the tick labels of its axis, so an axis that stands
	// down (nothing binds to it, or the box labels another axis) reserves no
	// band, as the vertical gutters do.
	const bottomBand = valueBand(valueAxisLabels.y, input.value)

	const topBand = valueBand(valueAxisLabels.y2, input.value2)

	const plotHeight = Math.max(0, height - PLOT_TOP_PAD - topBand - bottomBand)

	const plotY = PLOT_TOP_PAD + topBand

	// The band runs down the plot, so it resolves before the gutter that its
	// labels size.
	const band = bandScale({
		count,
		range: markInsetRange([plotY, plotY + plotHeight], getBandPad(input, frame)),
	})

	// The labels fit the box of the policy ({@link fitSlack}).
	const slack = fitSlack(frame)

	const fitHeight = Math.max(0, plotHeight - slack.y)

	const labelTicks = drawBand ? bandLabelTicks(input, frame, band, fitHeight) : []

	// Each label stacks in a row of the plot, and takes a share of the frame width.
	const bandFit = drawBand
		? bandLabelFit(input, frame, labelTicks, fitHeight, gutterLabelRoom(width - slack.x))
		: undefined

	const bandTicks = fitTicks(labelTicks, bandFit)

	const gutter = horizontalBandGutter(input, bandTicks, bandTitle)

	const plot: PlotRect = {
		x: gutter,
		y: plotY,
		width: Math.max(0, width - gutter - (input.endRoom ?? 0)),
		height: plotHeight,
	}

	const span = valueExtent('horizontal', plot)

	// Without the axis chrome the marks border the frame directly, so both layouts
	// reserve the widest mark's painted reach on every plot edge: here the value
	// axis runs across and the band down, the transpose of the vertical layout's.
	const markPad = getMarkPad(input, frame)

	// The value labels center on their ticks, so without axes there is nothing to
	// reserve for and the scales fill the whole span, less the marks' own reach.
	// Only an axis with labels has end labels to clear the frame. The end labels
	// change with the tick count, so the range insets at each target.
	const axesAt = (target: number, along: [number, number] = span) => {
		const probes = [
			valueAxisLabels.y ? buildProbe(input.value, target, input.zeroBaseline) : null,
			valueAxisLabels.y2 ? buildProbe(input.value2, target, input.zeroBaseline) : null,
		].filter((probe) => probe !== null)

		const range = axes ? valueAxisRange(probes, along) : markInsetRange(along, markPad)

		return { target, ...buildValueAxes(input, range, target) }
	}

	// The value labels share a row, so they thin to fewer ticks until they clear
	// each other, as the x labels of a point chart do. They clear along the span
	// of the box of the policy ({@link fitSlack}). An axis that draws no labels
	// clears at the target of the policy.
	const fitSpan: [number, number] = [span[0], Math.max(span[0], span[1] - slack.x)]

	const cleared = clearTicks(
		(target) => axesAt(target, fitSpan),
		(placed) => [
			...(valueAxisLabels.y ? [placed.valueTicks] : []),
			...(valueAxisLabels.y2 ? [placed.value2Ticks] : []),
		],
		frame.policy.tickTarget,
		tickLabelWidth,
	)

	const { valueScale, value2Scale, valueTicks, value2Ticks } = axesAt(
		cleared?.target ?? frame.policy.tickTarget,
	)

	const valueLabels = cleared ? valueAxisLabels : NO_VALUE_LABELS

	const scales: ValueScales = { y: valueScale, y2: value2Scale }

	// Each label as it draws, cut to its gutter.
	const drawn = input.bandLabel?.fit

	return {
		plot,
		floor: plot.y + plot.height,
		valueScale,
		value2Scale,
		band,
		baseline: getZero(valueScale, value2Scale, plot.x),
		value2Baseline: getZero(value2Scale, valueScale, plot.x),
		valueTicks,
		value2Ticks,
		valueAxisLabels: valueLabels,
		bandTicks: drawn ? bandTicks.map((tick) => ({ ...tick, label: drawn(tick.label) })) : bandTicks,
		bandFit,
		valueClear: cleared !== undefined,
		bandPositions: bandCenters(band, count),
		...buildSnap(scales, count, input.visibleValues),
		// The value titles under the bottom axis and over the top one, and the band
		// title rotated in the far-left gutter, past its labels.
		titles: axisTitles(
			[...valueTitles(input, valueLabels, ['bottom', 'top']), ['left', bandTitle]],
			plot,
			width,
		),
	}
}
