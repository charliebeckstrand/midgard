import type {
	Active,
	Announcements,
	DragEndEvent,
	DragStartEvent,
	Modifier,
	Over,
} from '@dnd-kit/core'
import {
	horizontalListSortingStrategy,
	rectSortingStrategy,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import type { SortableListOptions } from '../../primitives/sortable/use-sortable-list'
import {
	restrictToHorizontalAxis,
	restrictToVerticalAxis,
	sortableAnnouncements,
	useSortableList,
} from '../../primitives/sortable/use-sortable-list'

type Item = { id: string; label: string }

const items: Item[] = [
	{ id: 'a', label: 'Alpha' },
	{ id: 'b', label: 'Bravo' },
	{ id: 'c', label: 'Charlie' },
]

/** Renders the hook over `items`, keyed by `id`, with `options` spread last. */
function renderList(options: Partial<SortableListOptions<Item>> = {}) {
	return renderHook(() => useSortableList({ items, getKey: (item) => item.id, ...options }))
}

describe('useSortableList', () => {
	it('computes itemIds from getKey', () => {
		const { result } = renderList()

		expect(result.current.itemIds).toEqual(['a', 'b', 'c'])
	})

	it('keeps the itemIds array while the keys do not change', () => {
		// An inline `getKey` and a new `items` array each render, as a caller that
		// derives its rows gives. The ids stay the same, so the array must too:
		// dnd-kit re-renders each sortable item when the array changes.
		const { result, rerender } = renderHook(() =>
			useSortableList({ items: [...items], getKey: (item) => item.id }),
		)

		const first = result.current.itemIds

		rerender()

		expect(result.current.itemIds).toBe(first)
	})

	it('gives a new itemIds array when the order changes', () => {
		const { result, rerender } = renderHook(
			({ list }: { list: Item[] }) => useSortableList({ items: list, getKey: (item) => item.id }),
			{ initialProps: { list: items } },
		)

		rerender({ list: [...items].reverse() })

		expect(result.current.itemIds).toEqual(['c', 'b', 'a'])
	})

	it('defaults to the vertical strategy', () => {
		const { result } = renderList()

		expect(result.current.strategy).toBe(verticalListSortingStrategy)
	})

	it('uses horizontal strategy when orientation is horizontal', () => {
		const { result } = renderList({ orientation: 'horizontal' })

		expect(result.current.strategy).toBe(horizontalListSortingStrategy)
	})

	it('uses the rect strategy when orientation is grid', () => {
		const { result } = renderList({ orientation: 'grid' })

		expect(result.current.strategy).toBe(rectSortingStrategy)
	})

	it.each([
		['cancels each drop without an onReorder callback', {}, true],
		['commits a drop when onReorder is provided and not disabled', { onReorder: vi.fn() }, false],
		['cancels each drop when disabled is set', { onReorder: vi.fn(), disabled: true }, true],
	])('%s', (_name, options, cancels) => {
		const { result } = renderList(options)

		expect(result.current.dndContextProps.cancelDrop !== undefined).toBe(cancels)
	})

	it('activeId starts null', () => {
		const { result } = renderList()

		expect(result.current.activeId).toBeNull()
	})

	it('sets activeId on drag start and clears it on drag cancel', () => {
		const { result } = renderList({ onReorder: vi.fn() })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'b' } } as DragStartEvent)
		})

		expect(result.current.activeId).toBe('b')

		act(() => {
			result.current.dndContextProps.onDragCancel()
		})

		expect(result.current.activeId).toBeNull()
	})

	it('calls onReorder with a new ordering when drag ends on a different item', () => {
		const onReorder = vi.fn()

		const { result } = renderList({ onReorder })

		act(() => {
			result.current.dndContextProps.onDragEnd({
				active: { id: 'a' },
				over: { id: 'c' },
			} as DragEndEvent)
		})

		expect(onReorder).toHaveBeenCalledOnce()

		expect(onReorder.mock.calls[0]?.[0].map((item: Item) => item.id)).toEqual(['b', 'c', 'a'])

		expect(onReorder.mock.calls[0]?.[1]).toEqual({ key: 'a', from: 0, to: 2 })
	})

	it.each([
		['over the same item', { id: 'a' }],
		['without an over target', null],
		// One context can hold two lists, as the column and the row reorder of a grid.
		['over a target that is not in the list', { id: 'row-1' }],
	])('does not call onReorder when drag ends %s', (_name, over) => {
		const onReorder = vi.fn()

		const { result } = renderList({ onReorder })

		act(() => {
			result.current.dndContextProps.onDragEnd({ active: { id: 'a' }, over } as DragEndEvent)
		})

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('does not throw on drag end when onReorder is not provided', () => {
		const { result } = renderList()

		expect(() =>
			act(() => {
				result.current.dndContextProps.onDragEnd({
					active: { id: 'a' },
					over: { id: 'b' },
				} as DragEndEvent)
			}),
		).not.toThrow()
	})

	it('calls onDragStart with the resolved item when a drag begins', () => {
		const onDragStart = vi.fn()

		const { result } = renderList({ onDragStart })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'b' } } as DragStartEvent)
		})

		expect(onDragStart).toHaveBeenCalledExactlyOnceWith(items[1])
	})

	it('calls onDragEnd with the dragged item on a committed drop, after onReorder', () => {
		const order: string[] = []

		const onReorder = vi.fn(() => order.push('reorder'))

		const onDragEnd = vi.fn(() => order.push('end'))

		const { result } = renderList({ onReorder, onDragEnd })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'a' } } as DragStartEvent)
		})

		act(() => {
			result.current.dndContextProps.onDragEnd({
				active: { id: 'a' },
				over: { id: 'c' },
			} as DragEndEvent)
		})

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(items[0])

		// The commit fires before the lifecycle end, so the two bracket the move.
		expect(order).toEqual(['reorder', 'end'])
	})

	it('calls onDragEnd on a drop-in-place even though onReorder does not fire', () => {
		const onReorder = vi.fn()

		const onDragEnd = vi.fn()

		const { result } = renderList({ onReorder, onDragEnd })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'a' } } as DragStartEvent)
		})

		act(() => {
			result.current.dndContextProps.onDragEnd({
				active: { id: 'a' },
				over: { id: 'a' },
			} as DragEndEvent)
		})

		expect(onReorder).not.toHaveBeenCalled()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(items[0])
	})

	it('calls onDragEnd with the dragged item on a cancel', () => {
		const onDragEnd = vi.fn()

		const { result } = renderList({ onReorder: vi.fn(), onDragEnd })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'c' } } as DragStartEvent)
		})

		act(() => {
			result.current.dndContextProps.onDragCancel()
		})

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(items[2])
	})

	it('ends a live drag as a cancel when the list unmounts, and reports no move', () => {
		const onReorder = vi.fn()

		const onDragEnd = vi.fn()

		const { result, unmount } = renderList({ onReorder, onDragEnd })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'b' } } as DragStartEvent)
		})

		unmount()

		expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(items[1])

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('reports no second end when the list unmounts after a drop', () => {
		const onDragEnd = vi.fn()

		const { result, unmount } = renderList({ onReorder: vi.fn(), onDragEnd })

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'a' } } as DragStartEvent)
		})

		act(() => {
			result.current.dndContextProps.onDragEnd({
				active: { id: 'a' },
				over: { id: 'c' },
			} as DragEndEvent)
		})

		unmount()

		expect(onDragEnd).toHaveBeenCalledOnce()
	})
})

describe('sortableAnnouncements', () => {
	const names: Record<string, string> = { a: 'Alpha', b: 'Bravo', c: 'Charlie' }

	const announcements = sortableAnnouncements(
		intlEn,
		['a', 'b', 'c'],
		(id) => names[id] ?? id,
		(_id, overId) => ['a', 'b', 'c'].indexOf(overId),
	)

	const active = { id: 'a' } as Active

	const over = { id: 'b' } as Over

	it('names the item and its position at each step', () => {
		expect(announcements.onDragStart({ active })).toBe('Picked up Alpha, position 1 of 3.')

		expect(announcements.onDragOver({ active, over })).toBe('Alpha moved to position 2 of 3.')

		expect(announcements.onDragEnd({ active, over })).toBe('Dropped Alpha, position 2 of 3.')

		expect(announcements.onDragCancel({ active, over: null })).toBe(
			'Returned Alpha to position 1 of 3.',
		)
	})

	it('drops in place with no target', () => {
		expect(announcements.onDragEnd({ active, over: null })).toBe('Dropped Alpha, position 1 of 3.')
	})
})

describe('useSortableList announcements', () => {
	const getAnnouncements = (props: { accessibility?: { announcements?: Announcements } }) =>
		props.accessibility?.announcements

	it('names each item by its key without describe', () => {
		const { result } = renderList()

		const announcements = getAnnouncements(result.current.dndContextProps)

		expect(announcements?.onDragStart({ active: { id: 'c' } as Active })).toBe(
			'Picked up c, position 3 of 3.',
		)
	})

	it('names each item through describe', () => {
		const { result } = renderList({ describe: (item) => item.label })

		const announcements = getAnnouncements(result.current.dndContextProps)

		expect(announcements?.onDragStart({ active: { id: 'c' } as Active })).toBe(
			'Picked up Charlie, position 3 of 3.',
		)
	})
})

describe('useSortableList settle', () => {
	it('announces the place that the owner settles for a move', () => {
		// The owner holds Charlie at the end.
		const { result } = renderList({
			describe: (item) => item.label,
			settle: (next) => [
				...next.filter((item) => item.id !== 'c'),
				...next.filter((item) => item.id === 'c'),
			],
		})

		const announcements = result.current.dndContextProps.accessibility?.announcements

		const active = { id: 'a' } as Active

		const over = { id: 'c' } as Over

		expect(announcements?.onDragOver({ active, over })).toBe('Alpha moved to position 2 of 3.')

		expect(announcements?.onDragEnd({ active, over })).toBe('Dropped Alpha, position 2 of 3.')
	})
})

describe('useSortableList keyboard', () => {
	const instructions = (props: {
		accessibility?: { screenReaderInstructions?: { draggable: string } }
	}) => props.accessibility?.screenReaderInstructions?.draggable

	it('arms the keyboard sensor of dnd-kit by default', () => {
		const { result } = renderList()

		expect(result.current.dndContextProps.sensors).toHaveLength(2)

		expect(instructions(result.current.dndContextProps)).toBe(
			intlEn.formatMessage(sortableMessages.sensorInstructions),
		)
	})

	// The owner reorders with keys of its own, so dnd-kit takes only a pointer,
	// and its instructions give the keys of the lift.
	it('arms only the pointer with the lift', () => {
		const { result } = renderList({ keyboard: 'lift' })

		expect(result.current.dndContextProps.sensors).toHaveLength(1)

		expect(instructions(result.current.dndContextProps)).toBe(
			intlEn.formatMessage(sortableMessages.liftInstructions),
		)
	})
})

describe('axis modifiers', () => {
	type ModifierArgs = Parameters<Modifier>[0]

	const args = { transform: { x: 24, y: 80, scaleX: 1, scaleY: 1 } } as unknown as ModifierArgs

	it('holds a horizontal drag on the x-axis', () => {
		expect(restrictToHorizontalAxis(args)).toEqual({ x: 24, y: 0, scaleX: 1, scaleY: 1 })
	})

	it('holds a vertical drag on the y-axis', () => {
		expect(restrictToVerticalAxis(args)).toEqual({ x: 0, y: 80, scaleX: 1, scaleY: 1 })
	})
})
