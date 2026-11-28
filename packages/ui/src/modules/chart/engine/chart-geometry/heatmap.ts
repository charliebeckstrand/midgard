/**
 * Pure geometry for the {@link HeatmapChart}: a row-major value matrix
 * projected onto a grid of axis-aligned cells, one band scale per axis.
 * Framework- and color-free, so the cell math is unit-testable in isolation.
 * The component resolves each cell's fill from the sequential color scale by
 * its value. That is the way the bar geometry emits shapes and leaves the slot
 * color to the render. Both axes are band scales, so a heatmap is the two-categorical
 * twin of the cartesian frame rather than a value-axis chart.
 */

import { MARK_GAP } from '../chart-constants'
import { type BandScale, bandIndexAt } from '../chart-scale'

/**
 * Cell corner radius; reads as a tile, not a pill. Clamped per cell below. A
 * cell of a cell bar takes it too. @internal
 */
export const CELL_RADIUS = 2

/**
 * One drawable cell: its rect, corner radius, grid position, and raw value.
 * Color-free: the component paints it from the value through the sequential
 * scale, and a `null` value takes the neutral no-data fill.
 *
 * @internal
 */
export type HeatmapCell = {
	/** The cell's left edge, in `viewBox` units. */
	x: number
	/** The cell's top edge. */
	y: number
	/** Drawable width inside its column slot, after the surface gap. */
	width: number
	/** Drawable height inside its row slot. */
	height: number
	/** Corner radius, clamped to half the lesser side so a thin cell never inverts. */
	radius: number
	/** Row (y-band) index: the hit test and hidden table key off it. */
	row: number
	/** Column (x-band) index. */
	col: number
	/** The cell's value, or `null` for a no-data cell drawn in the neutral fill. */
	value: number | null
	/** Stable `row:col` key: geometry-free, so a resize never remounts the cell. */
	key: string
}

/**
 * Projects a row-major value matrix onto cell marks. Cell `[row][col]` fills
 * its column's x-band slot crossed with its row's y-band slot. It is inset by
 * half {@link MARK_GAP} on every side, for the surface gap between tiles. The bands
 * are expected to be built with near-zero padding, so the gap comes from the
 * inset alone rather than doubling with band air.
 *
 * @remarks A `null` cell is still emitted, since it holds a grid slot and a
 * table cell. The component paints it the no-data fill rather than sampling the
 * scale. The inset is dropped on a cell too small to hold it, so a dense grid
 * degrades to touching tiles instead of vanishing.
 * @internal
 */
export function heatmapCells(
	matrix: (number | null)[][],
	xBand: BandScale,
	yBand: BandScale,
): HeatmapCell[] {
	const gap = MARK_GAP / 2

	const fitsX = xBand.width > MARK_GAP + 1

	const fitsY = yBand.width > MARK_GAP + 1

	const width = fitsX ? xBand.width - MARK_GAP : xBand.width

	const height = fitsY ? yBand.width - MARK_GAP : yBand.width

	return matrix.flatMap((columns, row) =>
		columns.map(
			(value, col): HeatmapCell => ({
				x: xBand.at(col) + (fitsX ? gap : 0),
				y: yBand.at(row) + (fitsY ? gap : 0),
				width: Math.max(0, width),
				height: Math.max(0, height),
				radius: Math.min(CELL_RADIUS, width / 2, height / 2),
				row,
				col,
				value,
				key: `${row}:${col}`,
			}),
		),
	)
}

/**
 * Resolves the cell under a pointer to its `[row, col]`, or `null` when the
 * point falls outside the grid. Reuses each band's slot arithmetic rather than
 * hit-testing every rect, so it stays O(1) as the grid grows.
 *
 * @internal
 */
export function cellAt(
	x: number,
	y: number,
	xBand: BandScale,
	yBand: BandScale,
	cols: number,
	rows: number,
): { row: number; col: number } | null {
	const col = bandIndexAt(x, xBand, cols)

	const row = bandIndexAt(y, yBand, rows)

	if (col === null || row === null) return null

	return { row, col }
}

/**
 * The stroke width of each of the two strokes that mark a cell: the ring and
 * its halo. It is half the surface gap ({@link MARK_GAP}). @internal
 */
export const CELL_RING_WIDTH = MARK_GAP / 2

/** The rect of a {@link cellRing}: a cell's box and corner radius. @internal */
export type CellRingRect = Pick<HeatmapCell, 'x' | 'y' | 'width' | 'height' | 'radius'>

/**
 * The rect of one stroke that marks a cell, moved off the cell edge by half the
 * stroke. The `'outer'` stroke (the ring) goes out, so it sits wholly in the
 * cell's half of the surface gap. The `'inner'` stroke (the halo) goes in, so
 * it sits wholly on the cell. The two therefore meet at the cell edge, and the
 * mark takes no neighbor's ground.
 *
 * @internal
 */
export function cellRing(cell: HeatmapCell, side: 'outer' | 'inner'): CellRingRect {
	const offset = side === 'outer' ? CELL_RING_WIDTH / 2 : -CELL_RING_WIDTH / 2

	return {
		x: cell.x - offset,
		y: cell.y - offset,
		width: Math.max(0, cell.width + 2 * offset),
		height: Math.max(0, cell.height + 2 * offset),
		radius: Math.max(0, cell.radius + offset),
	}
}

/**
 * The row-major index of the cell at a pair of band labels, or `null` when a
 * label names no column or no row of the grid. @internal
 */
export function cellIndex(
	columns: readonly string[],
	rows: readonly string[],
	cell: { x: string; y: string } | null | undefined,
): number | null {
	if (!cell) return null

	const col = columns.indexOf(cell.x)

	const row = rows.indexOf(cell.y)

	return col < 0 || row < 0 ? null : row * columns.length + col
}
