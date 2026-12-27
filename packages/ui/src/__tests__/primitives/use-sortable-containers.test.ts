import type {
	Active,
	DragCancelEvent,
	DragEndEvent,
	DragOverEvent,
	DragStartEvent,
	Over,
} from '@dnd-kit/core'
import { closestCenter, closestCorners } from '@dnd-kit/core'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { intlEn } from '../../primitives/intl/intl-catalog'
import type {
	BoardReorderDetail,
	SortableContainer,
} from '../../primitives/sortable/sortable-board'
import {
	boardAnnouncements,
	useSortableContainers,
} from '../../primitives/sortable/use-sortable-containers'

/** These tests read no names. */
const names = { item: (id: string) => id, container: (id: string) => id }

type Card = { id: string }

type Column = SortableContainer<Card> & { title: string }

const baseColumns: Column[] = [
	{ id: 'todo', title: 'Todo', items: [{ id: 'a' }, { id: 'b' }] },
	{ id: 'doing', title: 'Doing', items: [{ id: 'c' }] },
]

function makeDragEvent(activeId: string, overId: string | null): DragOverEvent & DragEndEvent {
	const partial: Partial<DragOverEvent & DragEndEvent> = {
		active: { id: activeId } as DragOverEvent['active'],
		over: overId ? ({ id: overId } as DragOverEvent['over']) : null,
	}

	return partial as DragOverEvent & DragEndEvent
}

/** The result of one render of the hook. */
type Board = ReturnType<typeof useSortableContainers<Card, Column>>

/** The drag steps of `board`, through the handlers that `<DndContext>` takes. */
const drag = (board: Board) => ({
	start: (id: string) => board.dndContextProps.onDragStart?.({ active: { id } } as DragStartEvent),
	over: (activeId: string, overId: string | null) =>
		board.dndContextProps.onDragOver?.(makeDragEvent(activeId, overId)),
	end: (activeId: string, overId: string | null) =>
		board.dndContextProps.onDragEnd(makeDragEvent(activeId, overId)),
	cancel: (activeId: string) =>
		board.dndContextProps.onDragCancel({ active: { id: activeId } } as DragCancelEvent),
})

function useBoard(
	columns: Column[],
	onReorder?: (next: Column[], detail: BoardReorderDetail) => void,
) {
	return useSortableContainers<Card, Column>({
		containers: columns,
		getKey: (item) => item.id,
		onReorder,
		names,
	})
}

function setup(options: { onReorder?: (next: Column[]) => void } = {}) {
	const columns = baseColumns.map((column) => ({ ...column, items: [...column.items] }))

	const onReorder = options.onReorder ?? vi.fn()

	const { result } = renderHook(() => useBoard(columns, onReorder))

	return { board: result.current, api: drag(result.current), onReorder }
}

const ids = (column: Column | undefined) => column?.items.map((item) => item.id)

describe('useSortableContainers: state', () => {
	it('starts with activeId=null', () => {
		const { board } = setup()

		expect(board.activeId).toBeNull()
	})

	it('exposes containerItemIds keyed by container id', () => {
		const { board } = setup()

		expect(board.containerItemIds).toEqual({
			todo: ['a', 'b'],
			doing: ['c'],
		})
	})

	it.each<[string, (board: Board) => void]>([
		['drag cancel', (board) => drag(board).cancel('a')],
		['drag end', (board) => drag(board).end('a', 'a')],
	])('sets activeId on drag start and clears it on %s', (_name, finish) => {
		const { result } = renderHook(() => useBoard(baseColumns, () => {}))

		act(() => {
			drag(result.current).start('a')
		})

		expect(result.current.activeId).toBe('a')

		act(() => {
			finish(result.current)
		})

		expect(result.current.activeId).toBeNull()
	})

	it('takes no drag with no onReorder handler', () => {
		const { result } = renderHook(() => useBoard(baseColumns))

		expect(result.current.dndContextProps.onDragStart).toBeUndefined()

		expect(result.current.dndContextProps.onDragOver).toBeUndefined()

		expect(() => drag(result.current).end('a', 'b')).not.toThrow()
	})
})

describe('useSortableContainers: cross-container moves on drag-over', () => {
	it('moves an item to the end of another container when over the container', () => {
		const { api, onReorder } = setup()

		api.over('a', 'doing')

		const next = vi.mocked(onReorder).mock.calls[0]?.[0] as Column[]

		expect(ids(next[0])).toEqual(['b'])

		expect(ids(next[1])).toEqual(['c', 'a'])
	})

	it('inserts before the item under the pointer in the target container', () => {
		const { api, onReorder } = setup()

		api.over('a', 'c')

		const next = vi.mocked(onReorder).mock.calls[0]?.[0] as Column[]

		expect(ids(next[1])).toEqual(['a', 'c'])
	})

	it.each<[string, string, string | null]>([
		['the drag is within the same container', 'a', 'b'],
		['there is no over target', 'a', null],
		['active and over are the same id', 'a', 'a'],
		['the active item has no container', 'ghost', 'doing'],
	])('is a no-op when %s', (_name, activeId, overId) => {
		const { api, onReorder } = setup()

		api.over(activeId, overId)

		expect(onReorder).not.toHaveBeenCalled()
	})
})

describe('useSortableContainers: drop in the same container', () => {
	it('reorders items within the same container', () => {
		const { api, onReorder } = setup()

		api.end('a', 'b')

		const next = vi.mocked(onReorder).mock.calls[0]?.[0] as Column[]

		expect(ids(next[0])).toEqual(['b', 'a'])
	})

	it.each<[string, string, string | null]>([
		['the drop is over an item of another container (drag-over moves it)', 'a', 'c'],
		['there is no over target', 'a', null],
		['the active item is unknown', 'ghost', 'a'],
		['the over id names no container and no item', 'a', 'unknown'],
	])('is a no-op when %s', (_name, activeId, overId) => {
		const { api, onReorder } = setup()

		api.end(activeId, overId)

		expect(onReorder).not.toHaveBeenCalled()
	})
})

describe('useSortableContainers: collision detection', () => {
	it('finds the container under the pointer with closestCorners by default', () => {
		const { board } = setup()

		expect(board.dndContextProps.collisionDetection).toBe(closestCorners)
	})

	it('takes the collision detection of the caller', () => {
		const { result } = renderHook(() =>
			useSortableContainers<Card, Column>({
				containers: baseColumns,
				getKey: (item) => item.id,
				onReorder: () => {},
				names,
				collisionDetection: closestCenter,
			}),
		)

		expect(result.current.dndContextProps.collisionDetection).toBe(closestCenter)
	})
})

describe('useSortableContainers: drag callbacks', () => {
	it('reports the start, then the end after the reorder of a drop', () => {
		const events: string[] = []

		const { result } = renderHook(() =>
			useSortableContainers<Card, Column>({
				containers: baseColumns,
				getKey: (item) => item.id,
				onReorder: () => events.push('reorder'),
				names,
				onDragStart: (item) => events.push(`start ${item.id}`),
				onDragEnd: (item) => events.push(`end ${item.id}`),
			}),
		)

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			drag(result.current).end('a', 'b')
		})

		expect(events).toEqual(['start a', 'reorder', 'end a'])
	})

	it.for([
		{ name: 'a cancel', end: (api: ReturnType<typeof drag>) => api.cancel('a') },
		{ name: 'a drop over no target', end: (api: ReturnType<typeof drag>) => api.end('a', null) },
	])('reports the end of $name', ({ end }) => {
		const onDragEnd = vi.fn()

		const { result } = renderHook(() =>
			useSortableContainers<Card, Column>({
				containers: baseColumns,
				getKey: (item) => item.id,
				onReorder: () => {},
				names,
				onDragEnd,
			}),
		)

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			end(drag(result.current))
		})

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({ id: 'a' })
	})
})

/**
 * Drives one cross-container drag the way the shipped board does: a drag
 * start, a drag-over onto an item in another container, then the consumer
 * re-render that the emitted containers cause. The caller makes the drop.
 * `commit` renders the last emitted containers again, as the consumer does
 * after each report.
 */
function startCrossContainerDrag() {
	let columns = baseColumns.map((column) => ({ ...column, items: [...column.items] }))

	const onReorder = vi.fn((next: Column[], _detail: BoardReorderDetail) => {
		columns = next
	})

	const { result, rerender } = renderHook(
		({ current }: { current: Column[] }) => useBoard(current, onReorder),
		{ initialProps: { current: columns } },
	)

	act(() => {
		drag(result.current).start('a')
	})

	act(() => {
		drag(result.current).over('a', 'c')
	})

	const commit = () => rerender({ current: columns })

	commit()

	return {
		result,
		onReorder,
		commit,
		keys: (index: number) => ids(columns[index]),
	}
}

describe('useSortableContainers: cross-container drop after the live preview', () => {
	it('emits once for a drop at the slot where the item came in', () => {
		const { result, onReorder, keys } = startCrossContainerDrag()

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(keys(1)).toEqual(['a', 'c'])

		// The item is under the pointer at its entry slot, so the over target is
		// the item itself.
		act(() => {
			drag(result.current).end('a', 'a')
		})

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(keys(1)).toEqual(['a', 'c'])
	})

	it('commits the slot of the item under the pointer after a move in the new container', () => {
		const { result, onReorder, keys } = startCrossContainerDrag()

		// The preview shows the item at the slot of `c`, below it.
		act(() => {
			drag(result.current).end('a', 'c')
		})

		expect(onReorder).toHaveBeenCalledTimes(2)

		expect(keys(0)).toEqual(['b'])

		expect(keys(1)).toEqual(['c', 'a'])

		// The move into the container, then the move to the slot under the pointer.
		expect(onReorder.mock.calls.map((call) => call[1])).toEqual([
			{ key: 'a', from: 0, to: 0, fromContainer: 'todo', toContainer: 'doing' },
			{ key: 'a', from: 0, to: 1, fromContainer: 'doing', toContainer: 'doing' },
		])
	})

	it('shows the drop in the container that the item moved into', () => {
		const { result } = startCrossContainerDrag()

		expect(result.current.dropContainerId).toBe('doing')
	})
})

describe('useSortableContainers: cancel', () => {
	// The board can change between two drags, so a cancel reads the containers
	// at the start of its own drag.
	it('puts an item that crossed containers back in the containers of its own drag start', () => {
		const onReorder = vi.fn()

		const { result, rerender } = renderHook(
			({ columns }: { columns: Column[] }) => useBoard(columns, onReorder),
			{ initialProps: { columns: baseColumns } },
		)

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			drag(result.current).over('a', 'doing')
		})

		// The consumer applies the live move, as a controlled board does.
		const afterFirst = onReorder.mock.lastCall?.[0] as Column[]

		expect(ids(afterFirst.find((column) => column.id === 'doing'))).toEqual(['c', 'a'])

		rerender({ columns: afterFirst })

		act(() => {
			drag(result.current).end('a', null)
		})

		act(() => {
			drag(result.current).start('c')
		})

		act(() => {
			drag(result.current).over('c', 'todo')
		})

		rerender({ columns: onReorder.mock.lastCall?.[0] as Column[] })

		onReorder.mockClear()

		act(() => {
			drag(result.current).cancel('c')
		})

		expect(onReorder).toHaveBeenCalledExactlyOnceWith(afterFirst, {
			key: 'c',
			from: 1,
			to: 0,
			fromContainer: 'todo',
			toContainer: 'doing',
		})
	})

	it('ends a live drag as a cancel when the board unmounts, so the item goes back', () => {
		const events: string[] = []

		let columns = baseColumns

		const { result, rerender, unmount } = renderHook(
			({ current }: { current: Column[] }) =>
				useSortableContainers<Card, Column>({
					containers: current,
					getKey: (item) => item.id,
					onReorder: (next, { fromContainer, toContainer }) => {
						columns = next

						events.push(`reorder ${fromContainer}>${toContainer}`)
					},
					names,
					onDragEnd: (item) => events.push(`end ${item.id}`),
				}),
			{ initialProps: { current: columns } },
		)

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			drag(result.current).over('a', 'doing')
		})

		rerender({ current: columns })

		unmount()

		expect(events).toEqual(['reorder todo>doing', 'reorder doing>todo', 'end a'])

		expect(columns).toEqual(baseColumns)
	})

	it('keeps an item that arrives during the drag when a cancel puts the item back', () => {
		const onReorder = vi.fn()

		const { result, rerender } = renderHook(
			({ current }: { current: Column[] }) =>
				useSortableContainers<Card, Column>({
					containers: current,
					getKey: (item) => item.id,
					onReorder,
					names,
				}),
			{ initialProps: { current: baseColumns } },
		)

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			drag(result.current).over('a', 'doing')
		})

		const moved = onReorder.mock.lastCall?.[0] as Column[]

		rerender({
			current: moved.map((column) =>
				column.id === 'todo' ? { ...column, items: [...column.items, { id: 'new' }] } : column,
			),
		})

		act(() => {
			drag(result.current).cancel('a')
		})

		const back = onReorder.mock.lastCall?.[0] as Column[]

		const before = baseColumns[0]?.items.map((item) => item.id) ?? []

		expect(back[0]?.items.map((item) => item.id)).toEqual([...before, 'new'])
	})

	it.each([
		['the item', (moved: Column[]) => moved.map((column) => ({ ...column, items: [] }))],
		['its first container', (moved: Column[]) => moved.filter((column) => column.id !== 'todo')],
	])('reports no return on a cancel when %s is gone', (_name, remove) => {
		const onReorder = vi.fn()

		const { result, rerender } = renderHook(
			({ current }: { current: Column[] }) =>
				useSortableContainers<Card, Column>({
					containers: current,
					getKey: (item) => item.id,
					onReorder,
					names,
				}),
			{ initialProps: { current: baseColumns } },
		)

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			drag(result.current).over('a', 'doing')
		})

		rerender({ current: remove(onReorder.mock.lastCall?.[0] as Column[]) })

		act(() => {
			drag(result.current).cancel('a')
		})

		expect(onReorder).toHaveBeenCalledOnce()

		expect(result.current.activeId).toBeNull()
	})

	it('reports nothing on a cancel with no cross-container move', () => {
		const onReorder = vi.fn()

		const { result } = renderHook(() => useBoard(baseColumns, onReorder))

		act(() => {
			drag(result.current).start('a')
		})

		act(() => {
			drag(result.current).cancel('a')
		})

		expect(onReorder).not.toHaveBeenCalled()
	})
})

describe('useSortableContainers: reverse over after a cross-container move', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
	})

	it('ignores an over in the container that the item left until the frame after the commit', () => {
		const { result, onReorder, keys } = startCrossContainerDrag()

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(keys(1)).toEqual(['a', 'c'])

		// The collision check reads the container rects from before the move, so
		// it can report an item of the container that the item left.
		act(() => {
			drag(result.current).over('a', 'b')
		})

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(keys(1)).toEqual(['a', 'c'])

		vi.advanceTimersToNextFrame()

		// The board measured the moved containers, so the over is the pointer.
		act(() => {
			drag(result.current).over('a', 'b')
		})

		expect(onReorder).toHaveBeenCalledTimes(2)

		expect(keys(0)).toEqual(['a', 'b'])

		expect(keys(1)).toEqual(['c'])
	})

	it.each<[string, (board: Board) => void]>([
		['drag cancel', (board) => drag(board).cancel('a')],
		['drag end', (board) => drag(board).end('a', 'a')],
	])('does not block the next drag after a %s', (_name, finish) => {
		const { result, onReorder, commit, keys } = startCrossContainerDrag()

		act(() => {
			finish(result.current)
		})

		commit()

		const calls = onReorder.mock.calls.length

		// No frame runs. The next drag moves `c` into the container that `a` left.
		act(() => {
			drag(result.current).start('c')
		})

		act(() => {
			drag(result.current).over('c', 'todo')
		})

		expect(onReorder).toHaveBeenCalledTimes(calls + 1)

		expect(keys(0)).toContain('c')
	})
})

describe('useSortableContainers: a container that refuses the item', () => {
	const columns: Column[] = [...baseColumns, { id: 'full', title: 'Full', items: [{ id: 'd' }] }]

	/** Starts a drag of `a` on a board whose consumer has not committed a report yet. */
	function startRuledDrag() {
		const onReorder = vi.fn<(next: Column[], detail: BoardReorderDetail) => void>()

		const { result, rerender } = renderHook(
			({ current }: { current: Column[] }) =>
				useSortableContainers<Card, Column>({
					containers: current,
					getKey: (item) => item.id,
					onReorder,
					names,
					rule: (_item, { to }) => to.id !== 'full',
				}),
			{ initialProps: { current: columns } },
		)

		act(() => {
			drag(result.current).start('a')
		})

		const over = (overId: string) =>
			act(() => {
				drag(result.current).over('a', overId)
			})

		return { result, rerender, onReorder, over }
	}

	it('puts the item back when the consumer commits the move before the refusal late', () => {
		const { result, rerender, onReorder, over } = startRuledDrag()

		over('c')

		over('full')

		expect(onReorder.mock.calls.map((call) => call[1])).toEqual([
			{ key: 'a', from: 0, to: 0, fromContainer: 'todo', toContainer: 'doing' },
			{ key: 'a', from: 0, to: 0, fromContainer: 'todo', toContainer: 'todo' },
		])

		for (const [next] of onReorder.mock.calls) rerender({ current: next })

		act(() => {
			drag(result.current).end('a', 'full')
		})

		expect(onReorder).toHaveBeenCalledTimes(2)

		expect(onReorder.mock.lastCall?.[0]).toEqual(columns)
	})

	it('reports the return once while the drag stays over the container', () => {
		const { onReorder, over } = startRuledDrag()

		over('c')

		over('full')

		over('d')

		expect(onReorder).toHaveBeenCalledTimes(2)
	})

	it('reports nothing for an item that did not move', () => {
		const { onReorder, over } = startRuledDrag()

		over('full')

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('ends the refusal when the item leaves the container after the consumer declined a move', () => {
		const { result, over } = startRuledDrag()

		over('c')

		over('full')

		expect(result.current.refusedContainerId).toBe('full')

		over('b')

		expect(result.current.refusedContainerId).toBeNull()
	})
})

const start: SortableContainer<Card>[] = [
	{ id: 'todo', items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
	{ id: 'done', items: [{ id: 'd' }] },
	{ id: 'later', items: [] },
]

const spokenNames = {
	item: (id: string) => id.toUpperCase(),
	container: (id: string) => ({ todo: 'Todo', done: 'Done', later: 'Later' })[id] ?? id,
}

const at = (id: string) => ({ id }) as Active & Over

/** The announcements while the containers of the last commit are `containers`. */
const announce = (
	containers: SortableContainer<Card>[],
	rule?: Parameters<typeof boardAnnouncements<Card, SortableContainer<Card>>>[5],
) =>
	boardAnnouncements(
		intlEn,
		() => containers,
		() => start,
		(item: Card) => item.id,
		spokenNames,
		rule,
	)

describe('boardAnnouncements', () => {
	it('names the item, its position, and its container on the drag start', () => {
		expect(announce(start).onDragStart({ active: at('a') })).toBe(
			'Picked up A, position 1 of 3 in Todo.',
		)
	})

	it('puts the item before the item under the pointer in a different container', () => {
		expect(announce(start).onDragOver({ active: at('a'), over: at('d') })).toBe(
			'A moved to position 1 of 2 in Done.',
		)
	})

	it('says nothing over a container that refuses an item at its start', () => {
		expect(
			announce(start, () => false).onDragOver({ active: at('a'), over: at('d') }),
		).toBeUndefined()
	})

	it('returns an item to its start over a container that refuses it', () => {
		const moved: SortableContainer<Card>[] = [
			{ id: 'todo', items: [{ id: 'b' }, { id: 'c' }] },
			{ id: 'done', items: [{ id: 'd' }] },
			{ id: 'later', items: [{ id: 'a' }] },
		]

		expect(announce(moved, () => false).onDragOver({ active: at('a'), over: at('d') })).toBe(
			'Returned A to position 1 of 3 in Todo.',
		)
	})

	it('says nothing over no target', () => {
		expect(announce(start).onDragOver({ active: at('a'), over: null })).toBeUndefined()
	})

	it('drops at the slot under the pointer in the container that holds the item', () => {
		// The drag-over moved the item to Done before the drop.
		const moved: SortableContainer<Card>[] = [
			{ id: 'todo', items: [{ id: 'b' }, { id: 'c' }] },
			{ id: 'done', items: [{ id: 'a' }, { id: 'd' }] },
			{ id: 'later', items: [] },
		]

		expect(announce(moved).onDragEnd({ active: at('a'), over: at('d') })).toBe(
			'Dropped A, position 2 of 2 in Done.',
		)
	})

	it('drops in place with no target', () => {
		expect(announce(start).onDragEnd({ active: at('b'), over: null })).toBe(
			'Dropped B, position 2 of 3 in Todo.',
		)
	})

	it('returns the item to its slot at the drag start on a cancel', () => {
		const moved: SortableContainer<Card>[] = [
			{ id: 'todo', items: [{ id: 'b' }, { id: 'c' }] },
			{ id: 'done', items: [{ id: 'd' }, { id: 'a' }] },
			{ id: 'later', items: [] },
		]

		expect(announce(moved).onDragCancel({ active: at('a'), over: null })).toBe(
			'Returned A to position 1 of 3 in Todo.',
		)
	})

	it('drops the item in place on a cancel when its first container is gone', () => {
		const moved = [{ id: 'done', items: [{ id: 'd' }, { id: 'a' }] }]

		expect(announce(moved).onDragCancel({ active: at('a'), over: null })).toBe(
			'Dropped A, position 2 of 2 in Done.',
		)
	})
})
