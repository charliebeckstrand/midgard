/**
 * Pure geometry for the {@link HeatmapChart}: a row-major value matrix
 * projected onto a grid of axis-aligned cells, one band scale per axis.
 * Framework- and color-free, so the cell math is unit-testable in isolation.
 * The component resolves each cell's fill from the sequential color scale by
 * its value. That is the way the bar geometry emits shapes and leaves the slot
 * color to the render. Both axes are band scales, so a heatmap is the two-categorical
 * twin of the cartesian frame rather than a value-axis chart.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import { BAND_LABEL_HEIGHT, GUTTER_GAP, MARK_GAP, TICK_CHAR_WIDTH } from '../chart-constants'
import { buildBandTicks, plotRect, thinned } from '../chart-layout'
import type { PlotRect } from '../chart-orientation'
import { type BandScale, bandIndexAt, bandScale } from '../chart-scale'
import type { TextWidth } from '../chart-text-width'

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
 * The grid that a heatmap draws: the column and row labels, and the value of
 * each cell, row-major.
 *
 * @internal
 */
export type HeatmapGrid = {
	columns: string[]
	rows: string[]
	values: (number | null)[][]
}

/** The row labels of a heatmap: the drawn width of each, and each label as it draws. @internal */
export type HeatmapRowText = {
	width: TextWidth
	/** The label cut with an ellipsis to the room of the gutter, or whole. */
	fit: (label: string) => string
}

/**
 * The box that a heatmap draws in: its size in px, and whether the chart is in
 * the spark tier, which draws no axis.
 *
 * @internal
 */
export type HeatmapBox = { width: number; height: number; spark: boolean }

/**
 * The drawing of a heatmap in one box: the plot, the band scales of the
 * columns and the rows, the cells, and the axis labels.
 *
 * @internal
 */
export type HeatmapDrawing = {
	plot: PlotRect
	xBand: BandScale
	yBand: BandScale
	cells: HeatmapCell[]
	ticks: { x: ChartAxisTick[]; y: ChartAxisTick[] }
}

/**
 * The x (column) and y (row) band-axis tick labels, thinned to fit their axes.
 * `fitRow` gives each row label as it draws, cut to the gutter.
 *
 * @internal
 */
function heatmapTicks(
	grid: HeatmapGrid,
	xBand: BandScale,
	yBand: BandScale,
	plot: PlotRect,
	fitRow: (label: string) => string,
): HeatmapDrawing['ticks'] {
	const widestCol = grid.columns.reduce((widest, label) => Math.max(widest, label.length), 0)

	// The columns thin as a cartesian band axis does, each slot as wide as the
	// widest column label.
	const x = buildBandTicks(
		grid.columns,
		xBand,
		plot.width,
		widestCol * TICK_CHAR_WIDTH + GUTTER_GAP,
		false,
	)

	// Keyed by the row index, not the band center `at`, which collapses onto one
	// coordinate at zero height; the index is the row's stable identity.
	const y = thinned(grid.rows.length, plot.height, BAND_LABEL_HEIGHT).map((index) => ({
		at: yBand.center(index),
		label: fitRow(grid.rows[index] ?? ''),
		key: index,
	}))

	return { x, y }
}

/** The ticks of a drawing with no axis. @internal */
const NO_TICKS: HeatmapDrawing['ticks'] = { x: [], y: [] }

/**
 * The drawing of a heatmap in a box. The measured chart calls it with the
 * measured box, and the prepaint calls it with each box of its step search, so
 * the two draw from one rule. A spark box draws no axis, so it has no ticks.
 *
 * @internal
 */
export function heatmapDrawing(
	grid: HeatmapGrid,
	rowText: HeatmapRowText,
	box: HeatmapBox,
): HeatmapDrawing {
	const plot = plotRect(box.width, box.height, !box.spark, grid.rows, rowText.width)

	const xBand = bandScale({
		count: grid.columns.length,
		range: [plot.x, plot.x + plot.width],
		padding: 0,
	})

	const yBand = bandScale({
		count: grid.rows.length,
		range: [plot.y, plot.y + plot.height],
		padding: 0,
	})

	return {
		plot,
		xBand,
		yBand,
		cells: heatmapCells(grid.values, xBand, yBand),
		ticks: box.spark ? NO_TICKS : heatmapTicks(grid, xBand, yBand, plot, rowText.fit),
	}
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
