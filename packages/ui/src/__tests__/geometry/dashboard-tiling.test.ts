// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
	dragPreview,
	stackPreview,
	stepPreview,
} from '../../modules/dashboard/engine/dashboard-drag'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import { bottom } from '../../modules/dashboard/engine/dashboard-layout'
import { resizePreview } from '../../modules/dashboard/engine/dashboard-resize'
import { shareSpan } from '../../modules/dashboard/engine/dashboard-tiling'
import { cell } from '../helpers/dashboard-cells'
import { overlaps } from '../helpers/dashboard-overlaps'

const board = [
	cell('a', 0, 0, 8, 20),
	cell('b', 8, 0, 8, 20),
	cell('c', 16, 0, 8, 20),
	cell('d', 0, 20, 16, 24),
	cell('e', 16, 20, 8, 24),
	cell('f', 0, 44, 12, 27),
	cell('g', 12, 44, 12, 27),
]

const limits = (cells: readonly DashboardCell[]) =>
	new Map(cells.map((item) => [item.id, { minW: 5, minH: 14 }]))

const drag = (cells: readonly DashboardCell[], id: string, x: number, y: number) =>
	dragPreview(cells, id, x, y, 24, limits(cells))?.cells ?? null

const resize = (cells: readonly DashboardCell[], id: string, w: number, h: number) =>
	resizePreview(cells, id, w, h, { columns: 24, minW: 5, tiles: limits(cells) })

const boxes = (cells: readonly DashboardCell[] | null) =>
	Object.fromEntries((cells ?? []).map((item) => [item.id, [item.x, item.y, item.w, item.h]]))

/** The grid units inside the bottom edge of the board that no tile covers. */
const open = (cells: readonly DashboardCell[]) =>
	bottom(cells) * 24 - cells.reduce((total, item) => total + item.w * item.h, 0)

describe('a drag on a full board', () => {
	it('reorders a row of unequal widths, and keeps each width', () => {
		expect(boxes(drag(board, 'd', 6, 20))).toMatchObject({ d: [8, 20, 16, 24], e: [0, 20, 8, 24] })
	})

	it('joins another row, and the row that it leaves closes up', () => {
		expect(boxes(drag(board, 'a', 0, 46))).toEqual({
			b: [0, 0, 12, 20],
			c: [12, 0, 12, 20],
			d: [0, 20, 16, 24],
			e: [16, 20, 8, 24],
			a: [0, 44, 6, 27],
			f: [6, 44, 9, 27],
			g: [15, 44, 9, 27],
		})
	})

	it('takes a row of its own between two rows', () => {
		expect(boxes(drag(board, 'e', 8, 34))).toMatchObject({
			d: [0, 20, 24, 24],
			e: [0, 44, 24, 24],
			f: [0, 68, 12, 27],
		})
	})

	it('takes a tile that is as wide as the board into a row', () => {
		const cells = [cell('a', 0, 0, 24, 20), cell('b', 0, 20, 12, 24), cell('c', 12, 20, 12, 24)]

		expect(boxes(drag(cells, 'a', 8, 22))).toEqual({
			b: [0, 0, 8, 24],
			c: [8, 0, 8, 24],
			a: [16, 0, 8, 24],
		})
	})

	it('changes nothing after a short travel', () => {
		expect(drag(board, 'a', 1, 3)).toBeNull()
	})

	it('fills a saved gap', () => {
		const cells = board.filter((item) => item.id !== 'e')

		expect(boxes(drag(cells, 'a', 15, 22))).toMatchObject({ a: [16, 20, 8, 24], b: [0, 0, 12, 20] })
	})

	it('moves no static tile', () => {
		const cells = board.map((item) => (item.id === 'c' ? { ...item, static: true } : item))

		expect(boxes(drag(cells, 'a', 0, 46))).toMatchObject({ b: [0, 0, 16, 20], c: [16, 0, 8, 20] })
	})
})

describe('a resize on a full board', () => {
	it('takes the width from the tiles beside it, and gives it back', () => {
		const wide = resize(board, 'a', 12, 20)

		expect(boxes(wide)).toMatchObject({ a: [0, 0, 12, 20], b: [12, 0, 5, 20], c: [17, 0, 7, 20] })

		expect(boxes(resize(board, 'a', 6, 20))).toMatchObject({ a: [0, 0, 6, 20], b: [6, 0, 10, 20] })
	})

	it('stops when no tile beside it can get narrower', () => {
		expect(boxes(resize(board, 'a', 24, 20))).toMatchObject({
			a: [0, 0, 14, 20],
			b: [14, 0, 5, 20],
		})
	})

	it('moves the bottom edge of the row', () => {
		expect(boxes(resize(board, 'b', 8, 26))).toMatchObject({
			a: [0, 0, 8, 26],
			b: [8, 0, 8, 26],
			d: [0, 26, 16, 24],
		})
	})

	it('moves the edge of two tiles in a stack', () => {
		const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 20), cell('c', 12, 20, 12, 20)]

		expect(boxes(resize(cells, 'b', 12, 26))).toEqual({
			a: [0, 0, 12, 40],
			b: [12, 0, 12, 26],
			c: [12, 26, 12, 14],
		})
	})

	it('undoes a step with the opposite step', () => {
		for (const { id, w, h } of board) {
			const wider = resize(board, id, w + 1, h)

			if (wider) expect(boxes(resize(wider, id, w, h))).toEqual(boxes(board))
		}
	})
})

it('steps down into a row of its own, and then into the next row', () => {
	const step = (cells: readonly DashboardCell[]) =>
		stepPreview(cells, 'a', { axis: 'y', sign: 1 }, 24, limits(cells))?.cells ?? []

	const first = step(board)

	expect(boxes(first)).toMatchObject({ a: [0, 20, 24, 20], b: [0, 0, 12, 20], d: [0, 40, 16, 24] })

	const second = step(first)

	expect(boxes(second)).toMatchObject({ a: [0, 20, 8, 24], d: [8, 20, 11, 24], e: [19, 20, 5, 24] })
})

it('stays full after each reorder of the re-pack', () => {
	for (const { id } of board) {
		for (let index = 0; index < board.length; index++) {
			const cells = stackPreview(board, id, index, 24, limits(board))

			if (cells) expect(open(cells)).toBe(0)
		}
	}
})

it('holds the end edge of the board', () => {
	expect(resize(board, 'c', 5, 20)).toBeNull()
})

it('shares a span by proportion, down to the floors', () => {
	expect(shareSpan(24, [8, 12, 12], [1, 1, 1])).toEqual([6, 9, 9])

	expect(shareSpan(24, [8, 12, 12], [8, 1, 1])).toEqual([8, 8, 8])

	expect(shareSpan(24, [8, 12, 12], [10, 10, 10])).toBeNull()
})

it('keeps a full board full from each target', () => {
	const seen = { drags: 0, resizes: 0 }

	const check = (cells: DashboardCell[] | null) => {
		if (cells === null) return false

		expect(overlaps(cells)).toEqual([])

		expect(open(cells)).toBe(0)

		return true
	}

	// Each board comes from a move on the last one, so the later boards have stacks.
	let cells: DashboardCell[] = board

	let seed = 11

	const random = (max: number) => {
		seed = (seed * 48271) % 2147483647

		return seed % max
	}

	for (let run = 0; run < 1500; run++) {
		const item = cells[random(cells.length)] as DashboardCell

		const moved =
			run % 3 === 0
				? resize(cells, item.id, 5 + random(20), 10 + random(30))
				: drag(cells, item.id, random(25) - Math.floor(item.w / 2), random(bottom(cells) + 1))

		if (check(moved) && moved) {
			seen[run % 3 === 0 ? 'resizes' : 'drags']++

			cells = moved
		}
	}

	expect(seen.drags).toBeGreaterThan(300)

	expect(seen.resizes).toBeGreaterThan(100)
})
