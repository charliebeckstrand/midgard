import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Activity, createElement, useLayoutEffect } from 'react'
import { describe, expect, vi } from 'vitest'
import { useTimeout } from '../../hooks/use-timeout'
import { MAX_TIMEOUT } from '../../utilities/time-units'
import { it, onFakeClock } from '../helpers/fake-clock'

describe('useTimeout', () => {
	onFakeClock()

	it('fires the callback once after the delay', async ({ clock }) => {
		const callback = vi.fn()

		const { result } = renderHook(() => useTimeout())

		act(() => result.current.set(callback, 100))

		expect(result.current.pending()).toBe(true)

		await clock.advance(100)

		expect(callback).toHaveBeenCalledTimes(1)

		expect(result.current.pending()).toBe(false)
	})

	it('replaces a pending timer with a later one', async ({ clock }) => {
		const first = vi.fn()

		const second = vi.fn()

		const { result } = renderHook(() => useTimeout())

		act(() => {
			result.current.set(first, 100)

			result.current.set(second, 100)
		})

		await clock.advance(100)

		expect(first).not.toHaveBeenCalled()

		expect(second).toHaveBeenCalledTimes(1)
	})

	it('caps a delay inside the 32-bit signed timer range', () => {
		expect(MAX_TIMEOUT).toBe(2 ** 31 - 1)
	})

	it.for([Number.POSITIVE_INFINITY, 2 ** 31, 2 ** 32])(
		'holds a delay of %d until the platform limit, not to the next tick',
		async (ms, { clock }) => {
			const callback = vi.fn()

			const { result } = renderHook(() => useTimeout())

			act(() => result.current.set(callback, ms))

			await clock.advance(MAX_TIMEOUT - 1)

			expect(callback).not.toHaveBeenCalled()

			await clock.advance(1)

			expect(callback).toHaveBeenCalledTimes(1)
		},
	)

	it('reads as settled inside its own callback', async ({ clock }) => {
		const { result } = renderHook(() => useTimeout())

		let pendingInside: boolean | undefined

		act(() => result.current.set(() => (pendingInside = result.current.pending()), 10))

		await clock.advance(10)

		expect(pendingInside).toBe(false)
	})

	it('clears a pending timer', async ({ clock }) => {
		const callback = vi.fn()

		const { result } = renderHook(() => useTimeout())

		act(() => result.current.set(callback, 100))

		act(() => result.current.clear())

		await clock.advance(100)

		expect(callback).not.toHaveBeenCalled()

		expect(result.current.pending()).toBe(false)
	})

	it('clears a pending timer on unmount', async ({ clock }) => {
		const callback = vi.fn()

		const { result, unmount } = renderHook(() => useTimeout())

		act(() => result.current.set(callback, 100))

		unmount()

		await clock.advance(100)

		expect(callback).not.toHaveBeenCalled()
	})

	// React runs the cleanup of a parent before the cleanups of its children, so
	// a child can call `set` from its cleanup after the timer cleared.
	it('starts no timer from a call after unmount', async ({ clock }) => {
		const callback = vi.fn()

		const { result, unmount } = renderHook(() => useTimeout())

		unmount()

		act(() => result.current.set(callback, 100))

		await clock.advance(100)

		expect(callback).not.toHaveBeenCalled()
	})

	// Strict Mode runs the layout effects again before the passive effects, as
	// an `<Activity>` that shows its content again does.
	it('starts a timer from a layout effect that runs again in Strict Mode', async ({ clock }) => {
		const callback = vi.fn()

		renderHook(
			() => {
				const timeout = useTimeout()

				useLayoutEffect(() => timeout.set(callback, 100), [timeout])
			},
			{ reactStrictMode: true },
		)

		await clock.advance(100)

		expect(callback).toHaveBeenCalledTimes(1)
	})

	it('starts a timer again after a remount in Strict Mode', async ({ clock }) => {
		const callback = vi.fn()

		const { result } = renderHook(() => useTimeout(), { reactStrictMode: true })

		act(() => result.current.set(callback, 100))

		await clock.advance(100)

		expect(callback).toHaveBeenCalledTimes(1)
	})

	// A hidden `<Activity>` runs the effect cleanup, and keeps the component.
	function renderInActivity() {
		let mode: 'hidden' | 'visible' = 'visible'

		const wrapper = ({ children }: { children: ReactNode }) =>
			createElement(Activity, { mode, children })

		const view = renderHook(() => useTimeout(), { wrapper })

		const show = (next: typeof mode) => {
			mode = next

			view.rerender()
		}

		return { result: view.result, show }
	}

	it('holds a timer that is set while hidden as pending until the component shows', async ({
		clock,
	}) => {
		const callback = vi.fn()

		const { result, show } = renderInActivity()

		show('hidden')

		act(() => result.current.set(callback, 100))

		expect(result.current.pending()).toBe(true)

		await clock.advance(100)

		expect(callback).not.toHaveBeenCalled()

		show('visible')

		await clock.advance(100)

		expect(callback).toHaveBeenCalledOnce()
	})

	it('clears a timer that waits while hidden', async ({ clock }) => {
		const callback = vi.fn()

		const { result, show } = renderInActivity()

		show('hidden')

		act(() => result.current.set(callback, 100))

		act(() => result.current.clear())

		expect(result.current.pending()).toBe(false)

		show('visible')

		await clock.advance(100)

		expect(callback).not.toHaveBeenCalled()
	})

	it('keeps its identity across renders', () => {
		const { result, rerender } = renderHook(() => useTimeout())

		const first = result.current

		rerender()

		expect(result.current).toBe(first)
	})
})
