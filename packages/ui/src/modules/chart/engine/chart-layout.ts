/**
 * Pure frame layout for the cartesian charts. The plot rectangle sits inside
 * the frame once the y gutter and x-axis band are reserved. The per-category
 * tooltip anchors resolve here too. Kept React-free beside `chart-scale.ts` so
 * the layout math is unit-testable in isolation.
 */

import type { ChartAxisTick } from './chart-axes/axis'
import type { ChartCategoryAxis, ChartValueAxis, ChartValueAxisId } from './chart-axes/schema'
import {
	AXIS_TITLE_BAND,
	AXIS_TITLE_GAP,
	BAND_EDGE_PAD,
	BAND_LABEL_HEIGHT,
	FLOOR_LABEL_PAD,
	GUTTER_EDGE_PAD,
	GUTTER_GAP,
	GUTTER_MAX,
	LINE_STROKE_WIDTH,
	MARKER_REACH,
	PLOT_TOP_PAD,
	TICK_CHAR_WIDTH,
	TICK_ROTATION_ANGLE,
	TICK_ROTATION_HEIGHT,
	TICK_WRAP_LINES,
	X_AXIS_HEIGHT,
} from './chart-constants'
import { hasIsolatedPoint } from './chart-geometry/line'
import { bandExtent, type PlotRect, valueExtent } from './chart-orientation'
import {
	type BandScale,
	bandScale,
	tickGap,
	type ValueHeadroom,
	type ValueScale,
	valueScale,
} from './chart-scale'
import { categoryStops } from './chart-snap'
import { estimateTextWrap, type TextWidth } from './chart-text-width'
import { type ChartBandAxisMode, type ChartPolicy, tickHeight, valueTickTarget } from './chart-tier'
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
 * The y gutter for proportional category labels (the heatmap's rows), from the
 * width that each label draws at. A proportional font has no one advance that
 * bounds every label, so the gutter reads each width and not a count of
 * characters. The widest label ends {@link GUTTER_GAP} before the plot and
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
 * The width of the widest label in `labels`: the drawn width where `width` is
 * set, else the estimate at {@link TICK_CHAR_WIDTH} for each character.
 *
 * @internal
 */
function widestLabel(labels: string[], width: TextWidth | undefined): number {
	if (!width) return longestLength(labels) * TICK_CHAR_WIDTH

	return labels.reduce((widest, label) => Math.max(widest, width(label)), 0)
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
 * returns the remaining plot rectangle.
 *
 * @remarks With `axes` off both reservations collapse and the plot fills the
 * frame.
 * @param labelWidth - The drawn width of a gutter label. Set, the gutter holds
 * proportional category labels ({@link labelGutter}). Unset, it holds tabular
 * value ticks, estimated at {@link TICK_CHAR_WIDTH} for each character.
 * @internal
 */
export function plotRect(
	width: number,
	height: number,
	axes: boolean,
	tickLabels: string[],
	labelWidth?: TextWidth,
): PlotRect {
	const gutter = axes ? measureGutter(tickLabels, labelWidth) : 0

	const axisBand = axes ? X_AXIS_HEIGHT : 0

	return {
		x: gutter,
		y: PLOT_TOP_PAD,
		width: Math.max(0, width - gutter),
		height: Math.max(0, height - PLOT_TOP_PAD - axisBand),
	}
}

/**
 * The category indexes whose labels fit along an axis without colliding: every
 * label when there is room, else every nth (thinned by default). `slot` is one
 * label's footprint along the axis with a breath of air. The same math
 * therefore thins by row width (value on x) or by column height (categories
 * down y). A vertical chart opted into `'rotate'` or `'wrap'`
 * ({@link ChartCategoryAxis.tickLayout}) tilts or wraps instead of thinning
 * once the same fit check fails (see {@link willThin}).
 *
 * @internal
 */
export function thinned(count: number, axisLength: number, slot: number): number[] {
	const kept: number[] = []

	if (count <= 0) return kept

	const nth = Math.ceil(count / labelFit(axisLength, slot))

	for (let index = 0; index < count; index += nth) kept.push(index)

	return kept
}

/**
 * How many labels of `slot` room fit along a `axisLength` axis: at least one.
 * The one fit rule that {@link thinned} and {@link willThin} read.
 *
 * @internal
 */
function labelFit(axisLength: number, slot: number): number {
	return Math.max(1, Math.floor(axisLength / Math.max(1, slot)))
}

/**
 * Whether `count` labels collide at `slot` room along a `axisLength` axis. It
 * is the same fit check {@link thinned} thins by, exposed so a caller can tilt
 * instead of thin before the ticks are placed.
 *
 * @internal
 */
function willThin(count: number, axisLength: number, slot: number): boolean {
	return count > labelFit(axisLength, slot)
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
 * `labelBand` that its tick labels take.
 *
 * @internal
 */
export function axisTitleAt(
	edge: AxisTitleEdge,
	text: string,
	plot: PlotRect,
	frameWidth: number,
	labelBand: number = X_AXIS_HEIGHT,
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
			return { text, x: midX, y: plot.y - labelBand - half, rotate: 0 }
		case 'bottom':
			return { text, x: midX, y: plot.y + plot.height + labelBand + half, rotate: 0 }
	}
}

/**
 * The axis titles of a layout: one for each edge of `entries` that has a text,
 * in that order ({@link axisTitleAt}). The `labelBand` moves only a top or a
 * bottom title.
 *
 * @internal
 */
export function axisTitles(
	entries: readonly (readonly [AxisTitleEdge, string | undefined])[],
	plot: PlotRect,
	frameWidth: number,
	labelBand?: number,
): ChartAxisTitlePlacement[] {
	return entries.flatMap(([edge, text]) =>
		text ? [axisTitleAt(edge, text, plot, frameWidth, labelBand)] : [],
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
	/** Category labels, thinned, at their band-axis centers. */
	bandTicks: ChartAxisTick[]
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

/** A drawn category label: its width, and its text as it draws. @internal */
export type BandLabel = { width: TextWidth; fit: (label: string) => string }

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
	 * spark. Its `bandAxis` thins the category labels, or drops the band row
	 * (`'off'`) in a short frame and gives its height to the plot. The value
	 * gutter keeps a floor pad there for its zero label.
	 */
	policy: Pick<ChartPolicy, 'tickTarget' | 'bandAxis' | 'height'>
	/**
	 * The axis that keeps its tick labels where the box has room for one axis
	 * only (`labelAxis` of the tier), or `undefined` where both axes label. Under
	 * `'x'` no value axis draws labels, and the value gutters give their room
	 * to the plot. Under `'y'` the band row drops, as at `bandAxis: 'off'`, and
	 * the secondary value axis draws labels only where the primary has no scale.
	 */
	labelAxis?: 'x' | 'y'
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
	 * The drawn category label. `width` gives the width of a label. The
	 * horizontal layout sizes its left gutter to it, and `fit` gives the label
	 * as it draws, cut with an ellipsis to the gutter. The vertical layout thins
	 * its labels by the widest whole label, and reads no `fit`: it cuts its
	 * labels after it resolves ({@link bandLabelRoom}). Unset, each layout
	 * estimates the labels at {@link TICK_CHAR_WIDTH} for each character, and the
	 * horizontal layout draws them whole.
	 */
	bandLabel?: BandLabel
	/**
	 * The band (category) axis's title, drawn past its labels with a band reserved
	 * for it. It sits under them when vertical, and rotates into the left gutter
	 * when horizontal. Already gated by the tier's title budget, so a set value
	 * always draws.
	 */
	bandTitle?: string
	/**
	 * Thin, tilt, or wrap the category labels that collide flat; the vertical
	 * layout's own concern, ignored by the horizontal one. See {@link
	 * ChartCategoryAxis.tickLayout}.
	 */
	tickLayout?: ChartCategoryAxis['tickLayout']
	/**
	 * Each row's instant as epoch ms, in row order (`null` where unparseable), when
	 * the band axis is a time axis; `undefined` leaves it categorical.
	 */
	times?: (number | null)[]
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
 * The room a tilted category label takes along the axis. Tilted labels run
 * parallel, so two clear each other when their spacing across the slant holds
 * a line box: the spacing times the sine of the tilt. At {@link
 * TICK_ROTATION_ANGLE} that is about 28px, whatever the label length.
 *
 * @internal
 */
const TILTED_LABEL_SLOT =
	BAND_LABEL_HEIGHT / Math.sin((Math.abs(TICK_ROTATION_ANGLE) * Math.PI) / 180)

/**
 * The category labels at their band centers: tilted at {@link
 * TICK_ROTATION_ANGLE} when `tilt` is on and thinned by the room a tilted label
 * takes, else thinned by `slot` room along the axis.
 *
 * @internal
 */
export function buildBandTicks(
	categories: string[],
	band: BandScale,
	axisLength: number,
	slot: number,
	tilt: boolean,
): ChartAxisTick[] {
	// Keyed by the category index, not the band center `at`: a zero-width band
	// collapses every center onto one coordinate, so `at` collides while the index
	// stays the category's stable identity across resizes and thinning changes.
	return thinned(categories.length, axisLength, tilt ? TILTED_LABEL_SLOT : slot).map((index) => ({
		at: band.center(index),
		label: categories[index] ?? '',
		key: index,
		...(tilt && { rotate: TICK_ROTATION_ANGLE }),
	}))
}

/**
 * The room of one flat category label along a vertical chart's x axis: the
 * widest label that stays clear of its neighbors and inside the frame. A
 * label centers under its tick, so it spreads half its width to each side.
 * Two neighbors keep {@link GUTTER_GAP} between them. A label wider than the room draws cut
 * with an ellipsis, and the tooltip and the data table show it whole.
 *
 * @param ticks - The band ticks in axis order, at their frame positions.
 * @param frameWidth - The width of the frame, which the labels stay inside.
 * @returns The room in px, or `Infinity` when no tick constrains it: no flat
 * ticks, or tilted ones, which slant into a band of their own.
 * @internal
 */
export function bandLabelRoom(ticks: readonly ChartAxisTick[], frameWidth: number): number {
	let room = Number.POSITIVE_INFINITY

	for (const [index, tick] of ticks.entries()) {
		if (tick.rotate) return Number.POSITIVE_INFINITY

		room = Math.min(room, 2 * tick.at, 2 * (frameWidth - tick.at))

		const next = ticks[index + 1]

		if (next) room = Math.min(room, next.at - tick.at - GUTTER_GAP)
	}

	return Math.max(0, room)
}

/**
 * The band axis's ticks at its resolved `mode`:
 *
 * - `'off'`: none.
 * - Otherwise calendar-boundary time ticks, when the input carries row instants
 *   that span an axis; else the category labels, tilted or thinned.
 *
 * Both orientations share it. The band scale's range already faces the right
 * screen axis, so the tick positions land correctly either way. `tilt` only ever
 * arrives set from the vertical layout, since a horizontal chart's category
 * labels already run down the gutter and read straight.
 *
 * `fit` gives each category label as it draws. The horizontal layout passes it
 * to cut a label to its gutter. It does not apply to the calendar ticks, whose
 * labels the gutter does not size to.
 *
 * @internal
 */
function bandAxisTicks(
	input: CartesianLayoutInput,
	frame: LayoutFrame,
	band: BandScale,
	axisLength: number,
	slot: number,
	mode: ChartBandAxisMode,
	tilt = false,
	fit?: (label: string) => string,
): ChartAxisTick[] {
	if (mode === 'off') return []

	const span = bandSpan(input, frame, axisLength)

	if (input.times) {
		const ticks = timeTicks({
			times: input.times,
			band,
			tickTarget: frame.policy.tickTarget,
			axisLength: span,
			locale: input.locale,
			timeZone: input.timeZone,
		})

		if (ticks) return ticks
	}

	const ticks = buildBandTicks(input.categories, band, span, slot, tilt)

	return fit ? ticks.map((tick) => ({ ...tick, label: fit(tick.label) })) : ticks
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
 * each axis has a scale (`y`, `y2`). Where the box labels one axis only, the
 * band axis takes the labels, or the primary value axis does. The secondary
 * value axis then stands in only where the primary has no scale.
 *
 * @internal
 */
function getValueAxisLabels(
	frame: LayoutFrame,
	y: boolean,
	y2: boolean,
): Record<ChartValueAxisId, boolean> {
	const on = frame.axes && frame.labelAxis !== 'x'

	return { y: on && y, y2: on && y2 && (frame.labelAxis === undefined || !y) }
}

/**
 * The band axis mode of a `frame`: the mode of its policy, or `'off'` where
 * the box labels the value axis only.
 *
 * @internal
 */
function getBandMode(frame: LayoutFrame): ChartBandAxisMode {
	return frame.labelAxis === 'y' ? 'off' : frame.policy.bandAxis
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
 * layouts read it. The vertical layout resolves it twice: once against the
 * flat x-axis band, to size the gutters and probe whether the category labels
 * fit, and again against a taller band once tilting them wins the room back.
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

/** The band height of one line of category labels: the gap under the plot and the label. @internal */
function wrapHeight(lines: number): number {
	return GUTTER_GAP + lines * BAND_LABEL_HEIGHT
}

/** How the category labels of a vertical chart lay out, and the band height they take. @internal */
type BandLabelLayout = {
	tilt: boolean
	/** The lines of each label, when the labels wrap. */
	wrapped: string[][] | null
	height: number
}

/** Flat labels on one line, thinned where they collide. @internal */
const FLAT_LABELS: BandLabelLayout = { tilt: false, wrapped: null, height: X_AXIS_HEIGHT }

/**
 * Lays out the category labels of a vertical chart along a `span` of band
 * axis. Labels that fit flat stay flat. Else `'rotate'` tilts them where a
 * tilted label takes less room than a flat one, and `'wrap'` breaks each at
 * its spaces to fit its band. A wrap that a word wider than its band defeats
 * falls back to the flat thinned labels.
 *
 * The fit check reads the measured label widths (`slot`). The line breaks
 * count characters at {@link TICK_CHAR_WIDTH}. The first render on the server
 * and in the browser reads estimated widths, so both reserve the same band
 * height. The layout effect then measures the labels and settles the band
 * height before the first paint.
 *
 * @param slot - The room of the longest flat label along the axis.
 * @internal
 */
function bandLabelLayout(
	tickLayout: ChartCategoryAxis['tickLayout'],
	categories: string[],
	span: number,
	slot: number,
): BandLabelLayout {
	if (tickLayout === undefined || tickLayout === 'thin') return FLAT_LABELS

	if (!willThin(categories.length, span, slot)) return FLAT_LABELS

	if (tickLayout === 'rotate') {
		return slot > TILTED_LABEL_SLOT
			? { tilt: true, wrapped: null, height: TICK_ROTATION_HEIGHT }
			: FLAT_LABELS
	}

	const maxChars = Math.floor((span / categories.length - GUTTER_GAP) / TICK_CHAR_WIDTH)

	const wrapped: string[][] = []

	for (const label of categories) {
		const lines = estimateTextWrap(label, maxChars, TICK_WRAP_LINES)

		if (!lines) return FLAT_LABELS

		wrapped.push(lines)
	}

	return {
		tilt: false,
		wrapped,
		height: wrapHeight(wrapped.reduce((most, lines) => Math.max(most, lines.length), 1)),
	}
}

/**
 * The wrapped category labels at their band centers, one for each category,
 * since each label fits its own band.
 *
 * @internal
 */
function wrappedBandTicks(wrapped: string[][], band: BandScale): ChartAxisTick[] {
	return wrapped.map((lines, index) => ({
		at: band.center(index),
		label: lines.join(' '),
		key: index,
		lines,
	}))
}

/**
 * The tick target of a vertical value axis ({@link valueTickTarget}). It reads
 * `flat`, the range over the band row, or the range over a standing row where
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
	flat: [number, number],
	drawBand: boolean,
): number {
	const { zeroBaseline, valueHeadroom } = input

	const floor = drawBand || !frame.axes ? flat[0] : frame.height - X_AXIS_HEIGHT

	const excess = frame.height - tickHeight(frame.height, frame.policy)

	const range: [number, number] = [floor - excess, flat[1]]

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
 * Category labels that would collide at the flat band height thin (the
 * default), tilt, or wrap, under {@link ChartCategoryAxis.tickLayout}. A tilt or
 * a wrap takes the band-height decision, so the value scales resolve a second
 * time against the taller band once it wins.
 *
 * @internal
 */
export function verticalLayout(input: CartesianLayoutInput, frame: LayoutFrame): CartesianLayout {
	const { categories, count } = input

	const { axes, width, height } = frame

	const bandMode = getBandMode(frame)

	// The band row draws when a band is asked for; dropped, it still leaves a floor
	// pad so the value gutter's zero label clears the frame, and nothing at all
	// without axes.
	const drawBand = axes && bandMode !== 'off'

	// The band axis titles only when its labels draw; the title band adds under them.
	const bandTitle = drawBand ? input.bandTitle : undefined

	const titleBand = bandTitle ? AXIS_TITLE_BAND : 0

	const floorPad = axes ? FLOOR_LABEL_PAD : 0

	const flatHeight = drawBand ? X_AXIS_HEIGHT + titleBand : floorPad

	// Without the axis chrome the marks border the frame directly, so each edge
	// reserves the widest mark's painted reach instead: the floor takes it whole
	// where the band row would have been; the top pad already seats a marker, so
	// it only ever widens.
	const markPad = getMarkPad(input, frame)

	// The top of the plot: the pad that seats the top tick label, or the room
	// past the end of the value axis where it is more.
	const top = Math.max(PLOT_TOP_PAD, input.endRoom ?? 0)

	const flatRange: [number, number] = axes
		? [height - flatHeight, top]
		: [height - markPad, Math.max(top, markPad)]

	// A tilt or a wrap below keeps the target, so the ticks that sized the gutters
	// stay the ticks that draw.
	const tickTarget = verticalTickTarget(input, frame, flatRange, drawBand)

	const flatAxes = buildValueAxes(input, flatRange, tickTarget)

	// A scale resolves from the domain alone, so the taller band of a tilt or a
	// wrap below keeps which axes label.
	const valueAxisLabels = getValueAxisLabels(
		frame,
		flatAxes.valueScale !== null,
		flatAxes.value2Scale !== null,
	)

	// Each side reserves its own gutter (tick labels plus a title band where a
	// title is set), so the plot narrows only for the chrome actually drawn.
	// Independent of the x-axis band height, so it need not wait on the tilt
	// decision below.
	const leftGutter = valueGutter(valueAxisLabels.y, flatAxes.valueTicks, input.value?.title)

	const rightGutter = valueGutter(valueAxisLabels.y2, flatAxes.value2Ticks, input.value2?.title)

	const plotWidth = Math.max(0, width - leftGutter - rightGutter)

	const slot = widestLabel(categories, input.bandLabel?.width) + GUTTER_GAP

	// A tilt or a wrap applies only to a drawn band: a dropped band has nothing
	// to lay out. A time axis lines calendar ticks in place of the labels, so it would
	// reserve the taller band for nothing.
	const labels =
		drawBand && !input.times
			? bandLabelLayout(input.tickLayout, categories, bandSpan(input, frame, plotWidth), slot)
			: FLAT_LABELS

	const { tilt, wrapped, height: labelHeight } = labels

	const axisBandHeight = labelHeight === X_AXIS_HEIGHT ? flatHeight : labelHeight + titleBand

	const { valueScale, value2Scale, valueTicks, value2Ticks } =
		axisBandHeight === flatHeight
			? flatAxes
			: buildValueAxes(input, [height - axisBandHeight, top], tickTarget)

	const plot: PlotRect = {
		x: leftGutter,
		y: top,
		width: plotWidth,
		height: Math.max(0, height - top - axisBandHeight),
	}

	const band = bandScale({
		count,
		range: markInsetRange(bandExtent('vertical', plot), getBandPad(input, frame)),
	})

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
		bandTicks: wrapped
			? wrappedBandTicks(wrapped, band)
			: bandAxisTicks(input, frame, band, plot.width, slot, bandMode, tilt),
		bandPositions: bandCenters(band, count),
		...buildSnap(scales, count, input.visibleValues),
		// A rotated title in each titled value gutter, and the band title under its labels.
		titles: axisTitles(
			[...valueTitles(input, valueAxisLabels, ['left', 'right']), ['bottom', bandTitle]],
			plot,
			width,
			labelHeight,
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

/**
 * The horizontal layout's left gutter and its band title: the label gutter plus
 * a title band where the axis is titled. The label gutter is the widest drawn
 * band label, or none when the band is dropped. The title draws only when its
 * labels do, so the two resolve as one.
 *
 * @internal
 */
function horizontalBandGutter(
	input: CartesianLayoutInput,
	drawBand: boolean,
	categories: string[],
): { gutter: number; bandTitle: string | undefined } {
	const bandTitle = drawBand ? input.bandTitle : undefined

	const labels = drawBand ? measureGutter(categories, input.bandLabel?.width) : 0

	return { gutter: labels + (bandTitle ? AXIS_TITLE_BAND + AXIS_TITLE_GAP : 0), bandTitle }
}

/**
 * The transposed layout: value on x with the scales filling the plot width,
 * categories down y. The band labels (not the value ticks) line the left
 * gutter, and they are known up front. The plot rect therefore resolves first,
 * and the value scales fill the width it leaves. They are inset so the end
 * labels clear the frame. The secondary axis's labels line a band above the
 * plot (the transpose of the vertical layout's right gutter), and the band is
 * reserved only once its probe resolves.
 *
 * @internal
 */
export function horizontalLayout(input: CartesianLayoutInput, frame: LayoutFrame): CartesianLayout {
	const { categories, count } = input

	const { axes, width, height } = frame

	const bandMode = getBandMode(frame)

	// The band labels line the left gutter here; a dropped band frees it. Its title, when set, rides a
	// rotated band past them at the far left (the transpose of the vertical value
	// title), so the gutter and the title resolve together.
	const drawBand = axes && bandMode !== 'off'

	const { gutter, bandTitle } = horizontalBandGutter(input, drawBand, categories)

	const valueProbe = buildProbe(input.value, frame.policy.tickTarget, input.zeroBaseline)

	const value2Probe = buildProbe(input.value2, frame.policy.tickTarget, input.zeroBaseline)

	// A probe resolves where its scale does, so it gives which axes label
	// before the scales exist.
	const valueAxisLabels = getValueAxisLabels(frame, valueProbe !== null, value2Probe !== null)

	// Each value band holds the tick labels of its axis, so an axis that stands
	// down (nothing binds to it, or the box labels another axis) reserves no
	// band, as the vertical gutters do.
	const bottomBand = valueAxisLabels.y
		? X_AXIS_HEIGHT + (input.value?.title ? AXIS_TITLE_BAND : 0)
		: 0

	const topBand = valueAxisLabels.y2
		? X_AXIS_HEIGHT + (input.value2?.title ? AXIS_TITLE_BAND : 0)
		: 0

	const plot: PlotRect = {
		x: gutter,
		y: PLOT_TOP_PAD + topBand,
		width: Math.max(0, width - gutter - (input.endRoom ?? 0)),
		height: Math.max(0, height - PLOT_TOP_PAD - topBand - bottomBand),
	}

	const span = valueExtent('horizontal', plot)

	// Only an axis with labels has end labels to clear the frame.
	const probes = [
		valueAxisLabels.y ? valueProbe : null,
		valueAxisLabels.y2 ? value2Probe : null,
	].filter((probe) => probe !== null)

	// Without the axis chrome the marks border the frame directly, so both layouts
	// reserve the widest mark's painted reach on every plot edge: here the value
	// axis runs across and the band down, the transpose of the vertical layout's.
	const markPad = getMarkPad(input, frame)

	// The value labels center on their ticks, so without axes there is nothing to
	// reserve for and the scales fill the whole span, less the marks' own reach.
	const range = axes ? valueAxisRange(probes, span) : markInsetRange(span, markPad)

	const { valueScale, value2Scale, valueTicks, value2Ticks } = buildValueAxes(
		input,
		range,
		frame.policy.tickTarget,
	)

	const band = bandScale({
		count,
		range: markInsetRange(bandExtent('horizontal', plot), getBandPad(input, frame)),
	})

	const scales: ValueScales = { y: valueScale, y2: value2Scale }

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
		valueAxisLabels,
		bandTicks: bandAxisTicks(
			input,
			frame,
			band,
			plot.height,
			BAND_LABEL_HEIGHT,
			bandMode,
			false,
			input.bandLabel?.fit,
		),
		bandPositions: bandCenters(band, count),
		...buildSnap(scales, count, input.visibleValues),
		// The value titles under the bottom axis and over the top one, and the band
		// title rotated in the far-left gutter, past its labels.
		titles: axisTitles(
			[...valueTitles(input, valueAxisLabels, ['bottom', 'top']), ['left', bandTitle]],
			plot,
			width,
		),
	}
}
