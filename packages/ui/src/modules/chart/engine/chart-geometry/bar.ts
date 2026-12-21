/**
 * Pure geometry for the {@link BarChart}: grouped bars as zero-baseline spans
 * rendered to one-end-rounded paths. It is independent of React and styling, so
 * the mark math is unit-testable in isolation. One slot-splitting pass serves both
 * orientations; only the path and the hit rect transpose, through
 * {@link barPath} and {@link barSpanFields}.
 */

import { coord } from '../../../../plot/coords'
import { clamp } from '../../../../utilities/clamp'
import {
	BAR_END_RADIUS,
	BAR_LABEL_HEIGHT,
	BAR_LABEL_INSET,
	BAR_MAX_WIDTH,
	LABEL_GAP,
	MARK_GAP,
	SEGMENT_GAP_LIMIT,
	TICK_CHAR_WIDTH,
} from '../chart-constants'
import type { ChartOrientation, PlotRect } from '../chart-orientation'
import type { BandScale, ValueHeadroom } from '../chart-scale'
import { categoryStops } from '../chart-snap'
import type { LabelBox } from './label'
import type { Occupant } from './occupancy'

/** One drawable bar: its path, hit rect, and the animation facts about it. @internal */
export type BarMark = {
	/** One-end-rounded path: a 4px arc on the data end, square at the baseline. */
	d: string
	/** The bar's left edge, in `viewBox` units. */
	x: number
	/** The bar's right edge. */
	x1: number
	/** The drawn span's lesser y: the data end above the baseline, or the baseline. */
	top: number
	/** The drawn span's greater y. */
	bottom: number
	/** Whether the bar's data end sits past the baseline on the positive side: up, or to the right. */
	positive: boolean
	/** The number of lit cells of a cell bar (`cells` of BarChart). A plain bar has none. */
	cells?: number
	/**
	 * How the drawn path ends along the value axis. A cell bar draws cells, so it
	 * has none.
	 */
	ends?: BarEnds
}

/**
 * How the drawn path of a bar ends ({@link BarMark}): whether its data end
 * rounds, and the gap in px that each end keeps from the segment beside it in a
 * stack. A thin segment keeps only a share of its gaps ({@link gapShare}).
 *
 * @internal
 */
export type BarEnds = { rounded: boolean; gap: { base: number; data: number } }

/** The ends of a plain bar: a round data end and no gap. @internal */
const PLAIN_ENDS: BarEnds = { rounded: true, gap: { base: 0, data: 0 } }

/**
 * The share of its gaps that a stacked segment keeps, from its full `length`
 * and the sum of its `gaps`. A segment keeps each whole gap while the gaps take
 * at most {@link SEGMENT_GAP_LIMIT} of its length. A shorter segment keeps a
 * share that falls with its length, so a short segment keeps the rest of its
 * length and the drawing does not jump. The prepaint writes the same rule in
 * CSS.
 *
 * @internal
 */
export function gapShare(length: number, gaps: number): number {
	return gaps === 0 ? 0 : Math.min(1, (length * SEGMENT_GAP_LIMIT) / gaps)
}

/**
 * The bar's rounded-end radius, clamped to its own length and half-thickness so
 * a short or thin bar never inverts.
 *
 * @internal
 */
function endRadius(valuePos: number, baseline: number, thickness: number): number {
	return Math.min(BAR_END_RADIUS, Math.abs(baseline - valuePos), thickness / 2)
}

/**
 * A bar path from `baseline` to `valuePos` along the value axis, over the slot
 * `c0`→`c1` of the band axis. `rounded` arcs the data end at
 * {@link endRadius} and leaves the baseline end square, as `rect` + `rx` cannot.
 * Without it both ends are square: an inner segment of a stack.
 *
 * One builder serves both orientations. The points run the same way in (value,
 * band) terms, and only the order of the two coordinates transposes. The
 * transpose flips the turn of the arcs, so the sweep reads the orientation too.
 * Each coordinate formats once.
 *
 * @internal
 */
function barPath(
	orientation: ChartOrientation,
	c0: number,
	c1: number,
	valuePos: number,
	baseline: number,
	rounded: boolean,
): string {
	const vertical = orientation === 'vertical'

	const b = coord(baseline)

	const v = coord(valuePos)

	const a0 = coord(c0)

	const a1 = coord(c1)

	if (!rounded) {
		return vertical
			? `M ${a0} ${b} L ${a0} ${v} L ${a1} ${v} L ${a1} ${b} Z`
			: `M ${b} ${a0} L ${v} ${a0} L ${v} ${a1} L ${b} ${a1} Z`
	}

	const radius = endRadius(valuePos, baseline, c1 - c0)

	const r = coord(radius)

	// The straight sides stop short of the data end by the radius, on the
	// baseline side of it.
	const s = coord(valuePos < baseline ? valuePos + radius : valuePos - radius)

	const n0 = coord(c0 + radius)

	const n1 = coord(c1 - radius)

	// A bar up (vertical) or to the right (horizontal) arcs clockwise; the
	// other way mirrors it.
	const sweep = (vertical ? valuePos < baseline : valuePos > baseline) ? 1 : 0

	return vertical
		? `M ${a0} ${b} L ${a0} ${s} A ${r} ${r} 0 0 ${sweep} ${n0} ${v} L ${n1} ${v} A ${r} ${r} 0 0 ${sweep} ${a1} ${s} L ${a1} ${b} Z`
		: `M ${b} ${a0} L ${s} ${a0} A ${r} ${r} 0 0 ${sweep} ${v} ${n0} L ${v} ${n1} A ${r} ${r} 0 0 ${sweep} ${s} ${a1} L ${b} ${a1} Z`
}

/**
 * A bar's hit-span fields (everything but the drawn path) from its value-axis
 * span (`baseline`→`valuePos`) and band-axis slot (`c0`→`c1`). Vertical runs the
 * span up y with the slot across x; horizontal transposes both, so
 * `barMarkAt` reads either the same way. A stacked segment keeps these full
 * edges while its path insets for the gap.
 *
 * @internal
 */
export function barSpanFields(
	orientation: ChartOrientation,
	valuePos: number,
	baseline: number,
	c0: number,
	c1: number,
): Omit<BarMark, 'd'> {
	if (orientation === 'vertical') {
		return {
			x: c0,
			x1: c1,
			top: Math.min(valuePos, baseline),
			bottom: Math.max(valuePos, baseline),
			positive: valuePos < baseline,
		}
	}

	return {
		x: Math.min(valuePos, baseline),
		x1: Math.max(valuePos, baseline),
		top: c0,
		bottom: c1,
		positive: valuePos > baseline,
	}
}

/**
 * The box of each drawn bar of `marks`, which is series-major. The bars of a
 * series whose index (`indices`, aligned to `marks`) `hidden` holds are out:
 * they leave the drawing. Each box is a `bar` of the list of the plot
 * ({@link Occupant}).
 *
 * @internal
 */
export function barBoxes(
	marks: readonly (readonly (BarMark | null)[])[],
	indices: readonly number[],
	hidden: ReadonlySet<number>,
): Occupant[] {
	return marks.flatMap((series, order) =>
		hidden.has(indices[order] ?? -1)
			? []
			: series.flatMap((mark): Occupant[] =>
					mark ? [{ kind: 'bar', x0: mark.x, x1: mark.x1, y0: mark.top, y1: mark.bottom }] : [],
				),
	)
}

/**
 * The slots of a grouped band: the thickness of each bar, and the band-axis
 * start of the bar of one series in one category. The bars of a category sit
 * side by side, apart by {@link MARK_GAP}, and center as a group in the band.
 * Each bar caps at {@link BAR_MAX_WIDTH}, unless `thick` lifts the cap. A bar is
 * at least 1 px thick. Where the band is too narrow for such bars and their
 * gaps, the bars move closer together, so the group stays in its own band.
 *
 * @internal
 */
export function groupSlots(
	band: BandScale,
	seriesCount: number,
	thick: boolean,
): { thickness: number; start: (index: number, seriesIndex: number) => number } {
	const count = Math.max(1, seriesCount)

	const slot = (band.width - (count - 1) * MARK_GAP) / count

	const thickness = Math.max(1, thick ? slot : Math.min(BAR_MAX_WIDTH, slot))

	// The distance from the start of one bar to the start of the next.
	const pitch =
		count > 1 ? clamp((band.width - thickness) / (count - 1), 0, thickness + MARK_GAP) : 0

	const group = thickness + (count - 1) * pitch

	return {
		thickness,
		start: (index, seriesIndex) => band.at(index) + (band.width - group) / 2 + seriesIndex * pitch,
	}
}

/**
 * Projects series-major values onto grouped bar marks. Each category's band
 * splits into per-series bars capped at the spec thickness. They are separated
 * by the surface gap, and centered as a group in their band. The `map` receives
 * the series index beside the value, and `baseline` takes a per-series resolver.
 * A dual-axis chart therefore projects each series through its own scale. A
 * single-scale chart passes its scale's `map` and one number unchanged.
 *
 * @remarks A `null` value yields a `null` mark (an omitted bar, not a zero
 * one); an exact zero yields `null` too: the baseline already says zero.
 * `thick` lifts the {@link BAR_MAX_WIDTH} cap so the group fills the band split
 * by series and gaps, the leftover air turned to fill.
 * @internal
 */
export function barMarks(
	values: (number | null)[][],
	band: BandScale,
	map: (value: number, seriesIndex: number) => number,
	baseline: number | ((seriesIndex: number) => number),
	orientation: ChartOrientation = 'vertical',
	thick = false,
): (BarMark | null)[][] {
	const { thickness, start } = groupSlots(band, values.length, thick)

	const getBaseline = typeof baseline === 'number' ? () => baseline : baseline

	return values.map((series, seriesIndex) =>
		series.map((value, index) => {
			if (value === null || value === 0) return null

			const c0 = start(index, seriesIndex)

			const valuePos = map(value, seriesIndex)

			const seriesBaseline = getBaseline(seriesIndex)

			if (valuePos === seriesBaseline) return null

			const c1 = c0 + thickness

			return {
				...barSpanFields(orientation, valuePos, seriesBaseline, c0, c1),
				d: barPath(orientation, c0, c1, valuePos, seriesBaseline, true),
				ends: PLAIN_ENDS,
			}
		}),
	)
}

/** The topmost series drawing a positive segment in each category: the only one rounded. @internal */
function topmostSeries(values: (number | null)[][], count: number): number[] {
	const top = new Array<number>(count).fill(-1)

	values.forEach((series, seriesIndex) => {
		series.forEach((value, index) => {
			if (value !== null && Number.isFinite(value) && value > 0) top[index] = seriesIndex
		})
	})

	return top
}

/** One stacked segment's resolved placement, from {@link stackedBarMarks}. @internal */
type StackedSegment = {
	c0: number
	thickness: number
	/** Value-axis coord of the segment's baseline edge: its running-total floor. */
	baseEdge: number
	/** Value-axis coord of the segment's data edge: its cumulative top. */
	dataEdge: number
	/** Whether a segment sits below, so the shared baseline edge insets for the gap. */
	hasBelow: boolean
	/** Whether this is the outermost segment: its data end rounds and stays flush. */
	rounded: boolean
}

/**
 * One stacked segment. Its hit span keeps the full running-total range, so the
 * column reads as one contiguous target. Its drawn path insets each shared edge
 * by half {@link MARK_GAP}, for the surface gap. A segment too thin to hold the
 * gap keeps only a share of it ({@link gapShare}).
 *
 * @internal
 */
function stackedSegment(orientation: ChartOrientation, segment: StackedSegment): BarMark {
	const { c0, thickness, baseEdge, dataEdge, hasBelow, rounded } = segment

	const c1 = c0 + thickness

	const gap = { base: hasBelow ? MARK_GAP / 2 : 0, data: rounded ? 0 : MARK_GAP / 2 }

	const toward = Math.sign(dataEdge - baseEdge)

	const share = gapShare(Math.abs(dataEdge - baseEdge), gap.base + gap.data)

	const pathBase = baseEdge + toward * gap.base * share

	const pathData = dataEdge - toward * gap.data * share

	// The hit span keeps the full edges (a contiguous column); only the path insets.
	return {
		...barSpanFields(orientation, dataEdge, baseEdge, c0, c1),
		d: barPath(orientation, c0, c1, pathData, pathBase, rounded),
		ends: { rounded, gap },
	}
}

/**
 * Projects series-major values onto one stacked column per category: segment
 * `s` spans `[sum(0..s-1), sum(0..s)]` on the value axis, all sharing the
 * band's centered full-width slot. The value scale is expected to be the
 * stacked (per-category sum) domain, so the column tops land inside the frame.
 *
 * @remarks Positive values only: a `null`, zero, or negative value takes no
 * segment, so each column reads as a part-to-whole total. The stacked
 * {@link AreaChart} differs: it adds a negative value to its running total.
 * Only the outermost segment keeps a rounded end; a {@link MARK_GAP} gap shows
 * the surface between the rest. `thick` lifts the {@link BAR_MAX_WIDTH}
 * cap so the column fills the whole band.
 * @internal
 */
export function stackedBarMarks(
	values: (number | null)[][],
	band: BandScale,
	map: (value: number) => number,
	orientation: ChartOrientation = 'vertical',
	thick = false,
): (BarMark | null)[][] {
	const count = values[0]?.length ?? 0

	const { thickness, start } = groupSlots(band, 1, thick)

	const lower = new Array<number>(count).fill(0)

	const outermost = topmostSeries(values, count)

	return values.map((series, seriesIndex) =>
		series.map((value, index) => {
			if (value === null || !Number.isFinite(value) || value <= 0) return null

			const lo = lower[index] ?? 0

			const hi = lo + value

			lower[index] = hi

			return stackedSegment(orientation, {
				c0: start(index, 0),
				thickness,
				baseEdge: map(lo),
				dataEdge: map(hi),
				hasBelow: lo > 0,
				rounded: seriesIndex === outermost[index],
			})
		}),
	)
}

/**
 * One slot of the track behind the bars: its path, and the span that the
 * prepaint fits. A track of cell bars holds the count of its cells.
 *
 * @internal
 */
export type TrackMark = Pick<BarMark, 'd' | 'x' | 'x1' | 'top' | 'bottom' | 'cells'>

/**
 * The track behind the bars: a rect for each bar slot, across the full extent
 * of the value axis. Grouped bars take one track for each series, and a
 * stacked column takes one track. A category with no bar keeps its track, so
 * the tracks stay even across the band axis.
 *
 * @param seriesCount - The number of bars in each category: the drawn series,
 * or 1 for a stacked column.
 * @param extent - The positions of the two ends of the value domain, from its
 * scale. A horizontal axis insets its ends from the plot for its tick labels,
 * so the plot edges are not the ends of the axis.
 * @internal
 */
export function barTrackMarks(
	seriesCount: number,
	count: number,
	band: BandScale,
	extent: readonly [number, number],
	orientation: ChartOrientation = 'vertical',
	thick = false,
): TrackMark[] {
	const { thickness, start } = groupSlots(band, seriesCount, thick)

	const vertical = orientation === 'vertical'

	const low = Math.min(...extent)

	const high = Math.max(...extent)

	const v0 = coord(low)

	const v1 = coord(high)

	const tracks: TrackMark[] = []

	for (let index = 0; index < count; index++) {
		for (let seriesIndex = 0; seriesIndex < Math.max(1, seriesCount); seriesIndex++) {
			const c0 = start(index, seriesIndex)

			const a0 = coord(c0)

			const a1 = coord(c0 + thickness)

			tracks.push(
				vertical
					? {
							d: `M ${a0} ${v0} H ${a1} V ${v1} H ${a0} Z`,
							x: c0,
							x1: c0 + thickness,
							top: low,
							bottom: high,
						}
					: {
							d: `M ${v0} ${a0} V ${a1} H ${v1} V ${a0} Z`,
							x: low,
							x1: high,
							top: c0,
							bottom: c0 + thickness,
						},
			)
		}
	}

	return tracks
}

/**
 * Per category, each stacked segment's cumulative top along the value axis,
 * piled bottom to top (the boundaries the drawn segments actually sit at) and
 * the series behind each stop in the same order. The from-zero snap points a
 * value scale maps coincide with the marks only in the grouped case, where the
 * bars grow from one shared baseline. A stack piles them, so the crosshair
 * snap and the keyboard cursor read these cumulative edges instead.
 *
 * Vertical reads the value off `top`, horizontal off `x1`: the segment's data
 * end either way, since stacked segments are positive-only.
 * {@link categoryStops} builds the two lists. `seriesIndices[order]` names the
 * series the caller drew at stack position `order`.
 *
 * @internal
 */
export function stackedBarSnaps(
	marks: (BarMark | null)[][],
	seriesIndices: number[],
	count: number,
	orientation: ChartOrientation = 'vertical',
): { points: number[][]; series: number[][] } {
	return categoryStops(
		count,
		marks.map((_, order) => seriesIndices[order] ?? order),
		(order, category) => {
			const mark = marks[order]?.[category]

			if (!mark) return null

			return orientation === 'vertical' ? mark.top : mark.x1
		},
	)
}

/** Where a value label sits along its bar: at the baseline end, the middle, or the far end. @internal */
export type BarValueLabelPosition = 'start' | 'center' | 'end'

/** Where the value labels of a chart sit: inside their bars, or past the end of each bar. @internal */
export type BarValuePlacement = 'inside' | 'outside'

/** One value label of a bar ({@link barValueLabels}): its text centers on (`x`, `y`). @internal */
export type BarValueLabel = {
	/** The index of the series in `marks`. */
	series: number
	datum: number
	text: string
	x: number
	y: number
}

/** The value labels of a chart ({@link barValueLabels}): one placement for all of them, or none. @internal */
export type BarValueLabels = {
	/** Where every label sits, or `null` where no label draws. */
	placement: BarValuePlacement | null
	labels: BarValueLabel[]
}

/** The options of {@link barValueLabels}. @internal */
export type BarValueLabelOptions = {
	/** @defaultValue 'vertical' */
	orientation?: ChartOrientation
	/** Where an inside label sits along its bar. @defaultValue 'center' */
	position?: BarValueLabelPosition
	/** Whether the bars are the segments of stacked columns. A segment has no outside. */
	stacked?: boolean
	/**
	 * The box that an outside label stays in: the plot and the room past the
	 * end of its value axis. Absent, no label goes outside.
	 */
	frame?: PlotRect
}

/** The room that an outside label takes past the end of its bar on the value axis: the gap and its line box. @internal */
export const BAR_OUTSIDE_ROOM = LABEL_GAP + BAR_LABEL_HEIGHT

/**
 * The room past the data extremes that the value labels of a bar chart keep:
 * the room of an outside label ({@link BAR_OUTSIDE_ROOM} on a vertical chart,
 * the gap and the widest label on a horizontal one), and one pixel of slack.
 * The chart keeps it whether its labels sit inside or outside, so the value
 * axis holds still when a resize moves the labels from one placement to the
 * other.
 *
 * @param texts - The text of each label.
 * @internal
 */
export function barValueHeadroom(
	texts: readonly string[],
	orientation: ChartOrientation,
): ValueHeadroom | undefined {
	if (texts.length === 0) return undefined

	const room =
		orientation === 'vertical' ? BAR_OUTSIDE_ROOM : LABEL_GAP + Math.max(...texts.map(labelWidth))

	return { ceiling: room + 1, floor: room + 1 }
}

/** No value labels. @internal */
const NO_LABELS: BarValueLabels = { placement: null, labels: [] }

/** The estimated width of a value label: {@link TICK_CHAR_WIDTH} for each character. @internal */
function labelWidth(text: string): number {
	return text.length * TICK_CHAR_WIDTH
}

/**
 * The value label of each bar, all at one placement. Every label sits inside
 * its bar where every label fits inside its bar. Else every label sits outside,
 * past the end of its bar, where every label fits there. Else no label draws.
 * The labels thus show all or none, and they never mix the two placements.
 *
 * Inside, a label sits along the bar at `position`: the baseline end
 * (`'start'`), the middle (`'center'`), or the far end (`'end'`),
 * {@link BAR_LABEL_INSET} in from an end. Across the bar, it centers. Outside,
 * a label sits {@link LABEL_GAP} past the far end, and centers across the
 * bar. It can be wider than its bar, but it keeps {@link LABEL_GAP} clear of
 * the label of the next bar, and it stays inside `frame`. A stacked segment
 * has no outside, so stacked labels sit inside or not at all.
 *
 * The width of a label is an estimate at {@link TICK_CHAR_WIDTH} for each
 * character: the labels are tabular numbers, and the estimate is a little
 * wide, so a label that draws fits.
 *
 * @param texts - The text of each bar, aligned with `marks`; `null` draws no label.
 * @internal
 */
export function barValueLabels(
	marks: readonly (readonly (BarMark | null)[])[],
	texts: readonly (readonly (string | null)[])[],
	options: BarValueLabelOptions = {},
): BarValueLabels {
	const { orientation = 'vertical', position = 'center', stacked = false, frame } = options

	const entries = marks.flatMap((row, series) =>
		row.flatMap((mark, datum) => {
			const text = texts[series]?.[datum]

			return mark && text ? [{ series, datum, text, mark }] : []
		}),
	)

	if (entries.length === 0) return NO_LABELS

	const inside = entries.map((entry) => insideAt(entry.mark, entry.text, orientation, position))

	if (inside.every(Boolean)) return placed('inside', entries, inside)

	if (stacked || !frame) return NO_LABELS

	const pitch = barPitch(
		entries.map(({ mark }) => mark),
		orientation,
	)

	const outside = entries.map((entry) =>
		outsideAt(entry.mark, entry.text, orientation, frame, pitch),
	)

	return outside.every(Boolean) ? placed('outside', entries, outside) : NO_LABELS
}

/** The box of one value label, from its center and its estimated size. @internal */
function valueLabelBox(label: BarValueLabel): LabelBox {
	const halfWidth = labelWidth(label.text) / 2

	const halfHeight = BAR_LABEL_HEIGHT / 2

	return {
		x0: label.x - halfWidth,
		x1: label.x + halfWidth,
		y0: label.y - halfHeight,
		y1: label.y + halfHeight,
	}
}

/**
 * The box of each value label, with its category: a `bar-value` of the list of
 * the plot ({@link Occupant}), inside its bar or outside it. The chart gives
 * these to the frame, and each label of the frame keeps off the kinds that its
 * rule names. A callout sits past the labels of its category, and a reference
 * rule breaks for each label that it crosses.
 *
 * @internal
 */
export function valueLabelBoxes(values: BarValueLabels): Occupant[] {
	return values.labels.map((label) => ({
		kind: 'bar-value',
		datum: label.datum,
		...valueLabelBox(label),
	}))
}

/** The labels of `entries` at their spots, all of which are set. @internal */
function placed(
	placement: BarValuePlacement,
	entries: readonly { series: number; datum: number; text: string }[],
	spots: readonly (Pick<BarValueLabel, 'x' | 'y'> | null)[],
): BarValueLabels {
	return {
		placement,
		labels: entries.map(({ series, datum, text }, index) => ({
			series,
			datum,
			text,
			...(spots[index] ?? { x: 0, y: 0 }),
		})),
	}
}

/**
 * The least distance between the centers of two bars on the band axis: the
 * room across that an outside label can take, with the gap to the next label.
 * One bar alone has no neighbor, so its pitch is unbounded.
 *
 * @internal
 */
function barPitch(marks: readonly BarMark[], orientation: ChartOrientation): number {
	const centers = marks
		.map((mark) =>
			orientation === 'vertical' ? (mark.x + mark.x1) / 2 : (mark.top + mark.bottom) / 2,
		)
		.sort((a, b) => a - b)

	let pitch = Number.POSITIVE_INFINITY

	for (let index = 1; index < centers.length; index++) {
		const step = (centers[index] ?? 0) - (centers[index - 1] ?? 0)

		// Two series of one stack share a center; only distinct bars count.
		if (step > 0) pitch = Math.min(pitch, step)
	}

	return pitch
}

/**
 * The center of a label of `size` along a span from `low` to `high`, at
 * `position`. The bar starts at its baseline at `low` where `fromLow`, and at
 * `high` otherwise.
 *
 * @internal
 */
function alongSpan(
	low: number,
	high: number,
	size: number,
	position: BarValueLabelPosition,
	fromLow: boolean,
): number {
	if (position === 'center') return (low + high) / 2

	const atLow = (position === 'start') === fromLow

	return atLow ? low + BAR_LABEL_INSET + size / 2 : high - BAR_LABEL_INSET - size / 2
}

/** Where the label of one bar sits inside it, or `null` where it does not fit ({@link barValueLabels}). @internal */
function insideAt(
	mark: BarMark,
	text: string,
	orientation: ChartOrientation,
	position: BarValueLabelPosition,
): Pick<BarValueLabel, 'x' | 'y'> | null {
	const textWidth = labelWidth(text)

	const width = mark.x1 - mark.x

	const height = mark.bottom - mark.top

	// Along a vertical bar, the label keeps the inset from each end. Across a
	// horizontal bar, it needs its line box alone.
	const room =
		orientation === 'vertical' ? BAR_LABEL_HEIGHT + 2 * BAR_LABEL_INSET : BAR_LABEL_HEIGHT

	if (width < textWidth + 2 * BAR_LABEL_INSET || height < room) return null

	// A positive vertical bar starts at its bottom, and a positive horizontal bar at its left.
	return orientation === 'vertical'
		? {
				x: (mark.x + mark.x1) / 2,
				y: alongSpan(mark.top, mark.bottom, BAR_LABEL_HEIGHT, position, !mark.positive),
			}
		: {
				x: alongSpan(mark.x, mark.x1, textWidth, position, mark.positive),
				y: (mark.top + mark.bottom) / 2,
			}
}

/**
 * Where the label of one bar sits past its far end, or `null` where it does
 * not fit ({@link barValueLabels}). Across, the label keeps {@link LABEL_GAP}
 * from the label of a bar `pitch` away, and it stays inside `frame`.
 *
 * @internal
 */
function outsideAt(
	mark: BarMark,
	text: string,
	orientation: ChartOrientation,
	frame: PlotRect,
	pitch: number,
): Pick<BarValueLabel, 'x' | 'y'> | null {
	const textWidth = labelWidth(text)

	if (orientation === 'vertical') {
		const x = (mark.x + mark.x1) / 2

		const y = mark.positive
			? mark.top - LABEL_GAP - BAR_LABEL_HEIGHT / 2
			: mark.bottom + LABEL_GAP + BAR_LABEL_HEIGHT / 2

		const fits =
			textWidth + LABEL_GAP <= pitch &&
			y - BAR_LABEL_HEIGHT / 2 >= frame.y &&
			y + BAR_LABEL_HEIGHT / 2 <= frame.y + frame.height &&
			x - textWidth / 2 >= frame.x &&
			x + textWidth / 2 <= frame.x + frame.width

		return fits ? { x, y } : null
	}

	const y = (mark.top + mark.bottom) / 2

	const x = mark.positive ? mark.x1 + LABEL_GAP + textWidth / 2 : mark.x - LABEL_GAP - textWidth / 2

	const fits =
		BAR_LABEL_HEIGHT + LABEL_GAP <= pitch &&
		x - textWidth / 2 >= frame.x &&
		x + textWidth / 2 <= frame.x + frame.width

	return fits ? { x, y } : null
}
