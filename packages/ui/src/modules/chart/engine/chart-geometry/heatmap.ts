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
import {
	AXIS_TITLE_BAND,
	AXIS_TITLE_GAP,
	GUTTER_GAP,
	GUTTER_MAX,
	MARK_GAP,
	PLOT_TOP_PAD,
	X_AXIS_HEIGHT,
} from '../chart-constants'
import type {
	ChartLabelAxes,
	ChartLabelFit,
	ChartLabelPlan,
	labelSurvivor,
} from '../chart-label-fit'
import {
	fitTicks,
	gutterLabelRoom,
	labelFit,
	labelLayout,
	rowLabels,
	showsLabels,
} from '../chart-label-fit'
import type { ChartAxisTitlePlacement } from '../chart-layout'
import { axisTitles, categoryTicks } from '../chart-layout'
import type { PlotRect } from '../chart-orientation'
import type { BandScale } from '../chart-scale'
import { bandIndexAt, bandScale } from '../chart-scale'
import type { ChartTextCut } from '../chart-text-width'
import { AXIS_TITLE_HEIGHT, AXIS_TITLE_WIDTH } from '../chart-tier'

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
 * The grid that a heatmap draws: the column and row labels, the kind of the
 * labels of each axis, and the value of each cell, row-major.
 *
 * @internal
 */
export type HeatmapGrid = {
	columns: string[]
	rows: string[]
	/** The kind of the labels of each axis: the columns on `x`, the rows on `y`. */
	kinds: ChartLabelPlan['kinds']
	values: (number | null)[][]
}

/**
 * The cut of the labels of each axis of a heatmap to a room: the row labels
 * of the gutter, and the column labels under the plot.
 *
 * @internal
 */
export type HeatmapText = { rows: ChartTextCut; columns: ChartTextCut }

/**
 * The box that a heatmap draws in: its size in px, and whether the axes can
 * draw labels. The spark tier and `axes={false}` draw none.
 *
 * @internal
 */
export type HeatmapBox = {
	width: number
	height: number
	axes: boolean
	/**
	 * The box that the label fits read: the box at the floor of the width on the
	 * ladder of the chart widths. Absent, the fits read the box itself.
	 */
	fit?: { width: number; height: number }
	/** The axis that keeps its labels where both do not fit ({@link labelLayout}). */
	priority?: ChartLabelPlan['priority']
	/** The title of each axis, or none. */
	titles?: { x?: string; y?: string }
}

/**
 * The plane of a heatmap in one box: the plot, the band scales of the columns
 * and the rows, and the labels of each axis as they draw. The cells and the
 * axis labels take their places from it.
 *
 * @internal
 */
export type HeatmapPlane = {
	plot: PlotRect
	xBand: BandScale
	yBand: BandScale
	ticks: { x: ChartAxisTick[]; y: ChartAxisTick[] }
	/** The fit of the labels of each axis: `undefined` where the axis shows none. */
	fits: Record<'x' | 'y', ChartLabelFit | undefined>
	/** The placed axis titles; empty where no title shows. */
	titles: ChartAxisTitlePlacement[]
}

/**
 * The plane of a heatmap in a box. The labels of both axes draw where both
 * fit ({@link labelFit}). Else the {@link labelSurvivor} shows its labels
 * alone: the `priority` axis, else an ordered axis, else the rows. The axis
 * that shows no labels gives
 * its room to the plot. The measured chart calls it with the measured box,
 * and the prepaint calls it with each box of its step search, so the two draw
 * from one rule.
 *
 * @param text - The cut of the labels of each axis.
 * @internal
 */
export function heatmapPlane(grid: HeatmapGrid, text: HeatmapText, box: HeatmapBox): HeatmapPlane {
	if (!box.axes) return labeledPlane(grid, text, box, 'none')

	return labelLayout(
		{ kinds: grid.kinds, priority: box.priority },
		(labeled) => labeledPlane(grid, text, box, labeled),
		({ fits }) => ({ x: fits.x !== undefined, y: fits.y !== undefined }),
	)
}

/**
 * The titles that show in a box: the title of each axis that shows labels,
 * where the box has room for titles, as on the other charts. The rule reads
 * the box of the fit, so a title shows or drops only at a step of the ladder.
 *
 * @internal
 */
function shownTitles(
	titles: HeatmapBox['titles'],
	fit: { width: number; height: number },
	labeled: ChartLabelAxes,
): { x?: string; y?: string } {
	if (!titles || fit.width < AXIS_TITLE_WIDTH || fit.height < AXIS_TITLE_HEIGHT) return {}

	return {
		x: showsLabels(labeled, 'x') ? titles.x : undefined,
		y: showsLabels(labeled, 'y') ? titles.y : undefined,
	}
}

/**
 * The plane of a heatmap where `labeled` axes show labels. The rows resolve
 * first, as the row labels size the gutter that the columns share the width
 * with. `'none'` draws no labels, and the plot fills the box below its top pad.
 *
 * @internal
 */
function labeledPlane(
	grid: HeatmapGrid,
	text: HeatmapText,
	{ width, height, fit = { width, height }, titles }: Omit<HeatmapBox, 'axes' | 'priority'>,
	labeled: ChartLabelAxes,
): HeatmapPlane {
	// The labels fit the box of the fit, so they change only at a step of the
	// ladder. The cells take the whole box.
	const slack = { x: Math.max(0, width - fit.width), y: Math.max(0, height - fit.height) }

	const showX = showsLabels(labeled, 'x')

	const showY = showsLabels(labeled, 'y')

	const { x: columnTitle, y: yTitle } = shownTitles(titles, fit, labeled)

	// A grid with no columns has no labels for the title to name.
	const xTitle = grid.columns.length > 0 ? columnTitle : undefined

	const xBandHeight = showX ? X_AXIS_HEIGHT + (xTitle ? AXIS_TITLE_BAND : 0) : 0

	const plotHeight = Math.max(0, height - PLOT_TOP_PAD - xBandHeight)

	const yBand = bandScale({
		count: grid.rows.length,
		range: [PLOT_TOP_PAD, PLOT_TOP_PAD + plotHeight],
		padding: 0,
	})

	// Each row label stacks in its row, and takes a share of the box width.
	const yFit = showY
		? labelFit(
				{
					kind: grid.kinds.y,
					labels: grid.rows,
					length: Math.max(0, plotHeight - slack.y),
					across: gutterLabelRoom(fit.width),
				},
				text.rows,
			)
		: undefined

	const y = yFit ? cutTicks(fitTicks(categoryTicks(grid.rows, yBand), yFit), yFit, text.rows) : []

	// The gutter holds the width of the fit: the widest label, or the room of a
	// cut label. The room is a share of the box, so the gutter stays affine in
	// the width between two decisions, as the prepaint fits it.
	const rowTitle = y.length > 0 ? yTitle : undefined

	const gutter =
		yFit && y.length > 0
			? Math.min(GUTTER_MAX, yFit.width + GUTTER_GAP) +
				(rowTitle ? AXIS_TITLE_BAND + AXIS_TITLE_GAP : 0)
			: 0

	const plot: PlotRect = {
		x: gutter,
		y: PLOT_TOP_PAD,
		width: Math.max(0, width - gutter),
		height: plotHeight,
	}

	const xBand = bandScale({
		count: grid.columns.length,
		range: [plot.x, plot.x + plot.width],
		padding: 0,
	})

	// An ordered label at the edge of the box starts or ends at its tick, so the
	// labels thin until they clear each other in their row.
	// The step of the labels clears at the plot of the box of the fit, and the
	// labels then place at the plot.
	const fitWidth = Math.max(0, plot.width - slack.x)

	const fitRow = showX
		? rowLabels(
				categoryTicks(
					grid.columns,
					bandScale({
						count: grid.columns.length,
						range: [plot.x, plot.x + fitWidth],
						padding: 0,
					}),
				),
				labelFit({ kind: grid.kinds.x, labels: grid.columns, length: fitWidth }, text.columns),
				grid.kinds.x,
				text.columns,
				fit.width,
			)
		: undefined

	const row = fitRow
		? rowLabels(categoryTicks(grid.columns, xBand), fitRow.fit, grid.kinds.x, text.columns, width)
		: undefined

	const xFit = row?.fit

	const x = row ? cutTicks(row.ticks, row.fit, text.columns) : []

	return {
		plot,
		xBand,
		yBand,
		ticks: { x, y },
		fits: { x: xFit, y: yFit },
		titles: axisTitles(
			[
				['left', rowTitle],
				['bottom', xTitle],
			],
			plot,
			width,
		),
	}
}

/**
 * Each tick with its label cut to the width of `fit`.
 *
 * @internal
 */
function cutTicks(ticks: ChartAxisTick[], fit: ChartLabelFit, cut: ChartTextCut): ChartAxisTick[] {
	return ticks.map((tick) => ({ ...tick, label: cut(tick.label, fit.width).text }))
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
 * The row-major index of the cell at a pair of keys, or `null` when a key
 * names no column or no row of the grid. A key is the `String` of the raw
 * value of a column or a row, not its drawn label, which an axis `format`
 * can change. @internal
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
