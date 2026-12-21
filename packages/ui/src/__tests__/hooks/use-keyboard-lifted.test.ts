import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as announcer from '../../core/announcer'
import { useKeyboardLifted } from '../../hooks/use-keyboard-lifted'

describe('useKeyboardLifted', () => {
	it('refocuses the item in the commit of the next order', () => {
		const focus = vi.fn()

		const start = ['a', 'b']

		const { result, rerender } = renderHook(({ order }) => useKeyboardLifted(focus, true, order), {
			initialProps: { order: start },
		})

		act(() => result.current.refocus('a'))

		// A commit with the same order, as of a pending transition, does not focus.
		rerender({ order: start })

		expect(focus).toHaveBeenCalledTimes(0)

		rerender({ order: ['b', 'a'] })

		expect(focus.mock.calls).toEqual([['a']])

		// The refocus ends with its commit.
		rerender({ order: ['a', 'b'] })

		expect(focus).toHaveBeenCalledTimes(1)
	})

	// A move and a move back give the first order again, as the key of a list does.
	it('refocuses the item when the order goes back to an earlier one', () => {
		const focus = vi.fn()

		const { result, rerender } = renderHook(({ order }) => useKeyboardLifted(focus, true, order), {
			initialProps: { order: 'a,b' },
		})

		act(() => result.current.refocus('a'))

		rerender({ order: 'b,a' })

		act(() => result.current.refocus('a'))

		rerender({ order: 'a,b' })

		expect(focus.mock.calls).toEqual([['a'], ['a']])
	})

	it('replaces a pending refocus with a later one', () => {
		const focus = vi.fn()

		const { result, rerender } = renderHook(({ order }) => useKeyboardLifted(focus, true, order), {
			initialProps: { order: 1 },
		})

		act(() => {
			result.current.refocus('a')

			result.current.refocus('b')
		})

		rerender({ order: 2 })

		expect(focus.mock.calls).toEqual([['b']])
	})

	// The consumer runs in the return, so its error must not leave the item lifted.
	it('ends the lift when the return of a cancel throws', () => {
		vi.spyOn(announcer, 'announce').mockImplementation(() => {})

		const { result } = renderHook(() => useKeyboardLifted<string>(vi.fn(), true, 1))

		act(() => {
			result.current.toggleLift('a', () => 'A', 'origin')

			result.current.markMoved()
		})

		act(() => {
			expect(() =>
				result.current.cancel(
					'a',
					() => 'A',
					() => {
						throw new Error('refused')
					},
				),
			).toThrow('refused')
		})

		expect(result.current.liftedId).toBeNull()
	})

	// The removed item leaves with the focus, and React sends no blur in a commit.
	it('ends the lift when the next order holds no lifted item', () => {
		const onEnd = vi.fn()

		const { result, rerender } = renderHook(
			({ order }) =>
				useKeyboardLifted(vi.fn(), true, order.join(), { onEnd }, (id) => order.includes(id)),
			{ initialProps: { order: ['a', 'b'] } },
		)

		act(() => result.current.setLiftedId('a'))

		// A new order that still holds the item keeps the lift.
		rerender({ order: ['b', 'a'] })

		expect(result.current.liftedId).toBe('a')

		rerender({ order: ['b'] })

		expect(result.current.liftedId).toBeNull()

		expect(result.current.readLifted()).toBeNull()

		expect(onEnd.mock.calls).toEqual([['a']])
	})

	it('ends the lift and a pending refocus on blur', () => {
		const focus = vi.fn()

		const { result, rerender } = renderHook(({ order }) => useKeyboardLifted(focus, true, order), {
			initialProps: { order: 1 },
		})

		act(() => {
			result.current.setLiftedId('a')

			result.current.refocus('a')
		})

		act(() => result.current.onBlur())

		expect(result.current.liftedId).toBeNull()

		// A late commit does not take the focus back from where the user went.
		rerender({ order: 2 })

		expect(focus).not.toHaveBeenCalled()
	})

	it('drops a refocus that no commit took at the next key', () => {
		const focus = vi.fn()

		const { result, rerender } = renderHook(({ order }) => useKeyboardLifted(focus, true, order), {
			initialProps: { order: 1 },
		})

		act(() => {
			result.current.setLiftedId('a')

			result.current.refocus('a')
		})

		act(() => result.current.endRefocus())

		expect(result.current.liftedId).toBe('a')

		rerender({ order: 2 })

		expect(focus).not.toHaveBeenCalled()
	})

	it('lifts and drops through toggleLift and announces each', () => {
		const announce = vi.spyOn(announcer, 'announce').mockImplementation(() => {})

		const { result } = renderHook(() => useKeyboardLifted(vi.fn(), true, null))

		act(() => result.current.toggleLift('a', () => 'Alpha, position 1 of 2'))

		expect(result.current.liftedId).toBe('a')

		act(() => result.current.toggleLift('a', () => 'Alpha, position 1 of 2'))

		expect(result.current.liftedId).toBeNull()

		expect(announce.mock.calls.map(([message]) => message)).toEqual([
			'Picked up Alpha, position 1 of 2. Use the arrow keys to move it, then press Space or Enter to drop it, or Escape to put it back.',
			'Dropped Alpha, position 1 of 2.',
		])
	})

	it('does not end and start again a lift that a write of the same id repeats', () => {
		const onStart = vi.fn()

		const onEnd = vi.fn()

		const { result } = renderHook(() => useKeyboardLifted(vi.fn(), true, null, { onStart, onEnd }))

		act(() => result.current.setLiftedId('a'))

		act(() => result.current.setLiftedId('a'))

		expect(onStart).toHaveBeenCalledOnce()

		expect(onEnd).not.toHaveBeenCalled()
	})

	it('reads a lift before its commit', () => {
		vi.spyOn(announcer, 'announce').mockImplementation(() => {})

		const { result } = renderHook(() => useKeyboardLifted(vi.fn(), true, null))

		const seen: (string | null)[] = []

		act(() => {
			result.current.toggleLift('a', () => 'Alpha')

			seen.push(result.current.readLifted())

			result.current.toggleLift('a', () => 'Alpha')

			seen.push(result.current.readLifted())
		})

		expect(seen).toEqual(['a', null])
	})

	it('drops the lift on blur', () => {
		const { result } = renderHook(() => useKeyboardLifted(vi.fn(), true, null))

		act(() => result.current.setLiftedId('a'))

		act(() => result.current.onBlur())

		expect(result.current.liftedId).toBeNull()

		expect(result.current.readLifted()).toBeNull()
	})
})
