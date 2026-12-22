/**
 * Pure geometry for the {@link PieChart}: value shares swept into slice (or
 * donut ring) paths clockwise from the top. It is independent of React and
 * styling, so the angle math is unit-testable in isolation.
 */

import { coord } from '../../../../plot/coords'
import { clamp } from '../../../../utilities/clamp'
import type { TextWidth } from '../chart-text-width'
import { CHART_LADDER } from '../chart-tier'

/** One drawable slice: its path, source index, share, and tooltip anchor. @internal */
export type PieSlice = {
	/** The datum's index in the source data: colors and readouts key off it. */
	index: number
	/** The drawn wedge, its straight edges offset inward to part from neighbors. */
	d: string
	/**
	 * The gapless full-wedge path behind {@link d}: the pointer hit target. Its
	 * edges fall on each channel's own center line. A slice therefore claims
	 * exactly half of every neighboring gap. A pointer that crosses the channel
	 * keeps the tooltip instead of falling through to the bare surface.
	 */
	hit: string
	/** The slice's part of the whole, `0..1`. */
	share: number
	/** The slice's mid-angle in degrees, clockwise from the top, where a callout leaves the edge. */
	mid: number
	/** The slice's mid-angle point, where the tooltip and segment label anchor. */
	centroid: { x: number; y: number }
}

/** Options for {@link pieSlices}. @internal */
export type PieSlicesOptions = {
	/** Center x, in `viewBox` units. */
	cx: number
	/** Center y. */
	cy: number
	/** Outer radius. */
	radius: number
	/**
	 * Inner radius for the donut variant; `0` sweeps full slices.
	 * @defaultValue 0
	 */
	innerRadius?: number
	/**
	 * The constant gap between neighboring slices, in px. Each slice is the true
	 * inward offset of its wedge. Its straight edges recede half the gap and stay
	 * parallel to a neighbor's. The channel therefore holds exactly this width at
	 * every radius. It shows the real surface through, with no painted separator
	 * to mismatch a tinted card. On a pie the channels cross at the
	 * middle the way knife cuts through a real pie do; a donut's ring never
	 * reaches that crossing. `0` sweeps slices flush.
	 * @defaultValue 0
	 */
	pad?: number
}

/** The point at `angle` degrees (0 at the top, clockwise) on a circle. @internal */
function at(cx: number, cy: number, radius: number, angle: number): { x: number; y: number } {
	return edgePoint(cx, cy, angle, radius, 0)
}

/**
 * The radius at which a slice's label and anchor sit, along its bisector. A
 * donut keeps the mid-ring: the area centroid of a wide ring segment slides
 * into the hole, off the ring. A pie takes the sector's true area centroid,
 * `(2/3)·R·sin α / α` for half-angle `α = share·π`. That radius moves with the
 * share:
 *
 * - A sliver tends to `2/3·R`.
 * - A half slice pulls inward.
 * - A full circle collapses to the center.
 *
 * Every label therefore reads centered in its wedge, not stranded near the rim.
 *
 * @internal
 */
export function pieCentroidRadius(radius: number, innerRadius: number, share: number): number {
	if (innerRadius > 0) return (radius + innerRadius) / 2

	const half = share * Math.PI

	const areaFactor = half > 0 ? Math.sin(half) / half : 1

	return (2 / 3) * radius * areaFactor
}

/** A point as a path `d` writes it, through {@link coord}. @internal */
function pathPoint(point: { x: number; y: number }): string {
	return `${coord(point.x)} ${coord(point.y)}`
}

/** `A` command to `end` on `radius`, sweeping clockwise when `sweep` is 1. @internal */
function arc(radius: number, large: 0 | 1, sweep: 0 | 1, end: { x: number; y: number }): string {
	const r = coord(radius)

	return `A ${r} ${r} 0 ${large} ${sweep} ${pathPoint(end)}`
}

/**
 * The arc of an edge that a gap narrows, to `end` on `radius` around the center.
 * An arc of more than a half turn passes through its middle, at `mid` degrees,
 * as two arcs. The ends of a slice that sweeps almost the whole circle can round
 * to one point, and one arc to its own start draws nothing.
 *
 * @internal
 */
function edgeArc(
	cx: number,
	cy: number,
	radius: number,
	mid: number,
	large: 0 | 1,
	sweep: 0 | 1,
	end: { x: number; y: number },
): string {
	if (large === 0) return arc(radius, 0, sweep, end)

	return `${arc(radius, 0, sweep, at(cx, cy, radius, mid))} ${arc(radius, 0, sweep, end)}`
}

/** The full ring (or disc) a single non-zero value degenerates to. @internal */
function fullCircle(cx: number, cy: number, radius: number, inner: number): string {
	const top = at(cx, cy, radius, 0)

	const bottom = at(cx, cy, radius, 180)

	// One 360° arc collapses to nothing; two half arcs draw the circle.
	const outer = `M ${pathPoint(top)} ${arc(radius, 1, 1, bottom)} ${arc(radius, 1, 1, top)}`

	if (inner <= 0) return `${outer} Z`

	const innerTop = at(cx, cy, inner, 0)

	const innerBottom = at(cx, cy, inner, 180)

	// The counter-swept inner circle punches the hole under the nonzero fill rule.
	return `${outer} M ${pathPoint(innerTop)} ${arc(inner, 1, 0, innerBottom)} ${arc(inner, 1, 0, innerTop)} Z`
}

/**
 * A point on the radial edge at `angle`, `along` out from the center and
 * shifted `perp` sideways along the edge's tangent. Both of a slice's edges
 * shift inward by half the gap, which keeps neighboring edges parallel. The
 * result is a constant-width channel at every radius, never a wedge that
 * pinches shut at the center. @internal
 */
function edgePoint(
	cx: number,
	cy: number,
	angle: number,
	along: number,
	perp: number,
): { x: number; y: number } {
	const radians = ((angle - 90) * Math.PI) / 180

	const cos = Math.cos(radians)

	const sin = Math.sin(radians)

	return { x: cx + along * cos - perp * sin, y: cy + along * sin + perp * cos }
}

/** The SVG large-arc flag for a `sweep`-degree slice once the gap narrows it at `radius`. @internal */
function spanLarge(sweep: number, half: number, radius: number): 0 | 1 {
	const inset = (Math.asin(Math.min(1, half / radius)) * 180) / Math.PI

	return sweep - 2 * inset > 180 ? 1 : 0
}

/** A donut slice's inner boundary: back along the end edge, then round its own ring to the start edge. @internal */
function donutBack(
	cx: number,
	cy: number,
	inner: number,
	start: number,
	end: number,
	half: number,
): string {
	const along = Math.sqrt(Math.max(0, inner * inner - half * half))

	const in1 = edgePoint(cx, cy, end, along, -half)

	const in0 = edgePoint(cx, cy, start, along, half)

	return `L ${pathPoint(in1)} ${edgeArc(cx, cy, inner, (start + end) / 2, spanLarge(end - start, half, inner), 0, in0)}`
}

/**
 * A pie slice's inner boundary: the exact inward offset of its wedge, the
 * shape constant-width knife cuts leave. The offset edges run straight to
 * their natural intersection: a sharp tip on the bisector, `half / sin(s/2)`
 * from the center. A slice wider than a half-turn has no such tip. Its edges
 * are tangent to the tiny `half`-radius circle the cuts leave around the
 * middle. It therefore rides that circle between the tangent points. Nothing
 * is stepped, capped, or clamped: the cuts simply cross at the center, the
 * way they do through a real pie. @internal
 */
function pieBack(cx: number, cy: number, start: number, end: number, half: number): string {
	if (half <= 0) return `L ${coord(cx)} ${coord(cy)}`

	const sweep = end - start

	if (sweep <= 180) {
		const tip = at(cx, cy, half / Math.sin((sweep * Math.PI) / 360), start + sweep / 2)

		return `L ${pathPoint(tip)}`
	}

	const tangent1 = edgePoint(cx, cy, end, 0, -half)

	const tangent0 = edgePoint(cx, cy, start, 0, half)

	return `L ${pathPoint(tangent1)} ${arc(half, 0, 0, tangent0)}`
}

/**
 * One slice's path between two angles, its straight edges offset inward by
 * `half` the gap so the channel to each neighbor holds a constant width. A
 * donut rides its inner ring; a pie runs its offset edges to their natural
 * meeting near the center. @internal
 */
function slicePath(
	cx: number,
	cy: number,
	radius: number,
	inner: number,
	start: number,
	end: number,
	half: number,
): string {
	const outerAlong = Math.sqrt(Math.max(0, radius * radius - half * half))

	const outer0 = edgePoint(cx, cy, start, outerAlong, half)

	const outer1 = edgePoint(cx, cy, end, outerAlong, -half)

	const outer = `M ${pathPoint(outer0)} ${edgeArc(cx, cy, radius, (start + end) / 2, spanLarge(end - start, half, radius), 1, outer1)}`

	const back =
		inner > half ? donutBack(cx, cy, inner, start, end, half) : pieBack(cx, cy, start, end, half)

	return `${outer} ${back} Z`
}

/**
 * The sweep, in degrees, from which a lone slice draws as the full circle. It
 * sits a hair under 360, so a morph frame whose blend lands a rounding error
 * short of the circle still draws the disc. @internal
 */
const FULL_TURN = 360 - 1e-9

/** One value's angular place in the sweep, before any radius exists. @internal */
type SliceAngle = {
	index: number
	/** The slice's part of the whole, `0..1`. */
	share: number
	/** The slice's mid-angle in degrees, clockwise from the top. */
	mid: number
	start: number
	sweep: number
}

/** Whether a value takes a slice: a finite value above zero. @internal */
function sliced(value: number | null): value is number {
	return value !== null && Number.isFinite(value) && value > 0
}

/**
 * Each row's `0..1` share of the positive whole, indexed like `values`, or
 * `null` for a row that takes no slice (a missing, non-finite, non-positive, or
 * toggled-off value). The slices, the callouts, the legend panel, and the
 * readout all read it, so they agree on each percent.
 *
 * @internal
 */
export function sliceShares(values: (number | null)[]): (number | null)[] {
	const total = values.reduce<number>((sum, value) => sum + (sliced(value) ? value : 0), 0)

	return values.map((value) => (sliced(value) && total > 0 ? value / total : null))
}

/**
 * Sweeps the positive values into angles, clockwise from the top. This is the
 * radius-independent half of {@link pieSlices}. A caller that only needs
 * mid-angles (sizing a frame before a radius exists) therefore never draws a
 * path to get them.
 *
 * @remarks Non-finite and non-positive values take no slice (see
 * {@link pieSlices}).
 * @internal
 */
function sliceAngles(values: (number | null)[]): SliceAngle[] {
	const angles: SliceAngle[] = []

	let angle = 0

	sliceShares(values).forEach((share, index) => {
		if (share === null) return

		const sweep = share * 360

		angles.push({ index, share, mid: angle + sweep / 2, start: angle, sweep })

		angle += sweep
	})

	return angles
}

/**
 * Sweeps the positive values into slices, clockwise from the top, each
 * share's angle proportional to its part of the whole.
 *
 * @remarks Non-finite and non-positive values take no slice. A pie encodes
 * parts of a whole, and a negative part has no arc. Those values stay in the
 * chart's readout instead. A single positive value draws the full circle (two
 * half arcs: one 360° arc command collapses to nothing). Each slice also
 * carries a gapless {@link PieSlice.hit} wedge for pointer testing. The visible
 * gap is a channel centered on the boundary between two slices. A full wedge
 * therefore hands each neighbor exactly half of it, and the tooltip never
 * drops into the channel.
 * @internal
 */
export function pieSlices(values: (number | null)[], options: PieSlicesOptions): PieSlice[] {
	return slicesAt(sliceAngles(values), options)
}

/**
 * Draws a slice for each angle that sweeps more than nothing: the half of
 * {@link pieSlices} after the angles, which {@link pieSliceMorph} shares. @internal
 */
function slicesAt(
	all: SliceAngle[],
	{ cx, cy, radius, innerRadius = 0, pad = 0 }: PieSlicesOptions,
): PieSlice[] {
	const angles = all.filter((angle) => angle.sweep > 0)

	// A lone full circle has no neighbor to part from, so it takes no gap channel
	// and one shared hit target. That skips the per-slice pinch math entirely
	// rather than computing an offset it would discard. A lone slice that sweeps
	// less than the circle is a frame of a morph. It draws as a wedge, so the last
	// slice shrinks to nothing and the first one grows back.
	if (angles.length === 1 && (angles[0] as SliceAngle).sweep >= FULL_TURN) {
		const { index, share, mid } = angles[0] as SliceAngle

		const disc = fullCircle(cx, cy, radius, innerRadius)

		return [
			{
				index,
				d: disc,
				hit: disc,
				share,
				mid,
				centroid: at(cx, cy, pieCentroidRadius(radius, innerRadius, share), mid),
			},
		]
	}

	// Half the gap is peeled off each edge of every cut.
	const half = pad / 2

	return angles.map(({ index, share, mid, start, sweep }) => {
		// A sliver narrower than the cuts shrinks its own offset: a donut's is
		// bounded by its inner ring, a pie's by keeping the offset edges' tip
		// inside half the radius so the wedge never inverts.
		const pinch =
			innerRadius > 0
				? innerRadius * Math.sin((sweep * 0.35 * Math.PI) / 180)
				: radius * 0.5 * Math.sin((sweep * Math.PI) / 360)

		const offset = Math.min(half, pinch)

		// The gapless wedge (offset 0) runs its edges to the boundary each channel
		// is centered on: the slice's half of it.
		return {
			index,
			d: slicePath(cx, cy, radius, innerRadius, start, start + sweep, offset),
			hit: slicePath(cx, cy, radius, innerRadius, start, start + sweep, 0),
			share,
			mid,
			centroid: at(cx, cy, pieCentroidRadius(radius, innerRadius, share), mid),
		}
	})
}

/**
 * The pie `t` of the way from the slices `from` to the slices `to`: the frames
 * of the morph that a legend toggle plays. Both sets slice the same rows, and
 * only the angles move. The geometry in `options` draws every frame.
 *
 * @remarks Each row takes its start and its sweep from each set. A row with no
 * slice in a set takes a zero sweep at the end of the slice before it, which is
 * where it would sit if it had one. Each set thus tiles the circle in row order,
 * and the linear blend of two such tilings tiles it too. The slices therefore
 * stay in contact through the whole morph. A row that leaves shrinks to nothing
 * where it stands, and a row that comes back grows from its own place. At
 * `t = 1` a row that left has a zero sweep and draws no slice.
 * @internal
 */
export function pieSliceMorph(
	from: PieSlice[],
	to: PieSlice[],
	t: number,
	options: PieSlicesOptions,
): PieSlice[] {
	const spans = (slices: PieSlice[]) =>
		new Map(
			slices.map((slice) => {
				const sweep = slice.share * 360

				return [slice.index, { start: slice.mid - sweep / 2, sweep }]
			}),
		)

	const before = spans(from)

	const after = spans(to)

	const rows = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a - b)

	// The end of the last slice so far in each set, where a row with no slice sits.
	let edgeBefore = 0

	let edgeAfter = 0

	return slicesAt(
		rows.map((index) => {
			const a = before.get(index) ?? { start: edgeBefore, sweep: 0 }

			const b = after.get(index) ?? { start: edgeAfter, sweep: 0 }

			edgeBefore = a.start + a.sweep

			edgeAfter = b.start + b.sweep

			const start = a.start + (b.start - a.start) * t

			const sweep = a.sweep + (b.sweep - a.sweep) * t

			return { index, share: sweep / 360, mid: start + sweep / 2, start, sweep }
		}),
		options,
	)
}

/**
 * Whether an estimated `chars`-wide label fits inside a slice at its centroid.
 * The clearance to both radial edges must cover half the text, and the ring
 * must be deep enough for a text line. Labels that fail are omitted (never
 * clipped) and the tooltip and data table still carry the value.
 *
 * @internal
 */
export function segmentLabelFits(
	chars: number,
	share: number,
	centroidRadius: number,
	depth: number,
	charWidth: number,
): boolean {
	if (depth < 16) return false

	if (share >= 1) return true

	const half = Math.min(share * 360, 180) / 2

	const clearance = centroidRadius * Math.sin((half * Math.PI) / 180)

	return clearance >= (chars * charWidth) / 2 + 4
}

/** A short radial leader out from the slice edge before the label. @internal */
export const CALLOUT_LEADER = 14

/** The horizontal nub the leader turns through toward its label. @internal */
export const CALLOUT_NUB = 10

/** The constant gap between a leader's end and its label text. @internal */
export const CALLOUT_TEXT_GAP = 6

/** The minimum vertical spacing between stacked callout labels. @internal */
export const CALLOUT_LINE = 15

/**
 * Estimated glyph advance of a callout label's character. The pie measures the
 * rendered width of each callout (`useChartTextWidth`), and this estimate is
 * the fallback before that measurement: on the server and in the first client
 * render. A callout label is a proportionally set name with a `font-medium`
 * weight. In the docs font, such names measure from 7.4 to 8.7 px for each
 * character at `text-sm`.
 *
 * @internal
 */
export const CALLOUT_CHAR_WIDTH = 8

/**
 * The px room of a callout label on each side of the pie. The frame reserves it
 * in CSS, so the box size is a function of the width alone and never of a
 * label. A label wider than the column cuts its name and keeps its share.
 *
 * @internal
 */
export const CALLOUT_COLUMN = 120

/**
 * The narrowest frame in px that draws callouts. It is the first step of the
 * ladder of the chart widths ({@link CHART_LADDER}) where the two columns take
 * at most half of the width. Thus the callouts come and go only at a step of
 * the ladder. A narrower pie draws no callouts, and the legend names its
 * slices.
 *
 * @internal
 */
export const CALLOUT_MIN_WIDTH =
	CHART_LADDER.find((step) => step >= 4 * CALLOUT_COLUMN) ?? 4 * CALLOUT_COLUMN

/**
 * The most degrees of the leader circle that one straight step of a moved
 * leader spans. The chord of a step that short stays outside the pie body for
 * any radius up to about 3,600 px.
 *
 * @internal
 */
const LEADER_STEP = 10

/** One placed callout: a leader out to a label set beside its slice. @internal */
export type PieCallout = {
	/** The datum's index: the label text and color key off it. */
	index: number
	/** The slice's mid-angle, so a callout can sync its reveal to the sweep. */
	mid: number
	/**
	 * The leader polyline points, `"x,y x,y …"`: edge, radial elbow, nub. The
	 * leader of a label that the declump moved also follows the leader circle
	 * from the elbow to the height of the label.
	 */
	leader: string
	/** The label anchor x, a constant gap past the nub. */
	x: number
	/** The label baseline y, after declumping. */
	y: number
	/** Right-side labels read outward from the start, left-side from the end. */
	anchor: 'start' | 'end'
	/**
	 * Where the leader turns to the nub: the elbow, or the end of its run along
	 * the leader circle.
	 */
	knee: { x: number; y: number }
	/**
	 * Whether the declump moved the label off the height of its elbow. Its
	 * leader then follows the leader circle.
	 */
	moved: boolean
}

/** Options for {@link pieCallouts}. @internal */
export type PieCalloutsOptions = {
	cx: number
	cy: number
	radius: number
	/** The frame's usable y band, so a declumped run stays on-screen. */
	top: number
	bottom: number
}

/**
 * Pushes the ys apart to at least `gap`, keeping their order, and keeps each y
 * inside `[top, bottom]`. Returns the resolved ys in the input order.
 *
 * @remarks
 * A pass from the top moves each y down to `top` and to one gap below the y
 * above it. A pass from the bottom then moves each y up to `bottom` and to one
 * gap above the y below it. A y moves only as far as a rule needs, so a label
 * stays as near its slice as the band lets it.
 *
 * The band holds `n` ys when `(n - 1) * gap` is at most `bottom - top`, and
 * `pieCallouts` passes no more than that. The second pass then leaves each y at
 * or below `bottom`, and at or above the value that the first pass gave it,
 * which is at or above `top`. A single slide of the whole run could not keep
 * both edges: a run with one y near the top and several near the foot slid up
 * past `top`, and the slide back down pushed its last y past `bottom`.
 *
 * @internal
 */
function declumpLabels(ys: number[], top: number, bottom: number, gap: number): number[] {
	const order = ys.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y)

	let floor = top

	for (const item of order) {
		item.y = Math.max(item.y, floor)

		floor = item.y + gap
	}

	let ceiling = bottom

	for (let i = order.length - 1; i >= 0; i--) {
		const item = order[i]

		if (!item) continue

		item.y = Math.min(item.y, ceiling)

		ceiling = item.y - gap
	}

	const resolved = new Array<number>(ys.length)

	for (const item of order) resolved[item.index] = item.y

	return resolved
}

/**
 * The half-width of the leader circle of radius `circle`, at `dy` below its
 * center. A callout on that circle sits this far to the side of the center. It
 * is `0` past the top or the foot of the circle.
 *
 * @internal
 */
function circleHalfWidth(circle: number, dy: number): number {
	return Math.sqrt(Math.max(0, circle * circle - dy * dy))
}

/**
 * The leader of a callout that the declump moved to the height `y`. It runs out
 * from the slice edge to the elbow. From there it follows the leader circle to
 * the knee at the height of the label, in steps of at most {@link LEADER_STEP}.
 * The leader therefore never crosses the pie body. Returns the points and the
 * knee.
 *
 * @internal
 */
function movedLeader(
	{ cx, cy, circle }: { cx: number; cy: number; circle: number },
	mid: number,
	y: number,
	dir: 1 | -1,
): { points: string[]; knee: { x: number; y: number } } {
	// The angle of the knee, clockwise from the top, on the side of the slice. A
	// label past the top or the foot of the circle turns at that end of it.
	const turn = (Math.acos(clamp((cy - y) / circle, -1, 1)) * 180) / Math.PI

	const to = dir > 0 ? turn : 360 - turn

	const steps = Math.max(1, Math.ceil(Math.abs(to - mid) / LEADER_STEP))

	const turns = Array.from({ length: steps }, (_, step) =>
		at(cx, cy, circle, mid + ((to - mid) * (step + 1)) / steps),
	)

	return {
		points: turns.map((point) => `${point.x},${point.y}`),
		knee: turns.at(-1) ?? at(cx, cy, circle, to),
	}
}

/**
 * The radial run of the leader of a callout at `mid` degrees: from the slice
 * edge out to the elbow, {@link CALLOUT_LEADER} long.
 *
 * @internal
 */
export function calloutRun(mid: number): { x: number; y: number } {
	return at(0, 0, CALLOUT_LEADER, mid)
}

/**
 * The `count` entries of the largest slices, in their first order. @internal
 */
function largest<E extends { slice: PieSlice }>(entries: E[], count: number): E[] {
	if (entries.length <= count) return entries

	const kept = new Set(entries.toSorted((a, b) => b.slice.share - a.slice.share).slice(0, count))

	return entries.filter((entry) => kept.has(entry))
}

/**
 * Places a callout beside each slice. Each callout has three parts:
 *
 * - A short radial leader out from the edge along the slice's bisector, to an
 *   elbow on the leader circle.
 * - A nub. It reaches past the leader circle over the whole height of the
 *   label, so no label sits on the leader of another.
 * - A label a constant gap past it.
 *
 * Slices are split left / right of the center, and their labels declumped per
 * side. A crowded pie therefore stacks them without overlap instead of piling
 * them on one point. A label that the declump moves stays on the leader circle
 * at its new height, and its leader follows the circle there. The label and
 * its leader therefore never sit on the pie body. A side with more labels than
 * its height holds keeps the labels of its largest slices, and the rest take no
 * callout. The data table still reads every slice. Pure, so the placement is
 * unit-testable in isolation.
 *
 * @internal
 */
export function pieCallouts(
	slices: PieSlice[],
	{ cx, cy, radius, top, bottom }: PieCalloutsOptions,
): PieCallout[] {
	const circle = radius + CALLOUT_LEADER

	const placed = slices.map((slice) => {
		const elbow = at(cx, cy, circle, slice.mid)

		return { slice, elbow, dir: elbow.x >= cx ? (1 as const) : (-1 as const) }
	})

	// The labels one side holds at the declump gap, from `top` to `bottom`.
	const capacity = Math.max(0, Math.floor((bottom - top) / CALLOUT_LINE) + 1)

	return [1, -1].flatMap((dir) => {
		const side = largest(
			placed.filter((entry) => entry.dir === dir),
			capacity,
		)

		const ys = declumpLabels(
			side.map((entry) => entry.elbow.y),
			top,
			bottom,
			CALLOUT_LINE,
		)

		return side.map((entry, order) => {
			const edge = at(cx, cy, radius, entry.slice.mid)

			const y = ys[order] ?? entry.elbow.y

			const moved =
				y === entry.elbow.y
					? { points: [], knee: entry.elbow }
					: movedLeader({ cx, cy, circle }, entry.slice.mid, y, entry.dir)

			// The label spans half a line above and below `y`. Near the top or the foot
			// the leader circle widens fast across that band, and the leaders of other
			// labels follow it there. So the nub reaches past the circle over the
			// whole band, and no label sits on a line to another label.
			const clear = circleHalfWidth(circle, Math.max(0, Math.abs(y - cy) - CALLOUT_LINE / 2))

			const nubX = cx + dir * Math.max(Math.abs(moved.knee.x - cx) + CALLOUT_NUB, clear)

			return {
				index: entry.slice.index,
				mid: entry.slice.mid,
				leader: [
					`${edge.x},${edge.y}`,
					`${entry.elbow.x},${entry.elbow.y}`,
					...moved.points,
					`${nubX},${y}`,
				].join(' '),
				x: nubX + CALLOUT_TEXT_GAP * dir,
				y,
				anchor: dir > 0 ? ('start' as const) : ('end' as const),
				knee: moved.knee,
				moved: moved.points.length > 0,
			}
		})
	})
}

/** A solved pie fit: the radius every callout clears the frame at, and the center-x that clears it. @internal */
export type PieCalloutFit = {
	/**
	 * The largest radius, at most `maxRadius`, whose callouts, each hugging its
	 * own slice's angle, still land inside `frameWidth`.
	 */
	radius: number
	/**
	 * The pie's center x. It splits the room that the callouts leave between the
	 * two sides, so the pie and its callouts sit centered in the frame. At the
	 * uncapped fit no room is left, and the outermost callout on each side lands
	 * flush against the frame. The two sides' demands rarely match, so this is
	 * rarely `frameWidth / 2`. With fewer than two slices there is nothing to
	 * balance, and this stays `frameWidth / 2`.
	 */
	cx: number
}

/** Options for {@link pieCalloutFit}. @internal */
export type PieCalloutFitOptions = {
	/** Every row's raw value, so a hidden (nulled) row takes no slice. */
	values: (number | null)[]
	/** Each row's callout text, indexed like `values`. */
	texts: string[]
	/** The rendered width of a callout text. */
	textWidth: TextWidth
	/** The frame's available width. */
	frameWidth: number
	/**
	 * The largest radius that the frame height lets the pie draw at.
	 * @defaultValue no cap
	 */
	maxRadius?: number
}

/**
 * One callout as the fit reads it: its natural height on the leader circle, and
 * the width of its text. The height is a fraction of the circle's radius, `-1`
 * at the top and `1` at the foot.
 *
 * @internal
 */
type FitCallout = { lift: number; width: number }

/**
 * The callouts of one side, `dir`, in the order the declump stacks them: top to
 * bottom by natural height. The order holds at every radius, because each
 * natural height scales with the leader circle. Each text width is read once.
 *
 * @internal
 */
function fitSide(
	angles: { index: number; mid: number }[],
	texts: string[],
	textWidth: TextWidth,
	dir: 1 | -1,
): FitCallout[] {
	// The side test is the one of {@link pieCallouts}: an elbow at or right of the center goes right.
	return angles
		.map(({ index, mid }) => ({ index, ...at(0, 0, 1, mid) }))
		.filter(({ x }) => (x >= 0 ? 1 : -1) === dir)
		.map(({ index, y }) => ({ lift: y, width: textWidth(texts[index] ?? '') }))
		.sort((a, b) => a.lift - b.lift)
}

/**
 * The widest the leader circle gets over the heights `from` to `to`, both
 * relative to its center. It is the radius where the span crosses the center
 * line. Else it is the half-width at the end nearer that line.
 *
 * @internal
 */
function spanHalfWidth(circle: number, from: number, to: number): number {
	if (from <= 0 && to >= 0) return circle

	return circleHalfWidth(circle, to < 0 ? to : from)
}

/**
 * How far one side's callouts reach from the center at `radius`: the widest
 * label, or the disc itself. It mirrors the declump of {@link pieCallouts},
 * where a moved label stays on the leader circle. The declump pushes each label
 * at least a line below the label above it. A run past the foot of the circle
 * can then slide up by that overflow. A full side also drops the labels of its
 * smallest slices. So each label sits between its own height less the overflow
 * and its pushed height. Its reach is the widest the circle gets over that span.
 * The bound is exact for a label that does not move. `pushed` is the scratch
 * the heights of the side go into.
 *
 * @internal
 */
function sideReach(side: FitCallout[], radius: number, pushed: Float64Array): number {
	const circle = radius + CALLOUT_LEADER

	let last = Number.NEGATIVE_INFINITY

	for (let order = 0; order < side.length; order++) {
		last = Math.max((side[order] as FitCallout).lift * circle, last + CALLOUT_LINE)

		pushed[order] = last
	}

	const overflow = Math.max(0, last - circle)

	let reach = radius

	for (let order = 0; order < side.length; order++) {
		const { lift, width } = side[order] as FitCallout

		const from = lift * circle - overflow

		const to = pushed[order] as number

		// The nub reaches past the knee, and past the circle over the band of the
		// label, as in pieCallouts.
		const nub = Math.max(
			spanHalfWidth(circle, from, to) + CALLOUT_NUB,
			spanHalfWidth(circle, from - CALLOUT_LINE / 2, to + CALLOUT_LINE / 2),
		)

		reach = Math.max(reach, nub + CALLOUT_TEXT_GAP + width)
	}

	return reach
}

/**
 * The largest radius, at most `maxRadius`, and the center-x under which every
 * callout lands inside `frameWidth`. Each callout hugs its own slice's angle,
 * the way {@link pieCallouts} places it. This is the tight inverse of that
 * placement. The frame therefore reserves only the room the real outermost
 * label on each side needs. A flat margin, sized as if every label sat at
 * 3 o'clock, reserves more.
 *
 * @remarks A callout that does not move reaches its slice's horizontal pull
 * times `radius + leader`, plus its nub, gap, and text. Near the top or the
 * foot, the nub reaches past the circle over the height of the label instead.
 * A callout that the declump moves reaches the half-width of the leader circle
 * at its height instead ({@link sideReach}).
 *
 * The pair of side reaches does not always grow with the radius. The declump
 * keeps a fixed line between labels, so a run of labels overflows a small
 * circle further and can move a label up to where the circle is wide. A radius
 * below one that fits can therefore fail to fit. So the fit tests `maxRadius`
 * first, and else narrows to one radius under it by bisection. Each step keeps
 * a radius that fits. A pie that the frame height caps thus takes a radius
 * that fits too, never only the cap.
 *
 * Below two slices there is nothing to balance between two sides. Then `cx`
 * stays centered, and the margin falls back to the flat case for the one label.
 * @internal
 */
export function pieCalloutFit({
	values,
	texts,
	textWidth,
	frameWidth,
	maxRadius = Number.POSITIVE_INFINITY,
}: PieCalloutFitOptions): PieCalloutFit {
	const angles = sliceAngles(values)

	const cap = clamp(maxRadius, 0, frameWidth)

	if (angles.length < 2) {
		const widest = texts.reduce((max, text) => Math.max(max, textWidth(text)), 0)

		const radius = frameWidth / 2 - CALLOUT_LEADER - CALLOUT_NUB - CALLOUT_TEXT_GAP - widest

		return { radius: clamp(radius, 0, cap), cx: frameWidth / 2 }
	}

	// Each side's callouts and a scratch for their heights, made once for the
	// whole search. A side's reach at a radius is the furthest any of its
	// callouts extends from center, mirroring the placement of `pieCallouts`. The
	// disc itself is the least reach: a side whose callouts all sit near 12 or 6
	// o'clock still holds half the disc.
	const right = fitSide(angles, texts, textWidth, 1)

	const left = fitSide(angles, texts, textWidth, -1)

	const pushed = new Float64Array(Math.max(right.length, left.length))

	const room = (radius: number) =>
		frameWidth - sideReach(right, radius, pushed) - sideReach(left, radius, pushed)

	let lo = 0

	if (room(cap) >= 0) lo = cap
	else {
		let hi = cap

		for (let i = 0; i < 40; i++) {
			const mid = (lo + hi) / 2

			if (room(mid) < 0) hi = mid
			else lo = mid
		}
	}

	return { radius: lo, cx: sideReach(left, lo, pushed) + room(lo) / 2 }
}
