// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { CellGrid } from '../../modules/chart/engine/chart-geometry/cell'
import {
	MIN_CELL_PITCH,
	cellBarMarks,
	cellCount,
	cellGrid,
	cellTrackMarks,
	markEndSnaps,
	stackedCellBarMarks,
} from '../../modules/chart/engine/chart-geometry/cell'
import type { ValueScale } from '../../modules/chart/engine/chart-scale'
import { bandScale } from '../../modules/chart/engine/chart-scale'

/** A vertical linear scale over `domain`, mapped onto `range` (bottom, top). */
function scale(
	domain: [number, number],
	ticks: number[],
	range: [number, number] = [300, 0],
): ValueScale {
	const [d0, d1] = domain

	const [r0, r1] = range

	return { domain, ticks, map: (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0) }
}

/** The number of subpaths (cells) in a path. */
const cellsIn = (d: string | undefined) => (d ? (d.match(/M /g) ?? []).length : 0)

describe('cellGrid', () => {
	it('divides the tick step so the cells come nearest to square', () => {
		// $0 to $300K over 300 px with a $100K tick step: 1 px for each $1K.
		const grid = cellGrid(scale([0, 300_000], [0, 100_000, 200_000, 300_000]), 16)

		// A 16 px bar wants a 20 px pitch: a $20K cell, five to a tick step.
		expect(grid?.step).toBe(20_000)

		expect(grid?.pitch).toBe(20)

		expect(grid?.side).toBe(16)

		expect(grid?.first).toBe(0)

		expect(grid?.last).toBe(15)

		expect(grid?.direction).toBe(-1)

		expect(grid?.zero).toBe(300)
	})

	it('caps the side at the pitch less the gap', () => {
		// A tick step of 50 over 50 px: a 24 px bar wants a 28 px pitch, and the
		// quarter step (25 px) comes nearest. The side is the pitch less the gap.
		const grid = cellGrid(scale([0, 100], [0, 50, 100], [100, 0]), 24)

		expect(grid?.step).toBe(25)

		expect(grid?.side).toBe(21)
	})

	it('keeps whole cells over a finer grid of small cells', () => {
		// $0 to $300K over 108 px with a $100K tick step: 36 px a tick step. For a
		// 9 px bar, a half step (18 px pitch, 14 px side) misses the thickness
		// by a ratio of 1.56, and a quarter step (9 px pitch, 5 px side) by 1.8.
		const grid = cellGrid(scale([0, 300_000], [0, 100_000, 200_000, 300_000], [108, 0]), 9)

		expect(grid?.step).toBe(50_000)

		expect(grid?.side).toBe(9)
	})

	it('takes a whole multiple of a step whose cells would sit too close', () => {
		// A pinned step of 1 over 300 px for 0 to 1,000: 0.3 px a cell.
		const grid = cellGrid(scale([0, 1000], [0, 500, 1000]), 24, 1)

		expect(grid?.step).toBe(27)

		expect(grid?.pitch).toBeGreaterThanOrEqual(MIN_CELL_PITCH)
	})

	it('keeps a pinned step that fits', () => {
		expect(cellGrid(scale([0, 300], [0, 100, 200, 300]), 24, 30)?.step).toBe(30)
	})

	it('counts the whole cells on each side of zero', () => {
		const grid = cellGrid(scale([-100, 300], [-100, 0, 100, 200, 300], [400, 0]), 16, 20)

		expect(grid?.first).toBe(-5)

		expect(grid?.last).toBe(15)
	})

	it('has no grid for a domain with no span', () => {
		expect(cellGrid(scale([5, 5], [5]), 24)).toBeNull()
	})
})

describe('cellCount', () => {
	const grid = { step: 20 } as CellGrid

	it('rounds the value to whole steps', () => {
		expect(cellCount(49, grid)).toBe(2)

		expect(cellCount(51, grid)).toBe(3)

		expect(cellCount(-41, grid)).toBe(2)
	})

	it('lights one cell for a small value and none for zero', () => {
		expect(cellCount(1, grid)).toBe(1)

		expect(cellCount(0, grid)).toBe(0)
	})
})

describe('cellBarMarks', () => {
	const band = bandScale({ count: 3, range: [0, 300] })

	const grid = cellGrid(scale([0, 300], [0, 100, 200, 300]), 24, 20)

	it('lights the value in cells from zero, with a hit rect over the lit column', () => {
		const marks = cellBarMarks([[60, 0, null]], [grid], band)

		const [bar, zero, gap] = marks[0] ?? []

		expect(cellsIn(bar?.d)).toBe(3)

		expect(bar?.cells).toBe(3)

		expect(bar?.positive).toBe(true)

		// The lit column spans three steps up from the baseline.
		expect(bar?.bottom).toBe(300)

		expect(bar?.top).toBe(240)

		expect(zero).toBeNull()

		expect(gap).toBeNull()
	})

	it('draws each rounded square with the heatmap cell radius', () => {
		const marks = cellBarMarks([[20]], [grid], bandScale({ count: 1, range: [0, 100] }))

		// One step: one square of side 16 (the 20 px pitch less the gap), centered in its slot.
		expect(marks[0]?.[0]?.d).toBe(
			'M 44 282 H 56 A 2 2 0 0 1 58 284 V 296 A 2 2 0 0 1 56 298 H 44 A 2 2 0 0 1 42 296 V 284 A 2 2 0 0 1 44 282 Z',
		)
	})

	it('grows a negative value down from zero', () => {
		const signed = cellGrid(scale([-100, 300], [-100, 0, 100, 200, 300], [400, 0]), 24, 20)

		const marks = cellBarMarks([[-40]], [signed], bandScale({ count: 1, range: [0, 100] }))

		const bar = marks[0]?.[0]

		expect(bar?.positive).toBe(false)

		expect(bar?.top).toBe(300)

		expect(bar?.bottom).toBe(340)
	})

	it('transposes when horizontal', () => {
		const across = cellGrid(scale([0, 300], [0, 100, 200, 300], [0, 300]), 24, 20)

		const marks = cellBarMarks(
			[[40]],
			[across],
			bandScale({ count: 1, range: [0, 100] }),
			'horizontal',
		)

		const bar = marks[0]?.[0]

		expect(bar?.positive).toBe(true)

		expect(bar?.x).toBe(0)

		expect(bar?.x1).toBe(40)

		// The cells run along x, and each centers across the slot.
		expect(bar?.d).toBe(
			'M 4 42 H 16 A 2 2 0 0 1 18 44 V 56 A 2 2 0 0 1 16 58 H 4 A 2 2 0 0 1 2 56 V 44 A 2 2 0 0 1 4 42 Z M 24 42 H 36 A 2 2 0 0 1 38 44 V 56 A 2 2 0 0 1 36 58 H 24 A 2 2 0 0 1 22 56 V 44 A 2 2 0 0 1 24 42 Z',
		)
	})

	it('draws only the slots in the domain, as a plain bar clamps to the plot', () => {
		const one = bandScale({ count: 1, range: [0, 100] })

		// The domain stops at 100: a bar of 1,000 fills its 5 slots and no more.
		const capped = cellGrid(scale([0, 100], [0, 50, 100], [100, 0]), 24, 20)

		const [tall] = cellBarMarks([[1000]], [capped], one)[0] ?? []

		expect(tall?.cells).toBe(5)

		expect(tall?.top).toBe(0)

		expect(cellsIn(tall?.d)).toBe(5)

		// A pinned floor of 50 keeps zero out of the domain. The slots stay on whole
		// steps from zero, and a bar of 100 lights the slots from 50 to 100, inside the plot.
		const pinned = cellGrid(scale([50, 200], [50, 100, 150, 200]), 24, 25)

		expect(pinned?.first).toBe(2)

		const [bar] = cellBarMarks([[100]], [pinned], one)[0] ?? []

		expect(bar?.cells).toBe(2)

		expect(bar?.bottom).toBe(300)

		expect(bar?.top).toBe(200)

		expect(cellsIn(bar?.d)).toBe(2)

		expect(cellTrackMarks([pinned], 1, one)[0]?.cells).toBe(6)

		// A bar under the floor draws nothing.
		expect(cellBarMarks([[30]], [pinned], one)[0]?.[0]).toBeNull()
	})

	it('draws no marks for a series with no grid', () => {
		expect(cellBarMarks([[10, 20]], [null], band)).toEqual([[null, null]])
	})
})

describe('stackedCellBarMarks', () => {
	const band = bandScale({ count: 1, range: [0, 100] })

	const grid = cellGrid(scale([0, 300], [0, 100, 200, 300]), 24, 20)

	it('rounds the running totals, so the column holds its total', () => {
		// 25 + 25 + 25 = 75: totals 25, 50, 75 round to 1, 3 (2.5 rounds up), 4.
		const marks = stackedCellBarMarks([[25], [25], [25]], grid, band)

		expect(marks.map((row) => row[0]?.cells ?? 0)).toEqual([1, 2, 1])

		// The segments meet: each starts where the one below it ends.
		expect(marks[1]?.[0]?.bottom).toBe(marks[0]?.[0]?.top)
	})

	it('lights no cell for a segment that the rounding absorbs', () => {
		const marks = stackedCellBarMarks([[30], [4]], grid, band)

		// 30 → 2 cells (1.5 rounds up); 34 → 2 cells.
		expect(marks[0]?.[0]?.cells).toBe(2)

		expect(marks[1]?.[0]).toBeNull()
	})
})

describe('cellTrackMarks', () => {
	const band = bandScale({ count: 3, range: [0, 300] })

	const grid = cellGrid(scale([0, 300], [0, 100, 200, 300]), 24, 20)

	/** The cells of each track, as its count and as the squares of its path. */
	const trackCells = (tracks: { d: string; cells?: number }[]) =>
		tracks.map((track) => [track.cells, cellsIn(track.d)])

	it('holds each cell of the domain in each bar slot', () => {
		// 15 cells to a slot, one slot for each of three categories.
		expect(trackCells(cellTrackMarks([grid], 3, band))).toEqual(Array(3).fill([15, 15]))

		// Two series take two slots in each category.
		expect(cellTrackMarks([grid, grid], 3, band)).toHaveLength(6)
	})

	it('puts each cell where a bar lights it, so a lit cell covers its track cell', () => {
		const lit = cellBarMarks([[20]], [grid], band)[0]?.[0]

		const [track] = cellTrackMarks([grid], 1, band)

		expect(track?.d.startsWith(lit?.d ?? '-')).toBe(true)

		// The track spans its whole column, from the floor that the bar grows from.
		expect([track?.x, track?.x1, track?.bottom]).toEqual([lit?.x, lit?.x1, lit?.bottom])
	})

	it('holds the cells on both sides of zero', () => {
		const signed = cellGrid(scale([-100, 300], [-100, 0, 100, 200, 300], [400, 0]), 24, 20)

		expect(trackCells(cellTrackMarks([signed], 1, band))).toEqual([[20, 20]])
	})

	it('skips a slot with no grid', () => {
		expect(cellTrackMarks([null], 3, band)).toEqual([])
	})
})

describe('markEndSnaps', () => {
	it('moves each stop with a mark to its data end and keeps the rest', () => {
		const grid = cellGrid(scale([0, 300], [0, 100, 200, 300]), 24, 20)

		const marks = cellBarMarks([[50], [0]], [grid, grid], bandScale({ count: 1, range: [0, 100] }))

		// The exact stops: 50 sits at 250, and the zero at the baseline.
		const snaps = markEndSnaps({ points: [[250, 300]], series: [[4, 7]] }, marks, [4, 7])

		// 50 lights three cells (2.5 rounds up), so its stop moves to their top.
		expect(snaps).toEqual({ points: [[240, 300]], series: [[4, 7]] })
	})
})
