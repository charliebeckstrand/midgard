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

	it('keeps the lift through a blur while a refocus is pending', () => {
		const { result, rerender } = renderHook(
			({ order }) => useKeyboardLifted(vi.fn(), true, order),
			{ initialProps: { order: 1 } },
		)

		act(() => {
			result.current.setLiftedId('a')

			result.current.refocus('a')
		})

		act(() => result.current.onBlur())

		expect(result.current.liftedId).toBe('a')

		rerender({ order: 2 })

		act(() => result.current.onBlur())

		expect(result.current.liftedId).toBeNull()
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

		act(() => {
			result.current.endRefocus()

			result.current.onBlur()
		})

		expect(result.current.liftedId).toBeNull()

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
