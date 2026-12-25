// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { intlEn } from '../../primitives/intl/intl-catalog'
import type { BoardMove } from '../../primitives/sortable/sortable-board'
import {
	boardMove,
	canEnter,
	currentSlot,
	describeItem,
	describeMove,
	describeReturn,
	dragOverMove,
	dropMove,
	indexBoard,
	overSlot,
	reuseContainerIds,
	ruledOverMove,
	targetContainerIndex,
} from '../../primitives/sortable/sortable-board'

type Item = { id: string }

type Container = { id: string; title: string; items: Item[] }

const getKey = (item: Item) => item.id

const containers: Container[] = [
	{ id: 'todo', title: 'Todo', items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
	{ id: 'done', title: 'Done', items: [{ id: 'd' }] },
	{ id: 'later', title: 'Later', items: [] },
]

const board = indexBoard(containers, getKey)

/** The item keys of each container after `move`. */
const keys = (move: BoardMove<Container> | null) =>
	move?.containers.map((container) => container.items.map((item) => item.id))

describe('indexBoard', () => {
	it('gives the container and the row of each item', () => {
		expect(board.places.get('b')).toEqual({ containerIndex: 0, itemIndex: 1 })

		expect(board.places.get('d')).toEqual({ containerIndex: 1, itemIndex: 0 })
	})

	it('gives the index of each container, also an empty one', () => {
		expect(board.containerIndexes.get('later')).toBe(2)
	})

	it('has no place for a key that names no item', () => {
		expect(board.places.get('missing')).toBeUndefined()
	})
})

describe('targetContainerIndex', () => {
	it('reads a container id as that container', () => {
		expect(targetContainerIndex(board, 'done')).toBe(1)
	})

	it('reads an item key as the container that holds the item', () => {
		expect(targetContainerIndex(board, 'b')).toBe(0)
	})

	it('gives -1 for an id that names neither', () => {
		expect(targetContainerIndex(board, 'missing')).toBe(-1)
	})
})

describe('reuseContainerIds', () => {
	it('keeps the array of a container whose keys do not change', () => {
		const prev = reuseContainerIds({}, containers, getKey)

		const next = reuseContainerIds(
			prev,
			[containers[0] as Container, { id: 'done', items: [] }, containers[2] as Container],
			getKey,
		)

		expect(next).not.toBe(prev)

		expect(next.todo).toBe(prev.todo)

		expect(next.done).toEqual([])
	})

	it('gives the same record when no container changed', () => {
		const prev = reuseContainerIds({}, containers, getKey)

		expect(reuseContainerIds(prev, structuredClone(containers), getKey)).toBe(prev)
	})

	it('gives a new record when a container goes', () => {
		const prev = reuseContainerIds({}, containers, getKey)

		expect(reuseContainerIds(prev, containers.slice(0, 2), getKey)).not.toBe(prev)
	})
})

describe('currentSlot', () => {
	it('gives the container, the 1-based position, and the count of an item', () => {
		expect(currentSlot(board, 'b')).toEqual({ containerId: 'todo', position: 2, total: 3 })
	})

	it('gives null for an item in no container', () => {
		expect(currentSlot(board, 'missing')).toBeNull()
	})
})

describe('overSlot', () => {
	it('takes the slot of the item under the pointer in the same container', () => {
		expect(overSlot(board, 'a', 'c')).toEqual({ containerId: 'todo', position: 3, total: 3 })
	})

	it('goes in before the item under the pointer in a different container', () => {
		expect(overSlot(board, 'a', 'd')).toEqual({ containerId: 'done', position: 1, total: 2 })
	})

	it('goes last over a different container', () => {
		expect(overSlot(board, 'a', 'later')).toEqual({ containerId: 'later', position: 1, total: 1 })
	})

	it('keeps the current slot over its own container', () => {
		expect(overSlot(board, 'b', 'todo')).toEqual({ containerId: 'todo', position: 2, total: 3 })
	})

	it('keeps the current slot over a target in no container', () => {
		expect(overSlot(board, 'b', 'missing')).toEqual({ containerId: 'todo', position: 2, total: 3 })
	})
})

describe('boardMove', () => {
	it('reorders an item in its container', () => {
		const move = boardMove(
			board,
			{ containerIndex: 0, itemIndex: 0 },
			{ containerIndex: 0, itemIndex: 2 },
		)

		expect(keys(move)).toEqual([['b', 'c', 'a'], ['d'], []])

		expect(move?.slot).toEqual({ containerId: 'todo', position: 3, total: 3 })
	})

	it('moves an item to an index of another container', () => {
		const move = boardMove(
			board,
			{ containerIndex: 0, itemIndex: 1 },
			{ containerIndex: 1, itemIndex: 0 },
		)

		expect(keys(move)).toEqual([['a', 'c'], ['b', 'd'], []])

		expect(move?.slot).toEqual({ containerId: 'done', position: 1, total: 2 })
	})

	it('keeps each container that the move does not touch, and its metadata', () => {
		const move = boardMove(
			board,
			{ containerIndex: 0, itemIndex: 0 },
			{ containerIndex: 1, itemIndex: 1 },
		)

		expect(move?.containers[2]).toBe(containers[2])

		expect(move?.containers[1]?.title).toBe('Done')
	})

	it('does not change the board it reads', () => {
		boardMove(board, { containerIndex: 0, itemIndex: 0 }, { containerIndex: 1, itemIndex: 0 })

		expect(containers[0]?.items.map((item) => item.id)).toEqual(['a', 'b', 'c'])
	})

	it('gives null for a place off the board', () => {
		expect(
			boardMove(board, { containerIndex: 5, itemIndex: 0 }, { containerIndex: 0, itemIndex: 0 }),
		).toBeNull()
	})
})

describe('dragOverMove', () => {
	it('puts the item before the item under the pointer in another container', () => {
		expect(keys(dragOverMove(board, 'a', 'd'))).toEqual([['b', 'c'], ['a', 'd'], []])
	})

	it('puts the item last over another container', () => {
		expect(keys(dragOverMove(board, 'a', 'later'))).toEqual([['b', 'c'], ['d'], ['a']])
	})

	it('leaves a move in the same container to the drop', () => {
		expect(dragOverMove(board, 'a', 'c')).toBeNull()

		expect(dragOverMove(board, 'a', 'todo')).toBeNull()
	})

	it('gives the slot that the pointer announcement gives', () => {
		expect(dragOverMove(board, 'a', 'd')?.slot).toEqual(overSlot(board, 'a', 'd'))
	})

	it('gives null for an item or a target that is not on the board', () => {
		expect(dragOverMove(board, 'missing', 'd')).toBeNull()

		expect(dragOverMove(board, 'a', 'missing')).toBeNull()
	})
})

describe('canEnter', () => {
	it('asks the rule with the item, its container at the start, and the container to enter', () => {
		const calls: [string, string, string][] = []

		const allowed = canEnter(
			(item, { from, to }) => {
				calls.push([item.id, from.id, to.id])

				return false
			},
			board,
			board,
			'a',
			'done',
		)

		expect(allowed).toBe(false)

		expect(calls).toEqual([['a', 'todo', 'done']])
	})

	it('lets the item stay in its container, and go back to the container of its start', () => {
		const moved = indexBoard(dragOverMove(board, 'a', 'later')?.containers ?? [], getKey)

		expect(canEnter(() => false, moved, board, 'a', 'later')).toBe(true)

		expect(canEnter(() => false, moved, board, 'a', 'todo')).toBe(true)

		expect(canEnter(() => false, moved, board, 'a', 'done')).toBe(false)
	})

	it('lets the item go into each container with no rule', () => {
		expect(canEnter(undefined, board, board, 'a', 'done')).toBe(true)
	})
})

describe('ruledOverMove', () => {
	const notDone = (_item: Item, { to }: { to: Container }) => to.id !== 'done'

	it('is the move of the drag over a container that takes the item', () => {
		expect(ruledOverMove(notDone, board, board, 'a', 'later')).toEqual({
			refusedId: null,
			move: dragOverMove(board, 'a', 'later'),
		})
	})

	it('puts the item back at its start over a container that refuses it, or over its item', () => {
		const moved = indexBoard(dragOverMove(board, 'b', 'later')?.containers ?? [], getKey)

		for (const over of ['done', 'd']) {
			const { refusedId, move } = ruledOverMove(notDone, moved, board, 'b', over)

			expect(refusedId).toBe('done')

			expect(keys(move)).toEqual([['a', 'b', 'c'], ['d'], []])
		}
	})

	it('has no move over a container that refuses an item that is at its start', () => {
		expect(ruledOverMove(notDone, board, board, 'a', 'done')).toEqual({
			refusedId: 'done',
			move: null,
		})
	})
})

describe('dropMove', () => {
	it('takes the slot of the item under the pointer in the same container', () => {
		expect(keys(dropMove(board, 'a', 'c'))).toEqual([['b', 'c', 'a'], ['d'], []])
	})

	it('gives null over the container, over an item of another container, or over itself', () => {
		expect(dropMove(board, 'a', 'todo')).toBeNull()

		expect(dropMove(board, 'a', 'd')).toBeNull()

		expect(dropMove(board, 'a', 'a')).toBeNull()
	})
})

describe('the sentences of a move', () => {
	const names = {
		item: (id: string) => id.toUpperCase(),
		container: (id: string) => ({ todo: 'Todo', done: 'Done', later: 'Later' })[id] ?? id,
	}

	const slot = { containerId: 'done', position: 2, total: 3 }

	it('names an item with no slot by its name only', () => {
		expect(describeItem(intlEn, names, 'a', null)).toBe('A')
	})

	it('names an item with its position and its container', () => {
		expect(describeItem(intlEn, names, 'a', slot)).toBe('A, position 2 of 3 in Done')
	})

	it('gives one sentence for a move in the container and across the board', () => {
		expect(describeMove(intlEn, names, 'a', slot)).toBe('A moved to position 2 of 3 in Done.')
	})

	it('names the place that a cancel puts an item back at', () => {
		expect(describeReturn(intlEn, names, 'a', slot)).toBe('Returned A to position 2 of 3 in Done.')
	})
})
