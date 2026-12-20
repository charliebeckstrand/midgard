/**
 * Pure geometry for the cell bars of a {@link BarChart} (its `cells` prop): each
 * bar drawn as a column of square cells, each cell one fixed step of the value
 * axis. The grid follows the ticks of the value scale, so each gridline falls
 * on a cell edge. A cell bar is a {@link BarMark}: its path holds each lit cell,
 * and its hit rect spans the lit column. Thus the bar renderer, the emphasis,
 * and the hit test take a cell bar with no change.
 */

import { coord } from '../../../../plot/coords'
import { MARK_GAP } from '../chart-constants'
import type { ChartOrientation } from '../chart-orientation'
import type { BandScale, ValueScale } from '../chart-scale'
import type { BarMark, TrackMark } from './bar'
import { barSpanFields, groupSlots } from './bar'
import { CELL_RADIUS } from './heatmap'

/**
 * The least distance from one cell to the next along the value axis, in
 * `viewBox` units. A step whose cells come closer takes a whole multiple of
 * itself, so a cell keeps a visible body past its gap.
 *
 * @internal
 */
export const MIN_CELL_PITCH = 8

/**
 * The divisions of a tick step that an automatic cell step can take. Each one
 * gives a round value for a 1, 2, or 5 tick step, and puts each gridline on a
 * cell edge.
 *
 * @internal
 */
const TICK_DIVISIONS = [1, 2, 4, 5, 10] as const

/**
 * The cell grid of one value scale: the value of a cell, and where the cells
 * sit along the value axis.
 *
 * @internal
 */
export type CellGrid = {
	/** The value of one cell. */
	step: number
	/** The distance from one cell edge to the next, in `viewBox` units. It is positive. */
	pitch: number
	/** The side of the square cell: the pitch less the gap, capped at the bar thickness. */
	side: number
	/** The position of the zero value on the value axis. */
	zero: number
	/** `1` when a larger value sits at a larger coordinate (horizontal), `-1` when it sits lower (vertical). */
	direction: 1 | -1
	/**
	 * The first whole cell slot in the domain, as a signed index from zero: slot
	 * `i` spans `i` to `i + 1` steps. It is above zero when a pinned floor of
	 * the domain is above zero.
	 */
	first: number
	/** The end of the whole cell slots in the domain, after the last slot. */
	last: number
}

/** The tick step of a scale, or its span when it has fewer than two ticks. @internal */
function tickStep(scale: ValueScale): number {
	const [first, second] = scale.ticks

	if (first !== undefined && second !== undefined && second > first) return second - first

	return scale.domain[1] - scale.domain[0]
}

/**
 * The step of an automatic grid: the division of the tick step whose cells
 * come nearest to square, among the divisions whose pitch is not under
 * {@link MIN_CELL_PITCH}. With no such division, it is the tick step itself.
 *
 * The miss is the ratio of the cell side (the pitch less the gap) to the bar
 * thickness, on a log scale. Thus a cell at half the thickness misses as far
 * as a cell at twice the thickness. The gap is fixed, so a pitch that is too
 * small takes its loss from the cell, not from the space between the cells. A
 * ratio keeps a finer grid with small cells from winning over a grid of whole
 * cells when the plot grows, as when the band row of the x axis drops.
 *
 * @internal
 */
function autoStep(tick: number, unit: number, thickness: number): number {
	let best = tick

	let bestMiss = Number.POSITIVE_INFINITY

	for (const division of TICK_DIVISIONS) {
		const step = tick / division

		const pitch = step * unit

		if (pitch < MIN_CELL_PITCH) break

		const miss = Math.abs(Math.log((pitch - MARK_GAP) / thickness))

		if (miss < bestMiss) {
			best = step

			bestMiss = miss
		}
	}

	return best
}

/**
 * The cell grid of a linear value scale. The cell step is `step` when it is a
 * positive number, else a division of the tick step that gives square cells
 * ({@link autoStep}). A step whose pitch is under {@link MIN_CELL_PITCH} takes
 * the smallest whole multiple of itself that fits, so each cell stands for a
 * whole number of steps.
 *
 * @param thickness - The bar thickness, which caps the side of a cell.
 * @returns The grid, or `null` for a domain with no span.
 * @internal
 */
export function cellGrid(scale: ValueScale, thickness: number, step?: number): CellGrid | null {
	const [low, high] = scale.domain

	const span = high - low

	if (!(span > 0)) return null

	const signed = (scale.map(high) - scale.map(low)) / span

	const unit = Math.abs(signed)

	if (!(unit > 0)) return null

	const base = step !== undefined && step > 0 && Number.isFinite(step) ? step : undefined

	const chosen = base ?? autoStep(tickStep(scale), unit, thickness)

	const resolved = chosen * Math.max(1, Math.ceil(MIN_CELL_PITCH / (chosen * unit) - 1e-9))

	const pitch = resolved * unit

	// The slots stay on whole steps from zero, so each gridline falls on a cell
	// edge, also when a pinned bound keeps zero out of the domain. A tiny
	// tolerance keeps a domain edge that sits on a cell edge, for a step that has
	// no exact binary form, such as 0.1.
	// `|| 0` writes a floor at zero as 0, not -0.
	const first = Math.ceil(low / resolved - 1e-9) || 0

	return {
		step: resolved,
		pitch,
		side: Math.max(1, Math.min(thickness, pitch - MARK_GAP)),
		zero: scale.map(low) + (0 - low) * signed,
		direction: signed > 0 ? 1 : -1,
		first,
		last: Math.max(first, Math.floor(high / resolved + 1e-9)),
	}
}

/**
 * The number of cells that a value lights: its value in steps, rounded. A
 * value other than zero lights at least one cell, so a small value does not
 * vanish. The bar draws only the slots in the domain ({@link cellMark}).
 *
 * @internal
 */
export function cellCount(value: number, grid: CellGrid): number {
	if (value === 0 || !Number.isFinite(value)) return 0

	return Math.max(1, Math.round(Math.abs(value) / grid.step))
}

/** A rounded square, as one closed subpath. @internal */
function squarePath(x: number, y: number, side: number): string {
	const r = Math.min(CELL_RADIUS, side / 4)

	const x0 = coord(x)

	const y0 = coord(y)

	const x1 = coord(x + side)

	const y1 = coord(y + side)

	const xr0 = coord(x + r)

	const xr1 = coord(x + side - r)

	const yr0 = coord(y + r)

	const yr1 = coord(y + side - r)

	const rr = coord(r)

	return `M ${xr0} ${y0} H ${xr1} A ${rr} ${rr} 0 0 1 ${x1} ${yr0} V ${yr1} A ${rr} ${rr} 0 0 1 ${xr1} ${y1} H ${xr0} A ${rr} ${rr} 0 0 1 ${x0} ${yr1} V ${yr0} A ${rr} ${rr} 0 0 1 ${xr0} ${y0} Z`
}

/**
 * The value-axis position of the near edge of the cell slot `index`. Slot `0`
 * spans zero to one step, and slot `-1` spans minus one step to zero.
 *
 * @internal
 */
function slotEdge(grid: CellGrid, index: number): number {
	return grid.zero + grid.direction * index * grid.pitch
}

/**
 * The path of the cell slots `from` to `to` (exclusive) in one bar slot, as
 * one string of rounded squares. Each square centers in its cell slot and in
 * the bar slot.
 *
 * @internal
 */
function cellRun(
	grid: CellGrid,
	from: number,
	to: number,
	c0: number,
	thickness: number,
	orientation: ChartOrientation,
): string {
	const across = c0 + (thickness - grid.side) / 2

	const parts: string[] = []

	for (let index = from; index < to; index++) {
		const a = slotEdge(grid, index)

		const b = slotEdge(grid, index + 1)

		const along = (a + b) / 2 - grid.side / 2

		parts.push(
			orientation === 'vertical'
				? squarePath(across, along, grid.side)
				: squarePath(along, across, grid.side),
		)
	}

	return parts.join(' ')
}

/** The cell bar of one bar slot, from its lit range of cell slots. @internal */
function cellMark(
	grid: CellGrid,
	range: [number, number],
	c0: number,
	thickness: number,
	orientation: ChartOrientation,
): BarMark | null {
	// Only the slots in the domain draw, as a plain bar clamps to the plot.
	const from = Math.max(range[0], grid.first)

	const to = Math.min(range[1], grid.last)

	if (from >= to) return null

	const a = slotEdge(grid, from)

	const b = slotEdge(grid, to)

	// A bar grows away from zero, so its data end is the edge that is not zero.
	const [end, base] = range[1] > 0 ? [b, a] : [a, b]

	// The path builds on its first read. The step search of the prepaint reads
	// only the count of the cells, at each width that it tries.
	let d: string | undefined

	return {
		...barSpanFields(orientation, end, base, c0, c0 + thickness),
		cells: to - from,
		get d() {
			d ??= cellRun(grid, from, to, c0, thickness, orientation)

			return d
		},
	}
}

/**
 * Projects series-major values onto grouped cell bars. Each series reads its
 * own grid (`grids`, aligned to `values`), so a series on the secondary axis
 * takes the step of that axis. A series with no grid takes no marks.
 *
 * @remarks A bar lights {@link cellCount} cells from zero. A `null` or zero
 * value lights no cell.
 * @internal
 */
export function cellBarMarks(
	values: (number | null)[][],
	grids: (CellGrid | null)[],
	band: BandScale,
	orientation: ChartOrientation = 'vertical',
	thick = false,
): (BarMark | null)[][] {
	const { thickness, start } = groupSlots(band, values.length, thick)

	return values.map((series, seriesIndex) => {
		const grid = grids[seriesIndex]

		return series.map((value, index) => {
			if (!grid || value === null) return null

			const count = cellCount(value, grid)

			const range: [number, number] = value < 0 ? [-count, 0] : [0, count]

			return cellMark(grid, range, start(index, seriesIndex), thickness, orientation)
		})
	})
}

/**
 * Projects series-major values onto one stacked column of cells per category.
 * The running totals round, not each segment: segment `s` lights the cells
 * from the count of the total below it to the count of the total through it.
 * The height of the column is then the count of its whole total, and a small
 * segment can light no cell.
 *
 * @remarks Positive values only, as {@link stackedBarMarks}: a `null`, zero,
 * or negative value takes no segment.
 * @internal
 */
export function stackedCellBarMarks(
	values: (number | null)[][],
	grid: CellGrid | null,
	band: BandScale,
	orientation: ChartOrientation = 'vertical',
	thick = false,
): (BarMark | null)[][] {
	const count = values[0]?.length ?? 0

	const { thickness, start } = groupSlots(band, 1, thick)

	const totals = new Array<number>(count).fill(0)

	return values.map((series) =>
		series.map((value, index) => {
			if (!grid || value === null || !Number.isFinite(value) || value <= 0) return null

			const below = totals[index] ?? 0

			const through = below + value

			totals[index] = through

			const range: [number, number] = [cellCount(below, grid), cellCount(through, grid)]

			return cellMark(grid, range, start(index, 0), thickness, orientation)
		}),
	)
}

/**
 * The track of cell bars: each whole cell of the domain, in each bar slot. The
 * lit cells draw over it at the same places, so it shows as the empty cells.
 * It holds the lit places too, so a bar that grows, shrinks, or dims shows the
 * grid under it, not a hole. Grouped bars take one column for each series,
 * through the grid of the series, and a stacked column takes one (`grids`
 * holds its one grid).
 *
 * @internal
 */
export function cellTrackMarks(
	grids: (CellGrid | null)[],
	count: number,
	band: BandScale,
	orientation: ChartOrientation = 'vertical',
	thick = false,
): TrackMark[] {
	const { thickness, start } = groupSlots(band, grids.length, thick)

	return Array.from({ length: count }, (_, index) =>
		grids.flatMap((grid, seriesIndex) => {
			const mark =
				grid &&
				cellMark(grid, [grid.first, grid.last], start(index, seriesIndex), thickness, orientation)

			return mark ? [mark] : []
		}),
	).flat()
}

/**
 * The snap stops of the bars, moved to the drawn data ends. Each stop of a
 * series with a mark in that category moves to the data end of the mark, so
 * the crosshair and the keyboard cursor stop on the last lit cell, not inside
 * it. A stop with no mark, such as a value of zero, stays.
 *
 * @param indices - The own index of each series, aligned to `marks`.
 * @internal
 */
export function markEndSnaps(
	stops: { points: number[][]; series: number[][] },
	marks: (BarMark | null)[][],
	indices: number[],
	orientation: ChartOrientation = 'vertical',
): { points: number[][]; series: number[][] } {
	const slot = new Map(indices.map((series, order) => [series, order]))

	const points = stops.points.map((positions, category) =>
		positions.map((position, stop) => {
			const order = slot.get(stops.series[category]?.[stop] ?? -1)

			const mark = order === undefined ? null : marks[order]?.[category]

			return mark ? dataEnd(mark, orientation) : position
		}),
	)

	return { points, series: stops.series }
}

/** The value-axis position of the data end of a bar: the edge away from zero. @internal */
function dataEnd(mark: BarMark, orientation: ChartOrientation): number {
	if (orientation === 'vertical') return mark.positive ? mark.top : mark.bottom

	return mark.positive ? mark.x1 : mark.x
}
