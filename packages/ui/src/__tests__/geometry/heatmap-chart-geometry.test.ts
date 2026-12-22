// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	LABEL_CHAR_WIDTH,
	MARK_GAP,
	PLOT_TOP_PAD,
	TICK_CHAR_WIDTH,
} from '../../modules/chart/engine/chart-constants'
import type { HeatmapCell, HeatmapGrid } from '../../modules/chart/engine/chart-geometry/heatmap'
import {
	CELL_RING_WIDTH,
	cellAt,
	cellIndex,
	cellRing,
	heatmapCells,
	heatmapPlane,
} from '../../modules/chart/engine/chart-geometry/heatmap'
import { bandScale } from '../../modules/chart/engine/chart-scale'
import { TICK_TEXT_STYLE, tableTextWidth } from '../../modules/chart/engine/chart-text-width'

/**
 * A band scale divides the plot range, so a cell edge carries float noise below
 * this bound in frame units.
 */
const CELL_TOLERANCE = 5e-6

// A 2×3 grid over a 300×200 plot, zero band padding so slots tile the range.
const X = bandScale({ count: 3, range: [0, 300], padding: 0 })
const Y = bandScale({ count: 2, range: [0, 200], padding: 0 })

const MATRIX = [
	[1, 2, 3],
	[4, null, 6],
]

describe('heatmapCells', () => {
	it('emits one cell per matrix entry, row-major with stable keys', () => {
		const cells = heatmapCells(MATRIX, X, Y)

		expect(cells).toHaveLength(6)

		expect(cells.map((cell) => cell.key)).toEqual(['0:0', '0:1', '0:2', '1:0', '1:1', '1:2'])

		// Row/col track the matrix indices; the null entry still holds its slot.
		expect(cells[4]).toMatchObject({ row: 1, col: 1, value: null })
	})

	it('insets each cell for the surface gap and clamps the corner radius', () => {
		const [first] = heatmapCells(MATRIX, X, Y)

		// Slot 100×100, inset by half the 4px gap on every side → 96×96 at (2, 2).
		expect(first).toMatchObject({ x: 2, y: 2, width: 96, height: 96 })

		expect(first?.radius).toBe(2)
	})

	it('drops the inset on a cell too small to hold it', () => {
		const tight = bandScale({ count: 100, range: [0, 300], padding: 0 })

		const [cell] = heatmapCells([[1]], tight, Y)

		// A 3px-wide slot keeps its full width rather than inverting to negative.
		expect(cell?.width).toBeNear(3, CELL_TOLERANCE)

		expect(cell?.x).toBeNear(0, CELL_TOLERANCE)
	})
})

describe('cellAt', () => {
	it('resolves a pointer to its row and column', () => {
		expect(cellAt(150, 50, X, Y, 3, 2)).toEqual({ row: 0, col: 1 })

		expect(cellAt(250, 150, X, Y, 3, 2)).toEqual({ row: 1, col: 2 })
	})

	it('reads null outside the grid', () => {
		expect(cellAt(-1, 50, X, Y, 3, 2)).toBeNull()

		expect(cellAt(150, 250, X, Y, 3, 2)).toBeNull()

		expect(cellAt(150, 50, X, Y, 0, 2)).toBeNull()
	})
})

describe('cellRing', () => {
	const cell: HeatmapCell = {
		x: 10,
		y: 20,
		width: 40,
		height: 30,
		radius: 2,
		row: 0,
		col: 0,
		value: 1,
		key: '0:0',
	}

	it('moves the ring out of the cell and the halo onto it, each by half the stroke', () => {
		const half = CELL_RING_WIDTH / 2

		expect(cellRing(cell, 'outer')).toEqual({
			x: 10 - half,
			y: 20 - half,
			width: 40 + CELL_RING_WIDTH,
			height: 30 + CELL_RING_WIDTH,
			radius: 2 + half,
		})

		expect(cellRing(cell, 'inner')).toEqual({
			x: 10 + half,
			y: 20 + half,
			width: 40 - CELL_RING_WIDTH,
			height: 30 - CELL_RING_WIDTH,
			radius: 2 - half,
		})
	})

	it('keeps the ring inside the half of the gap that the cell owns', () => {
		expect(CELL_RING_WIDTH).toBe(MARK_GAP / 2)
	})

	it('takes a halo of zero size on a cell too small for it', () => {
		const halo = cellRing({ ...cell, width: 1, height: 1, radius: 0.5 }, 'inner')

		expect([halo.width, halo.height, halo.radius]).toEqual([0, 0, 0])
	})
})

describe('cellIndex', () => {
	const columns = ['9', '10', '11']

	const rows = ['Mon', 'Tue']

	it('finds the row-major index of a pair of keys', () => {
		expect(cellIndex(columns, rows, { x: '9', y: 'Mon' })).toBe(0)

		expect(cellIndex(columns, rows, { x: '11', y: 'Tue' })).toBe(5)
	})

	it('finds nothing for a label off the grid, or for no pair', () => {
		expect(cellIndex(columns, rows, { x: '12', y: 'Mon' })).toBeNull()

		expect(cellIndex(columns, rows, { x: '9', y: 'Sun' })).toBeNull()

		expect(cellIndex(columns, rows, null)).toBeNull()

		expect(cellIndex(columns, rows, undefined)).toBeNull()
	})
})

describe('heatmapPlane labels', () => {
	const WEEK: HeatmapGrid = {
		columns: Array.from({ length: 24 }, (_, hour) => String(hour)),
		rows: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
		kinds: { x: 'ordered', y: 'names' },
		values: [],
	}

	const text = {
		rows: tableTextWidth(TICK_TEXT_STYLE, LABEL_CHAR_WIDTH).cut,
		columns: tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH).cut,
	}

	const labels = (plane: ReturnType<typeof heatmapPlane>) => ({
		x: plane.ticks.x.map((tick) => tick.label),
		y: plane.ticks.y.map((tick) => tick.label),
	})

	it('labels the hours and each weekday where both fit', () => {
		const { x, y } = labels(heatmapPlane(WEEK, text, { width: 1024, height: 299, axes: true }))

		expect(y).toEqual(WEEK.rows)

		expect(x).toEqual(WEEK.columns)
	})

	it('never thins the weekdays: where each cannot take a row, the hours keep their labels', () => {
		const plane = heatmapPlane(WEEK, text, { width: 390, height: 114, axes: true })

		const { x, y } = labels(plane)

		expect(y).toEqual([])

		// The rows give their gutter to the cells.
		expect(plane.plot.x).toBe(0)

		// The hours thin to every nth, and each clears its neighbor.
		expect(x.length).toBeGreaterThanOrEqual(2)

		expect(x.length).toBeLessThan(WEEK.columns.length)
	})

	it('gives the room of both axes to the cells where no layout fits', () => {
		const names: HeatmapGrid = {
			columns: Array.from({ length: 40 }, (_, index) => `Product ${index}`),
			rows: Array.from({ length: 30 }, (_, index) => `Region ${index}`),
			kinds: { x: 'names', y: 'names' },
			values: [],
		}

		const plane = heatmapPlane(names, text, { width: 600, height: 400, axes: true })

		expect(labels(plane)).toEqual({ x: [], y: [] })

		expect(plane.plot).toEqual({ x: 0, y: PLOT_TOP_PAD, width: 600, height: 400 - PLOT_TOP_PAD })
	})

	it('titles no axis of a grid with no cells', () => {
		const plane = heatmapPlane({ ...WEEK, columns: [], rows: [] }, text, {
			width: 1024,
			height: 299,
			axes: true,
			titles: { x: 'Hour', y: 'Weekday' },
		})

		expect(plane.titles).toEqual([])
	})

	it('draws no labels where the box draws no axes', () => {
		const plane = heatmapPlane(WEEK, text, { width: 1024, height: 299, axes: false })

		expect(labels(plane)).toEqual({ x: [], y: [] })

		expect(plane.plot.x).toBe(0)
	})
})
