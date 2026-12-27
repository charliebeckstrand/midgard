// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { planDrag, stackPreview, stepPreview } from '../../modules/dashboard/engine/dashboard-drag'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import { bottom, readingOrder } from '../../modules/dashboard/engine/dashboard-layout'
import { resizePreview } from '../../modules/dashboard/engine/dashboard-resize'
import type {
	DashboardLimits,
	DashboardTileLimits,
} from '../../modules/dashboard/engine/dashboard-tiling'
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

const dragPreview = (
	cells: readonly DashboardCell[],
	id: string,
	x: number,
	y: number,
	columns: number,
	tiles: DashboardLimits,
) => planDrag(cells, id, columns, tiles)(x, y)

const limits = (cells: readonly DashboardCell[]) =>
	new Map<string, DashboardTileLimits>(cells.map((item) => [item.id, { minW: 5, minH: 14 }]))

const drag = (cells: readonly DashboardCell[], id: string, x: number, y: number) =>
	dragPreview(cells, id, x, y, 24, limits(cells))?.cells ?? null

const resize = (cells: readonly DashboardCell[], id: string, w: number, h: number) =>
	resizePreview(cells, id, w, h, { columns: 24, minW: 5 }, limits(cells))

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

	it('changes places with a tile of a row that has no room for one more tile', () => {
		const tiles = new Map(board.map((item) => [item.id, { minW: 7, minH: 14 }]))

		const moved = dragPreview(board, 'g', 16, 0, 24, tiles)?.cells ?? null

		expect(boxes(moved)).toEqual({
			...boxes(board),
			g: [16, 0, 8, 20],
			c: [12, 44, 12, 27],
		})
	})

	it('does not change places with a static tile', () => {
		const tiles = new Map(board.map((item) => [item.id, { minW: 7, minH: 14 }]))

		const cells = board.map((item) => (item.id === 'c' ? { ...item, static: true } : item))

		expect(boxes(dragPreview(cells, 'g', 16, 0, 24, tiles)?.cells ?? null)).not.toMatchObject({
			g: [16, 0, 8, 20],
		})
	})

	it('changes nothing after a short travel', () => {
		expect(drag(board, 'a', 1, 3)).toBeNull()
	})

	it('fills a saved gap', () => {
		const cells = board.filter((item) => item.id !== 'e')

		expect(boxes(drag(cells, 'a', 15, 22))).toMatchObject({ a: [16, 20, 8, 24], b: [0, 0, 12, 20] })
	})

	it('gives a saved gap to the tile that joins its row', () => {
		const cells = [cell('a', 0, 0, 8, 20), cell('b', 8, 0, 8, 20), cell('c', 0, 20, 8, 20)]

		expect(boxes(drag(cells, 'c', -2, 2))).toEqual({
			c: [0, 0, 8, 20],
			a: [8, 0, 8, 20],
			b: [16, 0, 8, 20],
		})
	})

	it('stays in its row until its center is near the edge of the row', () => {
		expect(boxes(drag(board, 'a', 5, 4))).toMatchObject({ a: [8, 0, 8, 20], b: [0, 0, 8, 20] })
	})

	it('moves no static tile', () => {
		const cells = board.map((item) => (item.id === 'c' ? { ...item, static: true } : item))

		expect(boxes(drag(cells, 'a', 0, 46))).toMatchObject({ b: [0, 0, 16, 20], c: [16, 0, 8, 20] })
	})
})

describe('the limits of a tile', () => {
	const drop = (
		cells: readonly DashboardCell[],
		id: string,
		x: number,
		y: number,
		limit: Record<string, object>,
	) => {
		const tiles = new Map(cells.map((item) => [item.id, { minW: 5, minH: 14, ...limit[item.id] }]))

		return dragPreview(cells, id, x, y, 24, tiles)?.cells ?? null
	}

	it('stretches a ratio tile to the height of its row', () => {
		const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 40), cell('r', 0, 40, 24, 48)]

		const moved = drop(cells, 'r', 0, -4, { r: { ratio: 2 } })

		expect(boxes(moved)).toEqual({ a: [0, 0, 8, 40], r: [8, 0, 8, 40], b: [16, 0, 8, 40] })
	})

	it('makes a row high enough for a ratio tile that joins it', () => {
		const cells = [cell('a', 0, 0, 12, 14), cell('b', 12, 0, 12, 14), cell('r', 0, 14, 24, 48)]

		const moved = drop(cells, 'r', -4, 2, { r: { ratio: 1 } })

		expect(boxes(moved)).toMatchObject({ r: [0, 0, 8, 32], a: [8, 0, 8, 32], b: [16, 0, 8, 32] })
	})

	it('follows the widths in a row where a ratio sets each height', () => {
		const ratio = { ratio: 2 }

		const cells = [cell('p', 0, 0, 12, 24), cell('q', 12, 0, 12, 24), cell('a', 0, 24, 24, 20)]

		const moved = drop(cells, 'q', 14, 42, { p: ratio, q: ratio })

		expect(boxes(moved)).toMatchObject({ p: [0, 0, 24, 48] })

		expect(open(moved ?? [])).toBe(0)
	})

	it('keeps the height of a stretched row that a move does not reach', () => {
		const ratio = { ratio: 2 }

		const cells = [...board, cell('p', 0, 71, 12, 30), cell('q', 12, 71, 12, 30)]

		expect(boxes(drop(cells, 'd', 6, 20, { p: ratio, q: ratio }))).toMatchObject({
			p: [0, 71, 12, 30],
			q: [12, 71, 12, 30],
		})
	})

	it('gives the space over the largest width of a tile to the other tiles', () => {
		expect(boxes(drop(board, 'a', 0, 46, { b: { maxW: 9 } }))).toMatchObject({
			b: [0, 0, 9, 20],
			c: [9, 0, 15, 20],
		})
	})

	it('stops an edge at the largest width of the tile beside it', () => {
		const tiles = new Map([
			['b', { minW: 5, minH: 4, maxW: 9 }],
			['c', { minW: 5, minH: 4, maxW: 8 }],
		])

		const limit = { columns: 24, minW: 1 }

		expect(boxes(resizePreview(board, 'a', 2, 20, limit, tiles))).toMatchObject({
			a: [0, 0, 7, 20],
			b: [7, 0, 9, 20],
		})
	})

	it('holds a stack at the largest width of one of its tiles', () => {
		const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 20), cell('c', 12, 20, 12, 20)]

		const tiles = new Map([['b', { minW: 5, minH: 14, maxW: 12 }]])

		expect(resizePreview(cells, 'a', 8, 40, { columns: 24, minW: 5 }, tiles)).toBeNull()
	})

	it('lowers a row where a ratio sets each height when its tiles get narrower', () => {
		const ratio = { ratio: 2 }

		const cells = [cell('p', 0, 0, 12, 24), cell('q', 12, 0, 12, 24), cell('r', 0, 24, 24, 48)]

		const moved = drop(cells, 'r', 0, -10, { p: ratio, q: ratio, r: ratio })

		expect((moved ?? []).map(({ w, h }) => [w, h])).toEqual([
			[8, 16],
			[8, 16],
			[8, 16],
		])
	})

	it('does not give a ratio tile a height from its bottom edge', () => {
		const tiles = new Map([['a', { minW: 5, minH: 4, ratio: 1.6 }]])

		const limit = { columns: 24, minW: 5, ratio: 1.6 }

		expect(resizePreview(board, 'a', 8, 40, limit, tiles)).toBeNull()
	})

	it('stops the bottom edge of a row at the largest height of a tile', () => {
		const tiles = new Map([['b', { minW: 5, minH: 4, maxH: 25 }]])

		const next = resizePreview(board, 'a', 8, 40, { columns: 24, minW: 1 }, tiles)

		expect(boxes(next)).toMatchObject({ a: [0, 0, 8, 25], b: [8, 0, 8, 25] })
	})
})

it('keeps a tile in its low row when it moves along the row', () => {
	const cells = [cell('a', 0, 0, 8, 6), cell('b', 8, 0, 8, 6), cell('c', 16, 0, 8, 6)]

	for (let x = 0; x <= 16; x++) {
		const moved = drag(cells, 'a', x, 0)

		if (moved) expect(moved.every((item) => item.y === 0 && item.w === 8)).toBe(true)
	}
})

it('steps a narrow tile with a row of its own into the next row, and closes its row', () => {
	const cells = [cell('a', 0, 0, 10, 20), cell('b', 0, 20, 24, 20), cell('c', 0, 40, 24, 20)]

	const tiles = new Map([['a', { minW: 5, minH: 14, maxW: 10 }]])

	const step = (sign: 1 | -1) => stepPreview(cells, 'a', { axis: 'y', sign }, 24, tiles)

	expect(boxes(step(1)?.cells ?? null)).toEqual({
		a: [0, 0, 7, 20],
		b: [7, 0, 17, 20],
		c: [0, 20, 24, 20],
	})

	expect(step(-1)).toBeNull()

	// A drag goes past the next row when the centers of the two places are near.
	expect(boxes(planDrag(cells, 'a', 24, tiles)(0, 16)?.cells ?? null)).toEqual({
		a: [0, 20, 10, 20],
		b: [0, 0, 24, 20],
		c: [0, 40, 24, 20],
	})
})

it('steps past a row that has no room for the tile', () => {
	const cells = [cell('a', 0, 0, 24, 20), cell('b', 0, 20, 24, 24), cell('c', 0, 44, 24, 20)]

	const tiles = new Map(cells.map(({ id }) => [id, { minW: 13, minH: 14 }]))

	const step = (id: string, sign: 1 | -1) =>
		boxes(stepPreview(cells, id, { axis: 'y', sign }, 24, tiles)?.cells ?? null)

	expect(step('a', 1)).toMatchObject({ b: [0, 0, 24, 24], a: [0, 24, 24, 20], c: [0, 44, 24, 20] })

	expect(step('c', -1)).toMatchObject({ a: [0, 0, 24, 20], c: [0, 20, 24, 20], b: [0, 40, 24, 24] })
})

it('steps up into a row of its own directly above its row', () => {
	const next = stepPreview(board, 'd', { axis: 'y', sign: -1 }, 24, limits(board))

	expect(boxes(next?.cells ?? null)).toMatchObject({ d: [0, 20, 24, 24], e: [0, 44, 24, 24] })
})

it('steps from a stack to a place beside it in the same row', () => {
	const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 20), cell('c', 12, 20, 12, 20)]

	const next = stepPreview(cells, 'c', { axis: 'x', sign: -1 }, 24, limits(cells))

	expect(next?.cells.find(({ id }) => id === 'c')).toMatchObject({ y: 0, h: 40 })
})

it('steps along a row, and never into a row of its own', () => {
	const step = (sign: 1 | -1) =>
		boxes(stepPreview(board, 'b', { axis: 'x', sign }, 24, limits(board))?.cells ?? null).b

	expect([step(-1), step(1)]).toEqual([
		[0, 0, 8, 20],
		[16, 0, 8, 20],
	])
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

	it('does not take the height of the tile over a tile at its lowest height', () => {
		const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 20), cell('c', 12, 20, 12, 20)]

		const low = resize(cells, 'c', 12, 1)

		expect(boxes(low)).toMatchObject({ b: [12, 0, 12, 20], c: [12, 20, 12, 14] })

		expect(resize(low ?? [], 'c', 12, 1)).toBeNull()
	})

	it('takes the empty space beside a tile before its width', () => {
		const cells = [cell('a', 0, 0, 8, 20), cell('b', 8, 0, 8, 20)]

		expect(boxes(resize(cells, 'a', 10, 20))).toEqual({ a: [0, 0, 10, 20], b: [10, 0, 8, 20] })
	})

	it('makes the row higher when a stack has no more room', () => {
		const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 20), cell('c', 12, 20, 12, 20)]

		expect(boxes(resize(cells, 'b', 12, 40))).toEqual({
			a: [0, 0, 12, 54],
			b: [12, 0, 12, 40],
			c: [12, 40, 12, 14],
		})
	})

	it('stops an edge in a stack when its row cannot get higher', () => {
		const cells = [cell('a', 0, 0, 12, 40), cell('b', 12, 0, 12, 20), cell('c', 12, 20, 12, 20)]

		const tiles = new Map([
			['a', { minW: 5, minH: 14, maxH: 40 }],
			['c', { minW: 5, minH: 14 }],
		])

		const next = resizePreview(cells, 'b', 12, 60, { columns: 24, minW: 5 }, tiles)

		expect(boxes(next)).toMatchObject({ b: [12, 0, 12, 26], c: [12, 26, 12, 14] })
	})

	it('stops the edge of a tile in a nested stack at its lowest height', () => {
		const cells = [
			cell('a', 0, 0, 12, 60),
			cell('b', 12, 0, 6, 20),
			cell('c', 12, 20, 6, 14),
			cell('d', 18, 0, 6, 34),
			cell('e', 12, 34, 12, 26),
		]

		expect(boxes(resize(cells, 'c', 6, 1))).toEqual({})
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

it('takes the move that keeps the rows over a division of the row, for a reorder of the re-pack', () => {
	expect(boxes(stackPreview(board, 'a', 1, 24, limits(board)))).toEqual({
		...boxes(board),
		b: [0, 0, 8, 20],
		a: [8, 0, 8, 20],
	})
})

describe('a reorder of the re-pack that no one move gives', () => {
	const order = (cells: readonly DashboardCell[] | null) => readingOrder(cells ?? [])

	it('divides the row of its place, closes the row that it leaves, and keeps each other row', () => {
		const cells = [
			cell('p', 0, 0, 10, 16),
			cell('q', 10, 0, 14, 16),
			...board.map((item) => ({ ...item, y: item.y + 16 })),
			cell('h', 0, 87, 12, 40),
			cell('i', 12, 87, 12, 20),
			cell('j', 12, 107, 12, 20),
		]

		const tiles = new Map(cells.map(({ id, w }) => [id, { minW: w, minH: 14 }]))

		const next = stackPreview(cells, 'd', 3, 24, tiles)

		expect(order(next)).toEqual(['p', 'q', 'a', 'd', 'b', 'c', 'e', 'f', 'g', 'h', 'i', 'j'])

		expect(boxes(next)).toEqual({
			p: [0, 0, 10, 16],
			q: [10, 0, 14, 16],
			a: [0, 16, 8, 24],
			d: [8, 16, 16, 24],
			b: [0, 40, 12, 20],
			c: [12, 40, 12, 20],
			e: [0, 60, 24, 24],
			f: [0, 84, 12, 27],
			g: [12, 84, 12, 27],
			h: [0, 111, 12, 40],
			i: [12, 111, 12, 20],
			j: [12, 131, 12, 20],
		})
	})

	it('gives each part of a divided row the full width when the tile fits beside none of them', () => {
		const cells = [
			cell('a', 0, 0, 8, 20),
			cell('b', 8, 0, 8, 20),
			cell('c', 16, 0, 8, 20),
			cell('o', 0, 20, 24, 44),
		]

		const tiles = new Map([['o', { minW: 24, minH: 24 }]])

		expect(boxes(stackPreview(cells, 'o', 1, 24, tiles))).toEqual({
			a: [0, 0, 24, 20],
			o: [0, 20, 24, 44],
			b: [0, 64, 12, 20],
			c: [12, 64, 12, 20],
		})
	})

	it('moves no static tile', () => {
		const cells = board.map((item) => (item.id === 'c' ? { ...item, static: true } : item))

		const tiles = new Map(cells.map(({ id, w }) => [id, { minW: w, minH: 14 }]))

		const next = stackPreview(cells, 'd', 1, 24, tiles) ?? []

		expect(next.find(({ id }) => id === 'c')).toBe(cells[2])

		expect(overlaps(next)).toEqual([])
	})
})

it('gives the space that a stacked tile leaves to a chart that must get taller for it', () => {
	const cells = [
		cell('a', 0, 0, 12, 27),
		cell('r', 12, 0, 12, 27),
		cell('c', 0, 27, 12, 28),
		cell('d', 12, 27, 12, 28),
	]

	const tiles = limits(cells).set('r', { minW: 5, minH: 14, ratio: 16 / 9 })

	expect(boxes(dragPreview(cells, 'a', 0, 47, 24, tiles)?.cells ?? null)).toEqual({
		r: [0, 0, 24, 54],
		a: [0, 54, 12, 14],
		c: [0, 68, 12, 14],
		d: [12, 54, 12, 28],
	})
})

it('holds the end edge of the board', () => {
	expect(resize(board, 'c', 5, 20)).toBeNull()
})

it('shares a span by proportion, down to the floors', () => {
	expect(shareSpan(24, [8, 12, 12], [1, 1, 1])).toEqual([6, 9, 9])

	expect(shareSpan(24, [8, 12, 12], [8, 1, 1])).toEqual([8, 8, 8])

	expect(shareSpan(24, [8, 12, 12], [10, 10, 10])).toBeNull()
})

it.each([
	[5, undefined],
	[7, undefined],
	[5, 16 / 9],
])(
	'keeps a full board full from each target, with tiles of %i columns or more and a ratio of %s',
	(minW, ratio) => {
		const seen = { drags: 0, resizes: 0, reorders: 0 }

		const check = (cells: DashboardCell[] | null) => {
			if (cells === null) return false

			expect(overlaps(cells)).toEqual([])

			expect(open(cells)).toBe(0)

			return true
		}

		const tiles = new Map(
			board.map(({ id }) => [id, { minW, minH: 14, ratio: id > 'e' ? ratio : undefined }]),
		)

		// Each board comes from a move on the last one, so the later boards have stacks.
		let cells: DashboardCell[] = board

		let seed = 11

		const random = (max: number) => {
			seed = (seed * 48271) % 2147483647

			return seed % max
		}

		for (let run = 0; run < 1500; run++) {
			const item = cells[random(cells.length)] as DashboardCell

			const kind = (['resizes', 'drags', 'drags', 'reorders'] as const)[run % 4] ?? 'drags'

			const moves = {
				resizes: () =>
					resizePreview(
						cells,
						item.id,
						5 + random(20),
						10 + random(30),
						{ columns: 24, minW, ratio: tiles.get(item.id)?.ratio },
						tiles,
					),
				drags: () =>
					dragPreview(
						cells,
						item.id,
						random(25) - Math.floor(item.w / 2),
						random(bottom(cells) + 1),
						24,
						tiles,
					)?.cells ?? null,
				reorders: () => {
					const place = random(cells.length)

					const next = stackPreview(cells, item.id, place, 24, tiles)

					const others = readingOrder(cells).filter((id) => id !== item.id)

					if (next) expect(readingOrder(next)).toEqual(others.toSpliced(place, 0, item.id))

					return next
				},
			}

			const moved = moves[kind]()

			if (check(moved) && moved) {
				seen[kind]++

				cells = moved
			}
		}

		expect(seen.reorders).toBeGreaterThan(200)

		expect(seen.drags).toBeGreaterThan(300)

		expect(seen.resizes).toBeGreaterThan(100)
	},
)
