// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import {
	drivesHeight,
	drivesWidth,
	freeResize,
	resizeFloor,
	resizeLimits,
	resizeRange,
	stepSpan,
} from '../../modules/dashboard/engine/dashboard-resize'
import { NO_LIMITS, cell, interlock } from '../helpers/dashboard-cells'

const find = (cells: readonly DashboardCell[] | null, id: string) =>
	cells?.find((item) => item.id === id)

describe('freeResize', () => {
	const board = [cell('a', 0, 0, 8, 10), cell('b', 12, 0, 8, 10), cell('c', 0, 20, 24, 10)]

	it('grows until it meets a neighbor', () => {
		const next = freeResize(board, 'a', 20, 10, { columns: 24, minW: 1 })

		expect(find(next, 'a')).toMatchObject({ w: 12, h: 10 })
	})

	it('grows the height of a free-form tile until it meets a neighbor', () => {
		const next = freeResize(board, 'a', 8, 40, { columns: 24, minW: 1 })

		expect(find(next, 'a')).toMatchObject({ w: 8, h: 20 })
	})

	it('derives the height of a ratio tile, and backs off when the height collides', () => {
		const tiles = [cell('a', 0, 0, 8, 18), cell('c', 0, 24, 24, 10)]

		// 12 columns at 16:9 is 27 rows, which meets c at row 24. 10 columns is 23 rows.
		const next = freeResize(tiles, 'a', 12, 0, { columns: 24, minW: 1, ratio: 16 / 9 })

		expect(find(next, 'a')).toMatchObject({ w: 10, h: 23 })
	})

	it('returns null for no change and for a static tile', () => {
		expect(freeResize(board, 'a', 8, 10, { columns: 24, minW: 1 })).toBeNull()

		const locked = [cell('a', 0, 0, 8, 10, true)]

		expect(freeResize(locked, 'a', 12, 10, { columns: 24, minW: 1 })).toBeNull()
	})
})

describe('edges', () => {
	it('maps each edge to the axes that it drives', () => {
		expect([drivesWidth('e'), drivesWidth('s'), drivesWidth('se')]).toEqual([true, false, true])

		expect(drivesHeight('se', undefined)).toBe(true)

		expect(drivesHeight('se', 16 / 9)).toBe(false)

		expect(drivesHeight('e', undefined)).toBe(false)
	})
})

describe('freeResize with grid-unit limits', () => {
	const board = [cell('a', 0, 0, 8, 10), cell('b', 20, 0, 4, 10)]

	it('stops a width at maxW, before the neighbor', () => {
		const next = freeResize(board, 'a', 20, 10, { columns: 24, minW: 1, maxW: 10 })

		expect(find(next, 'a')).toMatchObject({ w: 10 })
	})

	it('holds a width at minW, the larger of the two floors', () => {
		expect(freeResize(board, 'a', 2, 10, { columns: 24, minW: 6 })).toMatchObject([
			{ id: 'a', w: 6 },
			{ id: 'b' },
		])
	})

	it('clamps the height of a free-form tile into minH and maxH', () => {
		const limits = { columns: 24, minW: 1, minH: 6, maxH: 14 }

		expect(find(freeResize(board, 'a', 8, 40, limits), 'a')).toMatchObject({ h: 14 })

		expect(find(freeResize(board, 'a', 8, 2, limits), 'a')).toMatchObject({ h: 6 })
	})

	it('ignores the height limits of a tile with a fixed ratio', () => {
		const next = freeResize([cell('a', 0, 0, 8, 18)], 'a', 12, 0, {
			columns: 24,
			minW: 1,
			minH: 30,
			maxH: 20,
			ratio: 16 / 9,
		})

		expect(find(next, 'a')).toMatchObject({ w: 12, h: 27 })
	})

	it('lets a minimum win over a smaller maximum', () => {
		const next = freeResize(board, 'a', 20, 10, { columns: 24, minW: 9, maxW: 4 })

		expect(find(next, 'a')).toMatchObject({ w: 9 })
	})

	it('snaps a saved span over the maximum back to it on the first step', () => {
		const next = freeResize([cell('a', 0, 0, 16, 10)], 'a', 17, 10, {
			columns: 24,
			minW: 1,
			maxW: 12,
		})

		expect(find(next, 'a')).toMatchObject({ w: 12 })
	})

	it('keeps the right edge over a larger minimum', () => {
		const next = freeResize([cell('a', 20, 0, 2, 10)], 'a', 3, 10, {
			columns: 24,
			minW: 8,
		})

		expect(find(next, 'a')).toMatchObject({ x: 20, w: 4 })
	})
})

describe('resizeLimits', () => {
	// A 50 px pitch and a 12 px gap: 320 px needs 7 columns.
	const measure = { columns: 24, gap: 12, pitch: 50 }

	it('floors the width at the larger of the minWidth span and minSize.w', () => {
		expect(resizeFloor({ minWidth: 320 }, measure)).toBe(7)

		expect(resizeFloor({ minWidth: 320, minSize: { w: 2 } }, measure)).toBe(7)

		expect(resizeFloor({ minWidth: 320, minSize: { w: 9 } }, measure)).toBe(9)

		expect(resizeFloor({ minSize: { w: 3 } }, measure)).toBe(3)

		expect(resizeFloor(undefined, measure)).toBe(1)
	})

	it('reads the other limits from the demands of the tile', () => {
		const demand = { minSize: { h: 8 }, maxSize: { w: 10, h: 30 }, ratio: 2 }

		expect(resizeLimits(demand, 24, 6)).toEqual({
			columns: 24,
			minW: 6,
			maxW: 10,
			minH: 8,
			maxH: 30,
			ratio: 2,
		})
	})
})

describe('resizeRange', () => {
	it('reaches from the floor to the maximum, inside the right edge', () => {
		expect(resizeRange({ columns: 24, minW: 6, maxW: 10, minH: 4, maxH: 30 }, 0)).toEqual({
			minW: 6,
			maxW: 10,
			minH: 4,
			maxH: 30,
		})

		expect(resizeRange({ columns: 24, minW: 6 }, 20)).toMatchObject({ minW: 4, maxW: 4 })

		expect(resizeRange({ columns: 24, minW: 1 }, 4)).toEqual({ minW: 1, maxW: 20, minH: 1 })
	})

	it('lets a minimum win over a smaller maximum on each axis', () => {
		expect(resizeRange({ columns: 24, minW: 9, maxW: 4, minH: 12, maxH: 6 }, 0)).toEqual({
			minW: 9,
			maxW: 9,
			minH: 12,
			maxH: 12,
		})
	})

	it('gives a tile with a fixed ratio no height limits', () => {
		expect(resizeRange({ columns: 24, minW: 1, minH: 8, maxH: 20, ratio: 2 }, 0)).toEqual({
			minW: 1,
			maxW: 24,
			minH: 1,
		})
	})
})

describe('stepSpan', () => {
	const board = [cell('a', 0, 0, 8, 10), cell('b', 9, 0, 8, 10)]

	it('adds or takes one column or one row', () => {
		const limits = { columns: 24, minW: 1 }

		expect(find(stepSpan(interlock(board), 'a', 1, 0, limits, NO_LIMITS), 'a')).toMatchObject({
			w: 9,
			h: 10,
		})

		expect(find(stepSpan(interlock(board), 'a', -1, 0, limits, NO_LIMITS), 'a')).toMatchObject({
			w: 7,
			h: 10,
		})

		expect(find(stepSpan(interlock(board), 'a', 0, 1, limits, NO_LIMITS), 'a')).toMatchObject({
			w: 8,
			h: 11,
		})

		expect(find(stepSpan(interlock(board), 'a', 0, -1, limits, NO_LIMITS), 'a')).toMatchObject({
			w: 8,
			h: 9,
		})
	})

	it('gives no step at a neighbor or at a limit', () => {
		const grown = [cell('a', 0, 0, 9, 10), cell('b', 9, 0, 8, 10)]

		expect(stepSpan(interlock(grown), 'a', 1, 0, { columns: 24, minW: 1 }, NO_LIMITS)).toBeNull()

		expect(stepSpan(interlock(board), 'a', -1, 0, { columns: 24, minW: 8 }, NO_LIMITS)).toBeNull()

		expect(
			stepSpan(interlock(board), 'a', 0, 1, { columns: 24, minW: 1, maxH: 10 }, NO_LIMITS),
		).toBeNull()
	})

	it('gives no step that changes the span the other way', () => {
		// The saved width is over the maximum, so a resize clamps it down.
		expect(
			stepSpan(interlock(board), 'a', 1, 0, { columns: 24, minW: 1, maxW: 6 }, NO_LIMITS),
		).toBeNull()
	})

	it('gives a tile with a fixed ratio a width step, and no height step', () => {
		const limits = { columns: 24, minW: 1, ratio: 16 / 9 }

		expect(find(stepSpan(interlock(board), 'a', -1, 0, limits, NO_LIMITS), 'a')).toMatchObject({
			w: 7,
		})

		expect(stepSpan(interlock(board), 'a', 0, -1, limits, NO_LIMITS)).toBeNull()
	})
})
