/**
 * Snap resolution shared by the crosshair and the tooltip. It holds the
 * per-category band centers and value points a snapping crosshair meets, and the
 * value nearest a pointer among them. Pure and framework-free, so both overlays that
 * ride the snap read it the same way, whichever way the chart faces.
 */

import type { ResolvedCrosshair } from './chart-crosshair'

/**
 * The snap targets a chart hands its snapping overlays: where the rules meet
 * and where the tooltip anchors when `crosshair.snap` is on. Positions are
 * one-dimensional along their own axes: the frame projects them onto the
 * screen through the chart's orientation.
 *
 * @internal
 */
export type ChartSnap = {
	/** Each category's band-axis center: the band rule's and the tooltip's snapped band position. */
	bandPositions: number[]
	/** Per category, the visible series' value-axis positions: the value rule's and tooltip's snap targets. */
	valuePoints: number[][]
}

/**
 * The snap bundle for a chart's overlays, or `undefined` when the crosshair
 * doesn't snap. It is the shared gate every cartesian chart feeds its frame, so
 * the targets flow through only when a snap actually needs them.
 *
 * @internal
 */
export function snapTargets(
	crosshair: ResolvedCrosshair | null,
	bandPositions: number[],
	valuePoints: number[][],
): ChartSnap | undefined {
	if (!crosshair?.snap) return undefined

	return { bandPositions, valuePoints }
}

/**
 * Per category, the stop of each series and the series behind it, in the order
 * of `owners`. `at(order, category)` gives the position of the series at
 * `order`, or `null` for a gap. One pass builds both lists, so a gap drops the
 * same stop from each, and the keyboard lane maps back to its series.
 *
 * @internal
 */
export function categoryStops(
	count: number,
	owners: readonly number[],
	at: (order: number, category: number) => number | null,
): { points: number[][]; series: number[][] } {
	const points = new Array<number[]>(count)

	const series = new Array<number[]>(count)

	for (let category = 0; category < count; category++) {
		const stops: number[] = []

		const behind: number[] = []

		for (const [order, owner] of owners.entries()) {
			const stop = at(order, category)

			if (stop === null) continue

			stops.push(stop)

			behind.push(owner)
		}

		points[category] = stops

		series[category] = behind
	}

	return { points, series }
}

/**
 * The position in `candidates` of the stop nearest `value`, or `null` when the
 * category has none. The first of two equidistant stops wins. The one
 * nearest-by-distance primitive: {@link nearestValue}, `scatterSnappedStop`, and
 * the scatter hit area all read through it. The tooltip anchor and the mark
 * isolation therefore never disagree.
 *
 * @internal
 */
export function nearestStopIndex(candidates: number[] | undefined, value: number): number | null {
	if (!candidates || candidates.length === 0) return null

	let bestIndex = 0

	let bestDistance = Number.POSITIVE_INFINITY

	for (const [index, candidate] of candidates.entries()) {
		const distance = Math.abs(candidate - value)

		if (distance < bestDistance) {
			bestIndex = index

			bestDistance = distance
		}
	}

	return bestIndex
}

/** The plot-y among `candidates` nearest to `value`, or `null` when the category has none. @internal */
export function nearestValue(candidates: number[] | undefined, value: number): number | null {
	const index = nearestStopIndex(candidates, value)

	return index === null ? null : (candidates?.[index] ?? null)
}

/**
 * The series behind the snapped stop nearest `coord` in category `index`'s
 * column, or `null` off every stop (an empty column, or no category). The same
 * resolution the tooltip anchors with ({@link nearestValue}), so the emphasized
 * mark and the snapped readout can never disagree. Moving along the rule toward
 * another series' point hands both to it at the midpoint between the stops. The
 * tooltip therefore always re-anchors ahead of the pointer, never under it.
 *
 * @internal
 */
export function snappedSeriesAt(
	valuePoints: number[][],
	snapSeries: number[][],
	index: number | null,
	coord: number,
): number | null {
	if (index === null) return null

	const stop = nearestStopIndex(valuePoints[index], coord)

	return stop === null ? null : (snapSeries[index]?.[stop] ?? null)
}
