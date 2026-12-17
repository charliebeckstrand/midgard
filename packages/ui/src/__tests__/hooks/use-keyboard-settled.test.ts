import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useKeyboardSettled } from '../../hooks/use-keyboard-settled'
import { __resetLastInput } from '../../utilities/last-input'

/** Gives the page a last input of the pointer type: a tap, or a mouse press. */
function press(pointerType: 'touch' | 'mouse') {
	fireEvent.pointerDown(document.body, { pointerType })

	fireEvent.pointerUp(document.body, { pointerType })
}

afterEach(() => {
	__resetLastInput()
})

/**
 * Stubs the frame pair. Each request gives `handle` and keeps its callback,
 * `run(n)` calls the newest callback `n` times, and `drop()` forgets it.
 */
function stubFrames(handle = 1) {
	let pending: FrameRequestCallback | null = null

	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((next) => {
		pending = next

		return handle
	})

	const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

	return {
		run(n: number) {
			for (let i = 0; i < n; i++) (pending as FrameRequestCallback | null)?.(0)
		},
		/** Forgets the pending callback, as a real cancel does. */
		drop() {
			pending = null
		},
		cancel,
	}
}

describe('useKeyboardSettled', () => {
	it.for([
		{
			name: 'fires callback immediately when visualViewport is not available',
			viewport: null,
			touch: false,
		},
		{
			name: 'fires callback immediately after a mouse press even when visualViewport is present',
			viewport: 1,
			touch: false,
		},
		{
			name: 'fires callback immediately when the keyboard is already visible',
			viewport: 0.5,
			touch: true,
		},
	])('$name', ({ viewport, touch }) => {
		vi.stubGlobal(
			'visualViewport',
			viewport === null ? null : { height: window.innerHeight * viewport },
		)

		press(touch ? 'touch' : 'mouse')

		const { result } = renderHook(() => useKeyboardSettled())

		const callback = vi.fn()

		result.current.schedule(callback)

		expect(callback).toHaveBeenCalledOnce()
	})

	it('returns a stable function reference across re-renders', () => {
		const { result, rerender } = renderHook(() => useKeyboardSettled())

		const first = result.current

		rerender()

		expect(result.current).toBe(first)

		expect(result.current.schedule).toBe(first.schedule)
	})

	it('polls via rAF and fires once the viewport has settled', () => {
		const viewport = { height: window.innerHeight }

		vi.stubGlobal('visualViewport', viewport)

		press('touch')

		const frames = stubFrames()

		const { result } = renderHook(() => useKeyboardSettled())

		const callback = vi.fn()

		result.current.schedule(callback)

		expect(callback).not.toHaveBeenCalled()

		// Keyboard appears, then six stable frames satisfy the 5-frame threshold.
		viewport.height = Math.floor(window.innerHeight * 0.5)

		frames.run(6)

		expect(callback).toHaveBeenCalledOnce()
	})

	it('fires once a viewport that grows has settled', () => {
		const viewport = { height: window.innerHeight }

		vi.stubGlobal('visualViewport', viewport)

		press('touch')

		const frames = stubFrames()

		const { result } = renderHook(() => useKeyboardSettled())

		const callback = vi.fn()

		result.current.schedule(callback)

		viewport.height = window.innerHeight + 100

		frames.run(6)

		expect(callback).toHaveBeenCalledOnce()
	})

	it('bails out and fires after 60 frames even if the viewport never changes', () => {
		vi.stubGlobal('visualViewport', { height: window.innerHeight })

		press('touch')

		const frames = stubFrames()

		const { result } = renderHook(() => useKeyboardSettled())

		const callback = vi.fn()

		result.current.schedule(callback)

		frames.run(60)

		expect(callback).toHaveBeenCalledOnce()
	})

	it('cancels a pending rAF when invoked a second time', () => {
		vi.stubGlobal('visualViewport', { height: window.innerHeight })

		press('touch')

		const { cancel } = stubFrames(99)

		const { result } = renderHook(() => useKeyboardSettled())

		result.current.schedule(vi.fn())

		result.current.schedule(vi.fn())

		expect(cancel).toHaveBeenCalledWith(99)
	})

	// The keyboard can open fully between two calls, so the second fires at once.
	it('drops a pending callback when a later call fires at once', () => {
		const viewport = { height: window.innerHeight }

		vi.stubGlobal('visualViewport', viewport)

		press('touch')

		const frames = stubFrames(7)

		frames.cancel.mockImplementation(() => frames.drop())

		const { result } = renderHook(() => useKeyboardSettled())

		const first = vi.fn()

		result.current.schedule(first)

		viewport.height = window.innerHeight / 2

		const second = vi.fn()

		result.current.schedule(second)

		frames.run(60)

		expect(second).toHaveBeenCalledOnce()

		expect(first).not.toHaveBeenCalled()
	})

	it('reports a callback that waits as pending until it fires', () => {
		const viewport = { height: window.innerHeight }

		vi.stubGlobal('visualViewport', viewport)

		press('touch')

		const frames = stubFrames()

		const { result } = renderHook(() => useKeyboardSettled())

		expect(result.current.pending()).toBe(false)

		result.current.schedule(vi.fn())

		expect(result.current.pending()).toBe(true)

		viewport.height = window.innerHeight / 2

		frames.run(6)

		expect(result.current.pending()).toBe(false)
	})

	it('cancels a pending rAF on cancel', () => {
		vi.stubGlobal('visualViewport', { height: window.innerHeight })

		press('touch')

		const { cancel } = stubFrames(7)

		const { result } = renderHook(() => useKeyboardSettled())

		result.current.schedule(vi.fn())

		result.current.cancel()

		expect(cancel).toHaveBeenCalledWith(7)
	})

	it('cancels any pending rAF on unmount', () => {
		vi.stubGlobal('visualViewport', { height: window.innerHeight })

		press('touch')

		const { cancel } = stubFrames(42)

		const { result, unmount } = renderHook(() => useKeyboardSettled())

		result.current.schedule(vi.fn())

		unmount()

		expect(cancel).toHaveBeenCalledWith(42)
	})
})
