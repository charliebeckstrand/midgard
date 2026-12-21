import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useListKeyboard } from '../../components/list/use-list-keyboard'
import * as announcer from '../../core/announcer'
import type { KanbanColumnBase } from '../../modules/kanban/types'
import { useKanbanKeyboard } from '../../modules/kanban/use-kanban-keyboard'
import { makeKeyEvent } from '../helpers'

/**
 * Each step of a keyboard lift commits. Enter keeps the moves, and Escape puts
 * the item back where the lift started, as a pointer drag cancel does (APG
 * grabbed-element pattern). A lift with no move only drops.
 */

const containerRef = { current: document.body }

type Item = { id: string }

type Column = KanbanColumnBase<Item> & { id: string; items: Item[] }

/**
 * The order of the reports of a lift. Each `reorder` gives the key and the
 * indexes of its move, and `start` and `end` bracket the lift.
 */
function makeLog() {
	const log: string[] = []

	const bracket = {
		onStart: (id: string) => log.push(`start ${id}`),
		onEnd: (id: string) => log.push(`end ${id}`),
	}

	return { log, bracket }
}

/** A list that takes each reported order, as a controlled consumer does. */
function setupList() {
	const onReorder = vi.fn()

	const { log, bracket } = makeLog()

	const { result } = renderHook(() => {
		const [items, setItems] = useState<Item[]>([{ id: 'a' }, { id: 'b' }, { id: 'c' }])

		const keyboard = useListKeyboard({
			containerRef,
			items,
			getKey: (item) => item.id,
			orientation: 'vertical',
			onReorder: (next, detail) => {
				onReorder(
					next.map((item) => item.id),
					detail,
				)

				log.push(`reorder ${detail.key} ${detail.from}>${detail.to}`)

				setItems(next)
			},
			bracket,
			enabled: true,
		})

		return { ...keyboard, items, setItems }
	})

	const press = (id: string, key: string, repeat = false) => {
		const event = makeKeyEvent(key, { repeat })

		act(() => result.current.onItemKeyDown(id, event))

		return event
	}

	return { result, press, onReorder, log }
}

/** A board that takes each reported set of columns. */
function setupBoard() {
	const onReorder = vi.fn()

	const { log, bracket } = makeLog()

	const { result } = renderHook(() => {
		const [columns, setColumns] = useState<Column[]>([
			{ id: 'a', items: [{ id: 'a1' }, { id: 'a2' }] },
			{ id: 'b', items: [{ id: 'b1' }] },
		])

		const keyboard = useKanbanKeyboard<Item, Column>({
			containerRef,
			columns,
			getKey: (item) => item.id,
			onReorder: (next, detail) => {
				onReorder(
					next.map((column) => column.items.map((item) => item.id)),
					detail,
				)

				log.push(
					`reorder ${detail.key} ${detail.fromContainer}${detail.from}>${detail.toContainer}${detail.to}`,
				)

				setColumns(next)
			},
			bracket,
			enabled: true,
		})

		return { ...keyboard, columns, setColumns }
	})

	const press = (id: string, key: string, repeat = false) => {
		const event = makeKeyEvent(key, { repeat })

		act(() => result.current.onCardKeyDown(id, event))

		return event
	}

	return { result, press, onReorder, log }
}

/** The text of the last announcement, which each step of a lift makes assertive. */
function lastAnnouncement() {
	const [text, options] = vi.mocked(announcer.announce).mock.calls.at(-1) ?? []

	expect(options).toEqual({ assertive: true })

	return text
}

describe('Escape on a keyboard lift', () => {
	beforeEach(() => {
		vi.spyOn(announcer, 'announce').mockImplementation(() => {})
	})

	it('puts a list item back where the lift started, and announces the return', () => {
		const { result, press, onReorder } = setupList()

		press('a', ' ')

		press('a', 'ArrowDown')

		press('a', 'ArrowDown')

		expect(result.current.items.map((item) => item.id)).toEqual(['b', 'c', 'a'])

		press('a', 'Escape')

		expect(onReorder).toHaveBeenLastCalledWith(['a', 'b', 'c'], { key: 'a', from: 2, to: 0 })

		expect(result.current.liftedId).toBeNull()

		// The name comes from the DOM, which this case does not mount.
		expect(lastAnnouncement()).toMatch(/^Returned .*to position 1 of 3\.$/)
	})

	it('keeps the moves on Enter', () => {
		const { result, press, onReorder } = setupList()

		press('a', ' ')

		press('a', 'ArrowDown')

		press('a', 'Enter')

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(result.current.items.map((item) => item.id)).toEqual(['b', 'a', 'c'])
	})

	it('only drops a lift with no move, and reports nothing', () => {
		const { result, press, onReorder } = setupList()

		press('a', ' ')

		press('a', 'Escape')

		expect(onReorder).not.toHaveBeenCalled()

		expect(result.current.liftedId).toBeNull()
	})

	it('restores from the start of the last lift, not an earlier one', () => {
		const { result, press } = setupList()

		press('a', ' ')

		press('a', 'ArrowDown')

		press('a', 'Enter')

		press('a', ' ')

		press('a', 'ArrowDown')

		press('a', 'Escape')

		expect(result.current.items.map((item) => item.id)).toEqual(['b', 'a', 'c'])
	})

	it('puts a Kanban card back in its column, and announces the return', () => {
		const { result, press, onReorder } = setupBoard()

		press('a1', ' ')

		press('a1', 'ArrowRight')

		expect(result.current.columns.map((column) => column.items.map((item) => item.id))).toEqual([
			['a2'],
			['b1', 'a1'],
		])

		press('a1', 'Escape')

		expect(onReorder).toHaveBeenLastCalledWith([['a1', 'a2'], ['b1']], {
			key: 'a1',
			from: 1,
			to: 0,
			fromContainer: 'b',
			toContainer: 'a',
		})

		expect(result.current.liftedCardId).toBeNull()

		expect(lastAnnouncement()).toMatch(/^Returned .*to position 1 of 2/)
	})

	// The app can change the items during a lift, as live data does. Escape puts back
	// only the lifted item.
	it('keeps a list item that arrives during the lift', () => {
		const { result, press, onReorder } = setupList()

		press('a', ' ')

		press('a', 'ArrowDown')

		act(() => result.current.setItems((items) => [{ id: 'new' }, ...items]))

		press('a', 'Escape')

		expect(onReorder).toHaveBeenLastCalledWith(['new', 'a', 'b', 'c'], { key: 'a', from: 2, to: 1 })

		expect(lastAnnouncement()).toMatch(/^Returned .*to position 2 of 4\.$/)
	})

	it('keeps the cards that come and go during the lift', () => {
		const { result, press } = setupBoard()

		press('a1', ' ')

		press('a1', 'ArrowRight')

		act(() =>
			result.current.setColumns([
				{ id: 'a', items: [{ id: 'a2' }, { id: 'new' }] },
				{ id: 'b', items: [{ id: 'a1' }] },
			]),
		)

		press('a1', 'Escape')

		expect(result.current.columns.map((column) => column.items.map((item) => item.id))).toEqual([
			['a1', 'a2', 'new'],
			[],
		])

		expect(lastAnnouncement()).toMatch(/^Returned .*to position 1 of 3/)
	})

	it('drops a card whose first column left during the lift', () => {
		const { result, press, onReorder } = setupBoard()

		press('a1', ' ')

		press('a1', 'ArrowRight')

		act(() => result.current.setColumns((columns) => columns.slice(1)))

		press('a1', 'Escape')

		expect(onReorder).toHaveBeenCalledOnce()

		expect(result.current.liftedCardId).toBeNull()

		expect(lastAnnouncement()).toMatch(/^Dropped /)
	})

	it('keeps the Kanban moves on Enter', () => {
		const { result, press, onReorder } = setupBoard()

		press('a1', ' ')

		press('a1', 'ArrowRight')

		press('a1', 'Enter')

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(result.current.columns[1]?.items.map((item) => item.id)).toEqual(['b1', 'a1'])
	})
})

describe('The bracket of a keyboard lift', () => {
	beforeEach(() => {
		vi.spyOn(announcer, 'announce').mockImplementation(() => {})
	})

	it('starts with the lift and ends after the last move of a list item', () => {
		const { press, log } = setupList()

		press('a', ' ')

		press('a', 'ArrowDown')

		press('a', 'Enter')

		expect(log).toEqual(['start a', 'reorder a 0>1', 'end a'])
	})

	it('ends after the return of an Escape', () => {
		const { press, log } = setupList()

		press('a', ' ')

		press('a', 'ArrowDown')

		press('a', 'Escape')

		expect(log).toEqual(['start a', 'reorder a 0>1', 'reorder a 1>0', 'end a'])
	})

	it.each([
		['Space', (press: (id: string, key: string) => void) => press('a', ' ')],
		['Escape with no move', (press: (id: string, key: string) => void) => press('a', 'Escape')],
	])('ends a lift that %s drops', (_name, end) => {
		const { press, log } = setupList()

		press('a', ' ')

		end(press)

		expect(log).toEqual(['start a', 'end a'])
	})

	it('ends a lift on a blur', () => {
		const { result, press, log } = setupList()

		press('a', ' ')

		act(() => result.current.onItemBlur())

		expect(log).toEqual(['start a', 'end a'])
	})

	it('ends one lift before the lift of another item starts', () => {
		const { press, log } = setupList()

		press('a', ' ')

		press('b', ' ')

		expect(log).toEqual(['start a', 'end a', 'start b'])
	})

	// A held key repeats, and each repeat of Space would drop or lift the item again.
	it.each([
		['a list item', 'a', setupList],
		['a Kanban card', 'a1', setupBoard],
	])('ignores the repeats of a held key on %s', (_name, id, setup) => {
		const { press, log } = setup()

		press(id, ' ')

		press(id, ' ', true)

		press(id, ' ', true)

		// A repeat that keeps its default scrolls the page.
		expect(press(id, ' ', true).defaultPrevented).toBe(true)

		press(id, 'Enter')

		// A repeat that keeps its default clicks the item.
		expect(press(id, 'Enter', true).defaultPrevented).toBe(true)

		expect(log).toEqual([`start ${id}`, `end ${id}`])

		expect(announcer.announce).toHaveBeenCalledTimes(2)
	})

	it('reports the columns of each move of a Kanban card, and ends after the return', () => {
		const { press, log } = setupBoard()

		press('a1', ' ')

		press('a1', 'ArrowDown')

		press('a1', 'ArrowRight')

		press('a1', 'Escape')

		expect(log).toEqual([
			'start a1',
			'reorder a1 a0>a1',
			'reorder a1 a1>b1',
			'reorder a1 b1>a0',
			'end a1',
		])
	})
})
