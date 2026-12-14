import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useKeybindings } from '../../hooks/use-keybindings'
import { attach } from '../helpers'

// tinykeys requires a `code` property; always populate it.
function pressShiftA(target: EventTarget = window) {
	target.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'A', code: 'KeyA', shiftKey: true, bubbles: true }),
	)
}

describe('useKeybindings', () => {
	it('calls the handler when its binding matches', () => {
		const handler = vi.fn()

		renderHook(() => useKeybindings({ 'Shift+a': handler }))

		pressShiftA()

		expect(handler).toHaveBeenCalledOnce()
	})

	it('ignores keys that do not match any binding', () => {
		const handler = vi.fn()

		renderHook(() => useKeybindings({ 'Shift+a': handler }))

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }))

		expect(handler).not.toHaveBeenCalled()
	})

	it('reads the latest handler without resubscribing when the bindings reference changes', () => {
		const first = vi.fn()

		const second = vi.fn()

		const { rerender } = renderHook(
			({ handler }: { handler: () => void }) => useKeybindings({ 'Shift+a': handler }),
			{ initialProps: { handler: first } },
		)

		rerender({ handler: second })

		pressShiftA()

		expect(first).not.toHaveBeenCalled()

		expect(second).toHaveBeenCalledOnce()
	})

	it('does not fire when disabled', () => {
		const handler = vi.fn()

		renderHook(() => useKeybindings({ 'Shift+a': handler }, { enabled: false }))

		pressShiftA()

		expect(handler).not.toHaveBeenCalled()
	})

	it('re-subscribes when enabled flips from false to true', () => {
		const handler = vi.fn()

		const { rerender } = renderHook(
			({ enabled }: { enabled: boolean }) => useKeybindings({ 'Shift+a': handler }, { enabled }),
			{ initialProps: { enabled: false } },
		)

		rerender({ enabled: true })

		pressShiftA()

		expect(handler).toHaveBeenCalledOnce()
	})

	it('listens on a custom HTMLElement target', () => {
		const handler = vi.fn()

		const target = attach(document.createElement('div'))

		renderHook(() => useKeybindings({ 'Shift+a': handler }, { target }))

		pressShiftA(target)

		expect(handler).toHaveBeenCalledOnce()
	})

	it('moves the listener when the target changes', () => {
		const handler = vi.fn()

		const first = attach(document.createElement('div'))

		const second = attach(document.createElement('div'))

		const { rerender } = renderHook(
			({ target }: { target: HTMLElement }) => useKeybindings({ 'Shift+a': handler }, { target }),
			{ initialProps: { target: first } },
		)

		rerender({ target: second })

		pressShiftA(first)

		expect(handler).not.toHaveBeenCalled()

		pressShiftA(second)

		expect(handler).toHaveBeenCalledOnce()
	})

	it('forwards the ignore option', () => {
		const handler = vi.fn()

		renderHook(() => useKeybindings({ 'Shift+a': handler }, { ignore: () => true }))

		pressShiftA()

		expect(handler).not.toHaveBeenCalled()
	})

	it('skips a form field with no ignore, and follows a change of ignore', () => {
		const handler = vi.fn()

		const field = attach(document.createElement('input'))

		const { rerender } = renderHook(
			({ ignore }: { ignore?: () => boolean }) =>
				useKeybindings({ 'Shift+a': handler }, { ignore }),
			{ initialProps: {} },
		)

		pressShiftA(field)

		expect(handler).not.toHaveBeenCalled()

		rerender({ ignore: () => false })

		pressShiftA(field)

		expect(handler).toHaveBeenCalledOnce()

		rerender({})

		pressShiftA(field)

		expect(handler).toHaveBeenCalledOnce()
	})

	it('adds no keydown listener for an empty map', () => {
		const add = vi.spyOn(window, 'addEventListener')

		renderHook(() => useKeybindings({}))

		expect(add.mock.calls.filter(([type]) => type === 'keydown')).toEqual([])
	})

	it('is swallowed by a descendant that stops propagation, without capture', () => {
		const handler = vi.fn()

		const field = attach(document.createElement('div'))

		field.addEventListener('keydown', (event) => event.stopPropagation())

		renderHook(() => useKeybindings({ 'Shift+a': handler }))

		pressShiftA(field)

		expect(handler).not.toHaveBeenCalled()
	})

	// A descendant that handles the key and stops it cannot swallow a capture-phase
	// binding, which runs on the way down, before the descendant sees the event.
	it('fires ahead of a descendant that stops propagation, once capture turns on', () => {
		const handler = vi.fn()

		const field = attach(document.createElement('div'))

		field.addEventListener('keydown', (event) => event.stopPropagation())

		const { rerender } = renderHook(
			({ capture }) => useKeybindings({ 'Shift+a': handler }, { capture }),
			{ initialProps: { capture: false } },
		)

		rerender({ capture: true })

		pressShiftA(field)

		expect(handler).toHaveBeenCalledOnce()
	})

	it('removes the listener on unmount', () => {
		const handler = vi.fn()

		const { unmount } = renderHook(() => useKeybindings({ 'Shift+a': handler }))

		unmount()

		pressShiftA()

		expect(handler).not.toHaveBeenCalled()
	})
})
