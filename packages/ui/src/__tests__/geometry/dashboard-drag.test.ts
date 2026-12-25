// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	dragTravel,
	freePreview,
	nearestFit,
	stackPreview,
	stepPreview,
	travelOffset,
} from '../../modules/dashboard/engine/dashboard-drag'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import { ROW_SUBDIVISION, fits } from '../../modules/dashboard/engine/dashboard-layout'
import { NO_LIMITS, cell, interlock, origins } from '../helpers/dashboard-cells'

describe('stackPreview', () => {
	// The docs board: three cards on a shelf, then two charts of another height.
	const board = [
		cell('revenue', 0, 0, 8, 20),
		cell('units', 8, 0, 8, 20),
		cell('sold', 16, 0, 8, 20),
		cell('regions', 0, 20, 12, 27),
		cell('mix', 12, 20, 12, 27),
	]

	it('moves a tile before a tile of another height', () => {
		const preview = stackPreview(interlock(board), 'regions', 0, 24, NO_LIMITS)

		expect(origins(preview ?? undefined)).toMatchObject({
			regions: [0, 0],
			revenue: [12, 0],
			units: [0, 27],
			sold: [8, 27],
			mix: [0, 47],
		})
	})

	it('moves the first tile to the second place, and nothing past the run', () => {
		const preview = stackPreview(interlock(board), 'revenue', 1, 24, NO_LIMITS)

		expect(origins(preview ?? undefined)).toMatchObject({
			units: [0, 0],
			revenue: [8, 0],
			sold: [16, 0],
			regions: [0, 20],
			mix: [12, 20],
		})
	})

	it('keeps each tile before the run in its cell, also past a gap', () => {
		const gapped = [cell('a', 4, 0, 8, 10), cell('b', 0, 30, 8, 10), cell('c', 8, 30, 8, 10)]

		expect(
			origins(stackPreview(interlock(gapped), 'c', 1, 24, NO_LIMITS) ?? undefined),
		).toMatchObject({
			a: [4, 0],
			c: [12, 0],
			b: [0, 10],
		})
	})

	it('keeps a static tile, and moves a tile down past it', () => {
		const held = [cell('s', 8, 0, 8, 10, true), cell('a', 0, 0, 8, 10), cell('b', 0, 10, 8, 10)]

		const preview = stackPreview(interlock(held), 'b', 0, 24, NO_LIMITS)

		expect(origins(preview ?? undefined)).toMatchObject({ s: [8, 0], b: [0, 0], a: [8, 10] })

		expect(preview?.every((item) => fits(preview, item, 24))).toBe(true)
	})

	it('changes nothing at the start place or for a static tile', () => {
		expect(stackPreview(interlock(board), 'units', 1, 24, NO_LIMITS)).toBeNull()

		expect(stackPreview([cell('s', 0, 0, 8, 10, true)], 's', 0, 24, NO_LIMITS)).toBeNull()

		// A place past the end clamps to the last place, which is the start place of a lone tile.
		expect(stackPreview([cell('a', 0, 0, 8, 10)], 'a', 3, 24, NO_LIMITS)).toBeNull()
	})
})

describe('freePreview', () => {
	const board = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10), cell('c', 0, 10, 16, 10)]

	it('moves a tile into free cells', () => {
		const preview = freePreview(board, 'a', 16, 0, 24)

		expect(preview?.kind).toBe('move')

		expect(origins(preview?.cells)).toEqual({ a: [16, 0], b: [8, 0], c: [0, 10] })
	})

	it('moves a tile below the lowest tile', () => {
		expect(freePreview(board, 'a', 0, 20, 24)?.kind).toBe('move')
	})

	it('shifts against an equal tile in the same row', () => {
		const preview = freePreview(board, 'a', 8, 0, 24)

		expect(preview).toMatchObject({ kind: 'shift', partner: 'b' })

		expect(origins(preview?.cells)).toMatchObject({ a: [8, 0], b: [0, 0] })
	})

	it('swaps with an equal tile in another row', () => {
		const rows = [cell('a', 0, 0, 8, 10), cell('b', 8, 10, 8, 10)]

		const preview = freePreview(rows, 'a', 8, 10, 24)

		expect(preview).toMatchObject({ kind: 'swap', partner: 'b' })

		expect(origins(preview?.cells)).toEqual({ a: [8, 10], b: [0, 0] })
	})

	it('engages a reorder at exactly half coverage', () => {
		// At x = 4 the target covers half of b and half of a's own origin.
		expect(freePreview(board, 'a', 4, 0, 24)?.kind).toBe('shift')

		expect(freePreview(board, 'a', 3, 0, 24)).toBeNull()
	})

	it('reorders with the equal-span peer at a half-coverage tie, in each array order', () => {
		// At x = 12 the target covers half of b and half of c. Only b has the span of a.
		const a = cell('a', 0, 0, 8, 8)

		const b = cell('b', 8, 0, 8, 8)

		const c = cell('c', 16, 0, 8, 12)

		expect(freePreview([a, c, b], 'a', 12, 0, 24)).toMatchObject({ kind: 'shift', partner: 'b' })

		expect(freePreview([a, b, c], 'a', 12, 0, 24)).toMatchObject({ kind: 'shift', partner: 'b' })
	})

	it('snaps past an unequal partner to the nearest free origin', () => {
		// The target covers c, which is wider, so no reorder. Row 20 under c is free,
		// and from row 12 it is nearer than the start cell.
		const preview = freePreview(board, 'a', 0, 12, 24)

		expect(preview?.kind).toBe('move')

		expect(origins(preview?.cells).a).toEqual([0, 20])
	})

	it('snaps past a static partner, and never moves it', () => {
		const locked = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10, true)]

		const preview = freePreview(locked, 'a', 8, 0, 24)

		expect(origins(preview?.cells)).toEqual({ a: [8, 10], b: [8, 0] })
	})

	it('snaps home, which changes nothing, when the start cell is nearest', () => {
		expect(freePreview(board, 'a', 0, 0, 24)).toBeNull()

		// One column over, the target overlaps b; the start cell is the nearest fit.
		expect(freePreview(board, 'a', 1, 0, 24)).toBeNull()
	})

	it('never moves a static tile', () => {
		expect(freePreview([cell('a', 0, 0, 8, 10, true)], 'a', 8, 0, 24)).toBeNull()
	})

	it('keeps the cells that the change does not touch by identity', () => {
		const preview = freePreview(board, 'a', 16, 0, 24)

		expect(preview?.cells[1]).toBe(board[1])

		expect(preview?.cells[2]).toBe(board[2])
	})
})

describe('dragTravel', () => {
	it('reaches one band under the lowest other tile', () => {
		const board = [cell('a', 0, 0, 8, 10), cell('c', 0, 10, 16, 10)]

		expect(dragTravel(board, 'a', 24)).toEqual({ maxX: 16, maxY: 20 })

		expect(dragTravel(board, 'c', 24)).toEqual({ maxX: 8, maxY: 10 })
	})
})

describe('travelOffset', () => {
	const origin = cell('a', 2, 4, 8, 10)

	const travel = { maxX: 16, maxY: 20 }

	it('keeps an offset inside the travel range as it is', () => {
		expect(travelOffset(origin, { x: 120, y: -30 }, travel, 50, 1)).toEqual({ x: 120, y: -30 })
	})

	it('stops the tile at column 0, at the last column, and at row 0', () => {
		expect(travelOffset(origin, { x: -400, y: -400 }, travel, 50, 1)).toEqual({ x: -100, y: -50 })

		expect(travelOffset(origin, { x: 900, y: 0 }, travel, 50, 1)).toEqual({ x: 700, y: 0 })
	})

	it('reads a travel to the right as a travel toward column 0 in a right-to-left board', () => {
		// Column 0 is two columns to the right, 100 px at a 50 px pitch.
		expect(travelOffset(origin, { x: 400, y: 0 }, travel, 50, -1)).toEqual({ x: 100, y: 0 })

		expect(travelOffset(origin, { x: -900, y: 0 }, travel, 50, -1)).toEqual({ x: -700, y: 0 })
	})
})

describe('nearestFit', () => {
	it('prefers the nearest free origin, counting a column as four rows', () => {
		// Free at (8, 10) and at (16, 0): the row move of 10 is nearer than 8 columns.
		const board = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10), cell('c', 0, 10, 8, 10)]

		expect(nearestFit(board, 'a', 8, 1, 24)).toEqual({ x: 8, y: 10 })
	})

	it('always finds a place, under the lowest tile at worst', () => {
		const board = [cell('a', 0, 0, 4, 4), cell('wall', 4, 0, 20, 40)]

		expect(nearestFit(board, 'a', 20, 0, 24)).toEqual({ x: 20, y: 40 })
	})

	it('snaps home at once when one entry lies far under the board', { timeout: 1_000 }, () => {
		// The search stops at the distance of the start cell, not at the lowest tile.
		const board = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10), cell('far', 0, 1e6, 8, 10)]

		// Column 1 overlaps b, and the start cell is the nearest free origin.
		expect(nearestFit(board, 'a', 1, 0, 24)).toBeNull()
	})

	it('gives a tie to the upper row, also from a farther row', () => {
		// Columns 9 and 11 of row 10, and column 10 of rows 6 and 14, are each 16 away.
		const board = [cell('a', 0, 20, 1, 1), cell('wall', 10, 7, 1, 7)]

		expect(nearestFit(board, 'a', 10, 10, 24)).toEqual({ x: 10, y: 6 })
	})

	it('gives the answer of a sort of each origin, for each target', () => {
		const boards = [
			[cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10), cell('c', 0, 10, 16, 10)],
			[cell('a', 0, 0, 4, 4), cell('wall', 4, 0, 20, 40)],
			[
				cell('a', 0, 0, 6, 8),
				cell('b', 6, 0, 6, 12),
				cell('c', 12, 0, 12, 6),
				cell('d', 0, 8, 6, 6),
				cell('e', 12, 6, 4, 10),
				cell('f', 16, 6, 8, 4, true),
				cell('g', 6, 16, 10, 5),
			],
		]

		for (const board of boards) {
			for (const tile of board) {
				const { maxX, maxY } = dragTravel(board, tile.id, 24)

				for (let y = 0; y <= maxY; y++) {
					for (let x = 0; x <= maxX; x++) {
						expect(nearestFit(board, tile.id, x, y, 24)).toEqual(sortedFit(board, tile.id, x, y))
					}
				}
			}
		}
	})
})

/**
 * The reference search: it sorts each origin in the travel range by distance, and
 * takes the first that fits. The sort is stable, so a tie goes to the upper row,
 * then to the left column. The start cell wins a tie at its distance.
 */
function sortedFit(
	board: readonly DashboardCell[],
	id: string,
	x: number,
	y: number,
): { x: number; y: number } | null {
	const origin = board.find((item) => item.id === id)

	if (origin === undefined) return null

	const { maxX, maxY } = dragTravel(board, id, 24)

	const candidates: { x: number; y: number; distance: number }[] = []

	for (let cy = 0; cy <= maxY; cy++) {
		for (let cx = 0; cx <= maxX; cx++) {
			const home = cx === origin.x && cy === origin.y ? -0.5 : 0

			candidates.push({
				x: cx,
				y: cy,
				distance: ((cx - x) * ROW_SUBDIVISION) ** 2 + (cy - y) ** 2 + home,
			})
		}
	}

	candidates.sort((a, b) => a.distance - b.distance)

	const hit = candidates.find((item) => fits(board, { ...origin, x: item.x, y: item.y }, 24))

	if (hit === undefined || (hit.x === origin.x && hit.y === origin.y)) return null

	return { x: hit.x, y: hit.y }
}

describe('stepPreview', () => {
	const right = { axis: 'x', sign: 1 } as const

	const left = { axis: 'x', sign: -1 } as const

	const down = { axis: 'y', sign: 1 } as const

	const up = { axis: 'y', sign: -1 } as const

	it('moves a tile one column into a free cell, as an arrow key does', () => {
		const board = [cell('a', 0, 0, 8, 10), cell('b', 16, 0, 8, 10)]

		expect(origins(stepPreview(interlock(board), 'a', right, 24, NO_LIMITS)?.cells)).toMatchObject({
			a: [1, 0],
			b: [16, 0],
		})
	})

	it('shifts a tile past an equal neighbor on its row', () => {
		const board = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10)]

		const preview = stepPreview(interlock(board), 'a', right, 24, NO_LIMITS)

		expect(preview).toMatchObject({ kind: 'shift', partner: 'b' })

		expect(origins(preview?.cells)).toMatchObject({ b: [0, 0], a: [8, 0] })
	})

	it('swaps a tile with an equal tile under it', () => {
		const board = [cell('a', 0, 0, 8, 10), cell('b', 0, 10, 8, 10)]

		const preview = stepPreview(interlock(board), 'a', down, 24, NO_LIMITS)

		expect(preview).toMatchObject({ kind: 'swap', partner: 'b' })

		expect(origins(preview?.cells)).toMatchObject({ a: [0, 10], b: [0, 0] })
	})

	it('skips a swap with an equal tile on another row or column', () => {
		// At column 7 the target covers half of "b", and a drag there swaps the two.
		const offsetRow = [cell('a', 0, 0, 8, 10), cell('b', 8, 4, 8, 10)]

		expect(
			origins(stepPreview(interlock(offsetRow), 'a', right, 24, NO_LIMITS)?.cells),
		).toMatchObject({
			a: [16, 0],
			b: [8, 4],
		})

		const offsetColumn = [cell('a', 0, 0, 8, 10), cell('b', 4, 10, 8, 10)]

		const down = stepPreview(interlock(offsetColumn), 'a', { axis: 'y', sign: 1 }, 24, NO_LIMITS)

		expect(down?.cells.find((item) => item.id === 'a')?.x).toBe(0)
	})

	it('jumps past an unequal neighbor to the next free cell on the row', () => {
		const board = [cell('a', 0, 0, 6, 10), cell('b', 6, 0, 10, 10)]

		expect(origins(stepPreview(interlock(board), 'a', right, 24, NO_LIMITS)?.cells)).toMatchObject({
			a: [16, 0],
			b: [6, 0],
		})
	})

	it('keeps the row of the tile, so a blocked row gives no step', () => {
		// A drag far to the right snaps under "b", on another row. The step does not take that.
		const board = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 16, 10)]

		expect(stepPreview(interlock(board), 'a', right, 24, NO_LIMITS)).toBeNull()
	})

	it('gives no step past an edge', () => {
		const board = [cell('a', 0, 0, 8, 10), cell('b', 16, 0, 8, 10)]

		expect(stepPreview(interlock(board), 'a', left, 24, NO_LIMITS)).toBeNull()

		expect(stepPreview(interlock(board), 'a', up, 24, NO_LIMITS)).toBeNull()
	})

	it('moves a tile down into the row band under the lowest tile', () => {
		const board = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 20)]

		expect(origins(stepPreview(interlock(board), 'a', down, 24, NO_LIMITS)?.cells)).toMatchObject({
			a: [0, 1],
			b: [8, 0],
		})
	})

	it('moves no static tile', () => {
		const board = [cell('a', 0, 0, 8, 10, true)]

		expect(stepPreview(interlock(board), 'a', right, 24, NO_LIMITS)).toBeNull()
	})
})
