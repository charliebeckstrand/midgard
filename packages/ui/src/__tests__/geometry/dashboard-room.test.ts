// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { dragPreview, stepPreview } from '../../modules/dashboard/engine/dashboard-drag'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import { resizePreview } from '../../modules/dashboard/engine/dashboard-resize'
import { cell, origins } from '../helpers/dashboard-cells'
import { overlaps } from '../helpers/dashboard-overlaps'

/** The full board of the docs: three tiles over two wide ones. */
const board = [
	cell('a', 0, 0, 8, 20),
	cell('b', 8, 0, 8, 20),
	cell('c', 16, 0, 8, 20),
	cell('d', 0, 20, 12, 27),
	cell('e', 12, 20, 12, 27),
]

const grow = (cells: readonly DashboardCell[], id: string, w: number, h: number) =>
	resizePreview(cells, id, w, h, {
		columns: 24,
		minW: 1,
		neighbors: new Map(cells.map((item) => [item.id, { minW: 6 }])),
	})

describe('a resize that makes room', () => {
	it('slides the neighbor over while the row has room', () => {
		const cells = [cell('a', 0, 0, 8, 10), cell('b', 8, 0, 8, 10)]

		expect(origins(grow(cells, 'a', 12, 10) ?? [])).toEqual({ a: [0, 0], b: [12, 0] })
	})

	const row = (w: number) =>
		grow(board, 'a', w, 20)
			?.slice(0, 3)
			.map((item) => [item.x, item.w])

	it('narrows the nearest neighbor of a full row first, then the next one', () => {
		expect(row(9)).toEqual([
			[0, 9],
			[9, 7],
			[16, 8],
		])

		expect(row(10)).toEqual([
			[0, 10],
			[10, 6],
			[16, 8],
		])

		expect(row(12)).toEqual([
			[0, 12],
			[12, 6],
			[18, 6],
		])
	})

	it('derives the height of a neighbor with a fixed ratio', () => {
		const cells = [cell('a', 0, 0, 12, 24), cell('b', 12, 0, 12, 24)]

		const result = resizePreview(cells, 'a', 16, 24, {
			columns: 24,
			minW: 1,
			neighbors: new Map([['b', { minW: 6, ratio: 2 }]]),
		})

		expect(result?.[1]).toMatchObject({ x: 16, w: 8, h: 16 })
	})

	it('moves the tiles in the way down when each neighbor is at its narrowest span', () => {
		expect(origins(grow(board, 'a', 13, 20) ?? [])).toEqual({
			a: [0, 0],
			b: [8, 20],
			c: [16, 0],
			d: [0, 40],
			e: [12, 40],
		})
	})

	it('stops at a static tile', () => {
		const cells = [cell('a', 0, 0, 8, 10), cell('s', 12, 0, 8, 10, true)]

		expect(grow(cells, 'a', 20, 10)?.[0]?.w).toBe(12)
	})
})

describe('a drag that makes room', () => {
	it('reorders a row of unequal widths', () => {
		const cells = [cell('a', 0, 0, 8, 18), cell('b', 8, 0, 16, 18)]

		expect(dragPreview(cells, 'a', 7, 0, 24, true)).toBeNull()

		expect(origins(dragPreview(cells, 'a', 8, 0, 24, true)?.cells)).toEqual({
			a: [16, 0],
			b: [0, 0],
		})
	})

	it('reorders a column of unequal heights', () => {
		const cells = [cell('a', 0, 0, 12, 10), cell('b', 0, 10, 12, 30)]

		expect(origins(dragPreview(cells, 'a', 0, 16, 24, true)?.cells)).toEqual({
			a: [0, 30],
			b: [0, 0],
		})
	})

	it('inserts a tile over an unequal one of other columns', () => {
		expect(origins(dragPreview(board, 'a', 15, 16, 24, true)?.cells)).toEqual({
			a: [15, 20],
			b: [8, 0],
			c: [16, 0],
			d: [0, 20],
			e: [12, 40],
		})
	})

	it('passes under the tile below it, and does not push it ahead', () => {
		expect(origins(dragPreview(board, 'a', 1, 30, 24, true)?.cells)).toMatchObject({
			a: [1, 47],
			d: [0, 20],
		})
	})

	it('trades places with the upper of two stacked tiles, also when it covers more of the lower one', () => {
		const cells = [cell('a', 0, 0, 8, 20), cell('b', 0, 20, 16, 24), cell('c', 0, 44, 12, 27)]

		expect(origins(dragPreview(cells, 'a', 0, 40, 24, true)?.cells)).toEqual({
			a: [0, 24],
			b: [0, 0],
			c: [0, 44],
		})
	})

	it('trades places with two tiles that fill its width', () => {
		const cells = [cell('a', 0, 0, 24, 20), cell('b', 0, 20, 12, 27), cell('c', 12, 20, 12, 27)]

		expect(origins(dragPreview(cells, 'a', 0, 16, 24, true)?.cells)).toEqual({
			a: [0, 27],
			b: [0, 0],
			c: [12, 0],
		})
	})

	it('keeps the start cell for a short travel', () => {
		expect(dragPreview(board, 'a', 1, 6, 24, true)).toBeNull()
	})

	it('steps down from the menu', () => {
		expect(origins(stepPreview(board, 'a', { axis: 'y', sign: 1 }, 24, true)?.cells).a).toEqual([
			0, 47,
		])
	})
})

it('leaves no overlap, moves no static tile, and stays on the board, from any target', () => {
	let seed = 7

	const random = (max: number) => {
		seed = (seed * 48271) % 2147483647

		return seed % max
	}

	for (let run = 0; run < 400; run++) {
		const cells: DashboardCell[] = []

		for (let n = 0; n < 60 && cells.length < 12; n++) {
			const w = 2 + random(11)

			const next = cell(`t${n}`, random(25 - w), random(50), w, 3 + random(18), random(8) === 0)

			if (overlaps([...cells, next]).length === 0) cells.push(next)
		}

		for (const { id, w } of cells.filter((item) => !item.static)) {
			const results = [
				dragPreview(cells, id, random(25 - w), random(70), 24, true)?.cells,
				grow(cells, id, 1 + random(24), 1 + random(40)),
			]

			for (const result of results) {
				if (!result) continue

				expect(overlaps(result)).toEqual([])

				for (const [index, item] of result.entries()) {
					expect(item.x >= 0 && item.y >= 0 && item.x + item.w <= 24).toBe(true)

					if (item.static) expect(item).toBe(cells[index])

					// A neighbor narrows to its narrowest span at most, and it keeps its height.
					if (item.id !== id) {
						const { w: from = 0, h } = cells[index] ?? {}

						expect(item.h).toBe(h)

						expect(item.w <= from && item.w >= Math.min(from, 6)).toBe(true)
					}
				}
			}
		}
	}
})
