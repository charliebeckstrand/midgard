/**
 * Pure geometry for the callouts of a cartesian chart: the badge that a
 * callout reference (`mark: 'callout'`) draws past the outermost mark of its category.
 * It is independent of React and styling, so the placement is unit-testable in
 * isolation.
 */

import { CALLOUT_GAP, CALLOUT_HEIGHT } from '../chart-constants'
import type { ChartOrientation, PlotRect } from '../chart-orientation'
import type { LabelBox } from './label'
import { meetsMarks, overlaps } from './label'
import type { Occupant, PlotOccupancy } from './occupancy'
import { EMPTY_PLOT, LABEL_RULES, findLines, findOccupants } from './occupancy'

/** One callout to place: its reference index, its row, its text, and the width of its badge. @internal */
export type CalloutInput = {
	/** The index of the reference in the `references` prop. */
	index: number
	/** The row of the category of the callout. */
	row: number
	text: string
	/** The estimated width of the badge, in px: its label, its padding, and its icon. */
	width: number
}

/**
 * One placed callout. The badge draws in HTML, so its size is the size of its
 * text. It anchors at the point (`x`, `y`) on the side that faces its mark, and
 * `align` moves it by a share of its own size: `[0.5, 1]` centers it over the
 * point, with its bottom edge on it. The box is the estimated extent, which the
 * standing labels and the other callouts keep off.
 *
 * @internal
 */
export type PlacedCallout = {
	index: number
	row: number
	text: string
	/** The estimated box of the badge, in `viewBox` units. */
	box: LabelBox
	/** The anchor of the badge. */
	x: number
	y: number
	/** The share of the width and of the height of the badge that sits before the anchor. */
	align: readonly [number, number]
}

/** The marks that a callout reads, per category. @internal */
export type CalloutMarks = {
	/** Per category, the band-axis center. */
	bandPositions: readonly number[]
	/** Per category, the value-axis position of each drawn mark. */
	points: readonly (readonly number[])[]
	/** The value-axis position of zero, where a bar starts. */
	baseline: number
}

/**
 * The value-axis position of the far edge of each label of `row`: the edge
 * away from `baseline`. @internal
 */
function labelEdges(
	labels: readonly Occupant[],
	row: number,
	orientation: ChartOrientation,
	baseline: number,
): number[] {
	return labels.flatMap((label) => {
		if (label.datum !== row) return []

		const [low, high] = orientation === 'vertical' ? [label.y0, label.y1] : [label.x0, label.x1]

		return [(low + high) / 2 < baseline ? low : high]
	})
}

/** The value-axis position of the mark farthest from the baseline, or `null` where the category draws none. @internal */
function outermost(points: readonly number[], baseline: number): number | null {
	let best: number | null = null

	for (const point of points) {
		if (best === null || Math.abs(point - baseline) > Math.abs(best - baseline)) best = point
	}

	return best
}

/** Moves `start`..`start + size` inside `low`..`high`, where it fits. @internal */
function clampSpan(start: number, size: number, low: number, high: number): number {
	return Math.max(low, Math.min(start, high - size))
}

/**
 * Places each callout past the outermost mark of its category, on the side
 * away from the baseline: above a bar that rises and below one that falls in
 * a vertical chart, and right or left of the bar in a horizontal chart. The
 * badge centers on the band, and sits {@link CALLOUT_GAP} from the end of the
 * mark. It also sits past the far edge of each bar value of its category in
 * `space`, so the badge does not cover the text. A badge stays inside the
 * frame (`frame`), so a badge at the end of the value axis takes the room that
 * the layout keeps past the plot. A category that draws no mark takes no
 * callout.
 *
 * A badge that meets a thing of `space` that callouts keep off
 * ({@link LABEL_RULES}) does not draw: a bar, a bar value, a drawn point or
 * line, or a rule. Where two badges overlap, the later one in the order of the
 * prop does not draw. Thus no badge covers the data, a rule, or another badge.
 * This occurs in a small chart, where a badge can be wider than its band. The
 * readout of the category and the reference list still carry the text.
 *
 * @internal
 */
export function placeCallouts(
	items: readonly CalloutInput[],
	marks: CalloutMarks,
	orientation: ChartOrientation,
	frame: PlotRect,
	space: PlotOccupancy = EMPTY_PLOT,
): PlacedCallout[] {
	const placed: PlacedCallout[] = []

	const { keepsOff } = LABEL_RULES.callout

	const obstacles = { markers: findOccupants(space, keepsOff), lines: findLines(space, keepsOff) }

	const values = findOccupants(space, ['bar-value'])

	for (const item of items) {
		const center = marks.bandPositions[item.row]

		const end = outermost(
			[
				...(marks.points[item.row] ?? []),
				...labelEdges(values, item.row, orientation, marks.baseline),
			],
			marks.baseline,
		)

		if (center === undefined || end === null) continue

		const callout =
			orientation === 'vertical'
				? verticalCallout(item, center, end, end <= marks.baseline, frame)
				: horizontalCallout(item, center, end, end >= marks.baseline, frame)

		if (placed.some((other) => overlaps(other.box, callout.box))) continue

		if (meetsMarks(callout.box, obstacles)) continue

		placed.push(callout)
	}

	return placed
}

/**
 * A callout over (or under) a vertical bar. Its bottom (or top) edge anchors
 * at the gap past the end of the bar, and it centers on the band, inside the
 * frame.
 *
 * @internal
 */
function verticalCallout(
	item: CalloutInput,
	center: number,
	end: number,
	up: boolean,
	frame: PlotRect,
): PlacedCallout {
	const near = up ? end - CALLOUT_GAP : end + CALLOUT_GAP

	const y0 = clampSpan(
		up ? near - CALLOUT_HEIGHT : near,
		CALLOUT_HEIGHT,
		frame.y,
		frame.y + frame.height,
	)

	const x0 = clampSpan(center - item.width / 2, item.width, frame.x, frame.x + frame.width)

	const box = { x0, x1: x0 + item.width, y0, y1: y0 + CALLOUT_HEIGHT }

	return {
		index: item.index,
		row: item.row,
		text: item.text,
		box,
		x: (box.x0 + box.x1) / 2,
		y: up ? box.y1 : box.y0,
		align: [0.5, up ? 1 : 0],
	}
}

/**
 * A callout to the right (or the left) of a horizontal bar. Its left (or
 * right) edge anchors at the gap past the end of the bar, and it centers on
 * the band, inside the frame.
 *
 * @internal
 */
function horizontalCallout(
	item: CalloutInput,
	center: number,
	end: number,
	right: boolean,
	frame: PlotRect,
): PlacedCallout {
	const near = right ? end + CALLOUT_GAP : end - CALLOUT_GAP

	const x0 = clampSpan(right ? near : near - item.width, item.width, frame.x, frame.x + frame.width)

	const y0 = clampSpan(center - CALLOUT_HEIGHT / 2, CALLOUT_HEIGHT, frame.y, frame.y + frame.height)

	const box = { x0, x1: x0 + item.width, y0, y1: y0 + CALLOUT_HEIGHT }

	return {
		index: item.index,
		row: item.row,
		text: item.text,
		box,
		x: right ? box.x0 : box.x1,
		y: (box.y0 + box.y1) / 2,
		align: [right ? 0 : 1, 0.5],
	}
}
