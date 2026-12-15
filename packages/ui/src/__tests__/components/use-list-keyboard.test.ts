import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, vi } from 'vitest'
import { useListKeyboard } from '../../components/list/use-list-keyboard'
import { attach, makeKeyEvent } from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'

const containerRef = { current: document.body }

type Item = { id: string }

function makeItems(ids: string[]): Item[] {
	return ids.map((id) => ({ id }))
}

function mountListDom(ids: string[]): HTMLElement[] {
	return ids.map((id) => {
		const el = document.createElement('button')

		el.setAttribute('data-slot', 'list-item')

		el.setAttribute('data-item-id', id)

		el.tabIndex = 0

		return attach(el)
	})
}

function setup(
	options: {
		ids?: string[]
		orientation?: 'vertical' | 'horizontal'
		onReorder?: (next: Item[]) => void
	} = {},
) {
	const { result } = renderHook(() =>
		useListKeyboard({
			containerRef,
			items: makeItems(options.ids ?? ['a', 'b', 'c']),
			getKey: (i) => i.id,
			orientation: options.orientation ?? 'vertical',
			onReorder: options.onReorder,
			enabled: true,
		}),
	)

	/** Sends one key to an item, inside `act`. */
	const press = (id: string, event: ReturnType<typeof makeKeyEvent>) => {
		act(() => result.current.onItemKeyDown(id, event))
	}

	return { result, press }
}

describe('useListKeyboard', () => {
	describe('lift state (Space)', () => {
		it('Space lifts an item; second Space drops it', () => {
			const { result, press } = setup()

			expect(result.current.liftedId).toBeNull()

			const lift = makeKeyEvent(' ')

			press('b', lift)

			expect(result.current.liftedId).toBe('b')

			expect(lift.preventDefault).toHaveBeenCalled()

			press('b', makeKeyEvent(' '))

			expect(result.current.liftedId).toBeNull()
		})

		it.each(['Escape', 'Enter'])('%s drops the lifted item', (key) => {
			const { result, press } = setup()

			press('a', makeKeyEvent(' '))

			press('a', makeKeyEvent(key))

			expect(result.current.liftedId).toBeNull()
		})
	})

	describe('focus navigation when not lifted', () => {
		it.each<[string, 'vertical' | 'horizontal', string, string, number]>([
			[
				'ArrowDown focuses the next neighbor in vertical orientation',
				'vertical',
				'a',
				'ArrowDown',
				1,
			],
			[
				'ArrowUp focuses the previous neighbor in vertical orientation',
				'vertical',
				'b',
				'ArrowUp',
				0,
			],
			[
				'ArrowRight focuses the next neighbor in horizontal orientation',
				'horizontal',
				'a',
				'ArrowRight',
				1,
			],
			['Home focuses the first item', 'vertical', 'c', 'Home', 0],
			['End focuses the last item', 'vertical', 'a', 'End', 2],
		])('%s', (_name, orientation, from, key, expected) => {
			const nodes = mountListDom(['a', 'b', 'c'])

			const { press } = setup({ orientation })

			const event = makeKeyEvent(key)

			press(from, event)

			expect(document.activeElement).toBe(nodes[expected])

			expect(event.preventDefault).toHaveBeenCalled()
		})

		it('does not preventDefault when there is no neighbor in the requested direction', () => {
			mountListDom(['a', 'b', 'c'])

			const { press } = setup()

			const event = makeKeyEvent('ArrowUp')

			press('a', event)

			expect(event.preventDefault).not.toHaveBeenCalled()
		})
	})

	describe('reorder when lifted', () => {
		onFakeClock()

		it('ArrowDown moves the lifted item forward and calls onReorder', () => {
			const onReorder = vi.fn()

			const { press } = setup({ onReorder })

			press('a', makeKeyEvent(' '))

			const move = makeKeyEvent('ArrowDown')

			press('a', move)

			expect(move.preventDefault).toHaveBeenCalled()

			expect(onReorder).toHaveBeenCalledExactlyOnceWith(makeItems(['b', 'a', 'c']), {
				key: 'a',
				from: 0,
				to: 1,
			})
		})

		it('ArrowUp moves the lifted item backward', () => {
			const onReorder = vi.fn()

			const { press } = setup({ onReorder })

			press('c', makeKeyEvent(' '))

			press('c', makeKeyEvent('ArrowUp'))

			expect(onReorder.mock.calls[0]?.[0].map((i: Item) => i.id)).toEqual(['a', 'c', 'b'])
		})

		it('does not move past the start or end', () => {
			const onReorder = vi.fn()

			const { press } = setup({ onReorder })

			press('a', makeKeyEvent(' '))

			press('a', makeKeyEvent('ArrowUp'))

			expect(onReorder).not.toHaveBeenCalled()
		})

		it('does not move when onReorder is not provided', () => {
			const { result, press } = setup()

			press('a', makeKeyEvent(' '))

			press('a', makeKeyEvent('ArrowDown'))

			// preventDefault still fires (the switch case unconditionally prevents),
			// but no reorder side effect is observable.
			expect(result.current.liftedId).toBe('a')
		})
	})

	describe('a lift in one tick', () => {
		onFakeClock()

		it('carries the item that a Space in the same tick lifted', () => {
			const onReorder = vi.fn()

			const { result } = setup({ onReorder })

			act(() => {
				result.current.onItemKeyDown('a', makeKeyEvent(' '))

				result.current.onItemKeyDown('a', makeKeyEvent('ArrowDown'))
			})

			expect(onReorder.mock.calls[0]?.[0].map((i: Item) => i.id)).toEqual(['b', 'a', 'c'])
		})
	})

	describe('focus after a move', () => {
		onFakeClock()

		// A key function from outside render keeps its identity, so only the
		// order of the items says that the commit moved the item.
		const getKey = (item: Item) => item.id

		it('focuses the moved item when the consumer keeps one key function', () => {
			const nodes = mountListDom(['a', 'b', 'c'])

			const { result } = renderHook(() => {
				const [items, setItems] = useState(() => makeItems(['a', 'b', 'c']))

				return useListKeyboard({
					containerRef,
					items,
					getKey,
					orientation: 'vertical',
					onReorder: setItems,
					enabled: true,
				})
			})

			act(() => result.current.onItemKeyDown('a', makeKeyEvent(' ')))

			nodes[2]?.focus()

			act(() => result.current.onItemKeyDown('a', makeKeyEvent('ArrowDown')))

			expect(document.activeElement).toBe(nodes[0])
		})
	})

	describe('modifier keys', () => {
		it('ignores Space when shiftKey is held', () => {
			const { result, press } = setup()

			press('a', makeKeyEvent(' ', { shiftKey: true }))

			expect(result.current.liftedId).toBeNull()
		})

		it('ignores ArrowDown when ctrlKey is held', () => {
			mountListDom(['a', 'b', 'c'])

			const { press } = setup()

			const event = makeKeyEvent('ArrowDown', { ctrlKey: true })

			press('a', event)

			expect(event.preventDefault).not.toHaveBeenCalled()
		})
	})

	describe('unknown item ids', () => {
		it('does not preventDefault when ArrowDown targets an unknown id', () => {
			const { press } = setup({ ids: ['a', 'b'] })

			const event = makeKeyEvent('ArrowDown')

			press('ghost', event)

			expect(event.preventDefault).not.toHaveBeenCalled()
		})

		it('skips reorder when the lifted id is unknown', () => {
			const onReorder = vi.fn()

			const { press } = setup({ onReorder })

			press('ghost', makeKeyEvent(' '))

			press('ghost', makeKeyEvent('ArrowDown'))

			expect(onReorder).not.toHaveBeenCalled()
		})
	})

	describe('onItemBlur', () => {
		it('drops the lifted item when focus leaves outside a reorder', () => {
			const { result, press } = setup()

			press('a', makeKeyEvent(' '))

			expect(result.current.liftedId).toBe('a')

			act(() => {
				result.current.onItemBlur()
			})

			expect(result.current.liftedId).toBeNull()
		})
	})
})
