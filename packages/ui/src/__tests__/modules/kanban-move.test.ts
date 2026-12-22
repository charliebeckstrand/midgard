// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	moveToColumn,
	stepAcrossColumns,
	stepInColumn,
	stepToColumnEnd,
} from '../../modules/kanban/engine/kanban-move'
import type { BoardMove } from '../../primitives/sortable/sortable-board'
import { indexBoard } from '../../primitives/sortable/sortable-board'

type Card = { id: string }

type Column = { id: string; title: string; items: Card[] }

const columns: Column[] = [
	{ id: 'todo', title: 'Todo', items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
	{ id: 'done', title: 'Done', items: [{ id: 'd' }] },
	{ id: 'later', title: 'Later', items: [] },
]

const board = indexBoard(columns, (card: Card) => card.id)

/** The card keys of each column after `move`. */
const keys = (move: BoardMove<Column> | null) =>
	move?.containers.map((column) => column.items.map((card) => card.id))

describe('stepInColumn', () => {
	it('moves the card one slot down', () => {
		const move = stepInColumn(board, 'a', 1)

		expect(keys(move)).toEqual([['b', 'a', 'c'], ['d'], []])

		expect(move?.slot).toEqual({ containerId: 'todo', position: 2, total: 3 })
	})

	it('does not wrap at the ends of the column', () => {
		expect(stepInColumn(board, 'a', -1)).toBeNull()

		expect(stepInColumn(board, 'c', 1)).toBeNull()
	})
})

describe('stepToColumnEnd', () => {
	it('moves the card to the first or the last slot', () => {
		expect(keys(stepToColumnEnd(board, 'c', -1))).toEqual([['c', 'a', 'b'], ['d'], []])

		const move = stepToColumnEnd(board, 'a', 1)

		expect(keys(move)).toEqual([['b', 'c', 'a'], ['d'], []])

		expect(move?.slot).toEqual({ containerId: 'todo', position: 3, total: 3 })
	})

	it('gives null when the card is at that end', () => {
		expect(stepToColumnEnd(board, 'a', -1)).toBeNull()

		expect(stepToColumnEnd(board, 'c', 1)).toBeNull()
	})
})

describe('stepAcrossColumns', () => {
	it('moves the card to the end of the next column', () => {
		const move = stepAcrossColumns(board, 'b', 1)

		expect(keys(move)).toEqual([['a', 'c'], ['d', 'b'], []])

		expect(move?.slot).toEqual({ containerId: 'done', position: 2, total: 2 })
	})

	it('steps into an empty column', () => {
		expect(keys(stepAcrossColumns(board, 'd', 1))).toEqual([['a', 'b', 'c'], [], ['d']])
	})

	it('does not wrap at the first or the last column', () => {
		expect(stepAcrossColumns(board, 'a', -1)).toBeNull()

		const moved = stepAcrossColumns(board, 'd', 1)?.containers ?? []

		expect(
			stepAcrossColumns(
				indexBoard(moved, (card: Card) => card.id),
				'd',
				1,
			),
		).toBeNull()
	})
})

describe('moveToColumn', () => {
	it('moves the card to the end of the column', () => {
		const move = moveToColumn(board, 'a', 'done')

		expect(keys(move)).toEqual([['b', 'c'], ['d', 'a'], []])

		expect(move?.slot).toEqual({ containerId: 'done', position: 2, total: 2 })
	})

	it('moves into an empty column, past the next one', () => {
		expect(keys(moveToColumn(board, 'b', 'later'))).toEqual([['a', 'c'], ['d'], ['b']])
	})

	it('gives null for the column of the card, or for an unknown card or column', () => {
		expect(moveToColumn(board, 'a', 'todo')).toBeNull()

		expect(moveToColumn(board, 'x', 'done')).toBeNull()

		expect(moveToColumn(board, 'a', 'nowhere')).toBeNull()
	})
})
