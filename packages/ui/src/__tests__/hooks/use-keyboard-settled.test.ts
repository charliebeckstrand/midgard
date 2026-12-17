import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useKeyboardSettled } from '../../hooks/use-keyboard-settled'
import { __resetLastInput } from '../../utilities/last-input'

/** Gives the page a last input: a press of the pointer type, or a key. */
function press(input: 'touch' | 'pen' | 'mouse' | 'key') {
	if (input === 'key') {
		fireEvent.keyDown(document.body, { key: 'Tab' })

		return
	}

	fireEvent.pointerDown(document.body, { pointerType: input })

	fireEvent.pointerUp(document.body, { pointerType: input })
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
			input: 'touch',
			touchScreen: true,
		},
		{
			name: 'fires callback immediately on a device with no touch screen',
			viewport: 1,
			input: 'touch',
			touchScreen: false,
		},
		{
			name: 'fires callback immediately after a mouse press on a touch screen',
			viewport: 1,
			input: 'mouse',
			touchScreen: true,
		},
		{
			name: 'fires callback immediately after a key on a touch screen',
			viewport: 1,
			input: 'key',
			touchScreen: true,
		},
		{
			name: 'fires callback immediately when the keyboard is already visible',
			viewport: 0.5,
			input: 'touch',
			touchScreen: true,
		},
	] as const)('$name', ({ viewport, input, touchScreen }) => {
		vi.stubGlobal(
			'visualViewport',
			viewport === null ? null : { height: window.innerHeight * viewport },
		)

		// jsdom puts its own `ontouchstart` on the window, so a device with no touch
		// screen needs a delete. `vi.stubGlobal` cannot remove a key.
		if (touchScreen) vi.stubGlobal('ontouchstart', null)
		else if ('ontouchstart' in window) Reflect.deleteProperty(window, 'ontouchstart')

		press(input)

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

		vi.stubGlobal('ontouchstart', null)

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

	it('waits after a pen press, which can bring up the keyboard', () => {
		vi.stubGlobal('visualViewport', { height: window.innerHeight })

		vi.stubGlobal('ontouchstart', null)

		press('pen')

		stubFrames()

		const { result } = renderHook(() => useKeyboardSettled())

		const callback = vi.fn()

		result.current.schedule(callback)

		expect(callback).not.toHaveBeenCalled()
	})

	it('fires once a viewport that grows has settled', () => {
		const viewport = { height: window.innerHeight }

		vi.stubGlobal('visualViewport', viewport)

		vi.stubGlobal('ontouchstart', null)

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

		vi.stubGlobal('ontouchstart', null)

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

		vi.stubGlobal('ontouchstart', null)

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

		vi.stubGlobal('ontouchstart', null)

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

		vi.stubGlobal('ontouchstart', null)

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

		vi.stubGlobal('ontouchstart', null)

		press('touch')

		const { cancel } = stubFrames(7)

		const { result } = renderHook(() => useKeyboardSettled())

		result.current.schedule(vi.fn())

		result.current.cancel()

		expect(cancel).toHaveBeenCalledWith(7)
	})

	it('cancels any pending rAF on unmount', () => {
		vi.stubGlobal('visualViewport', { height: window.innerHeight })

		vi.stubGlobal('ontouchstart', null)

		press('touch')

		const { cancel } = stubFrames(42)

		const { result, unmount } = renderHook(() => useKeyboardSettled())

		result.current.schedule(vi.fn())

		unmount()

		expect(cancel).toHaveBeenCalledWith(42)
	})
})
