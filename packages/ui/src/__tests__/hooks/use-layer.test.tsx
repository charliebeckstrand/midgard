import { act, render, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useLayer } from '../../hooks/use-layer'
import { subscribeOverlaySignal } from '../../utilities/layer-stack'
import { attach } from '../helpers'

function Layer({
	name,
	open,
	onDismiss,
	children,
}: {
	name: string
	open: boolean
	onDismiss: (name: string) => void
	children?: ReactNode
}) {
	useLayer({ open, onEscape: () => onDismiss(name) })

	return <>{children}</>
}

function pressEscape(init: KeyboardEventInit = {}) {
	act(() => {
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', ...init }))
	})
}

describe('useLayer', () => {
	it('stacks a child over its parent when both open in one commit', () => {
		const onDismiss = vi.fn()

		render(
			<Layer name="parent" open onDismiss={onDismiss}>
				<Layer name="child" open onDismiss={onDismiss} />
			</Layer>,
		)

		pressEscape()

		expect(onDismiss.mock.calls).toEqual([['child']])
	})

	it('stacks a child over its parent when both open in one update', () => {
		const onDismiss = vi.fn()

		const tree = (open: boolean) => (
			<Layer name="parent" open={open} onDismiss={onDismiss}>
				<Layer name="child" open={open} onDismiss={onDismiss} />
			</Layer>
		)

		const { rerender } = render(tree(false))

		rerender(tree(true))

		pressEscape()

		expect(onDismiss.mock.calls).toEqual([['child']])
	})

	it('stacks a layer that opens later over one that opened earlier', () => {
		const onDismiss = vi.fn()

		const tree = (second: boolean) => (
			<>
				<Layer name="late" open={second} onDismiss={onDismiss} />
				<Layer name="early" open onDismiss={onDismiss} />
			</>
		)

		const { rerender } = render(tree(false))

		rerender(tree(true))

		pressEscape()

		expect(onDismiss.mock.calls).toEqual([['late']])
	})

	it('gives the top back to the parent once the child closes', () => {
		const onDismiss = vi.fn()

		const tree = (child: boolean) => (
			<Layer name="parent" open onDismiss={onDismiss}>
				<Layer name="child" open={child} onDismiss={onDismiss} />
			</Layer>
		)

		const { rerender } = render(tree(true))

		rerender(tree(false))

		pressEscape()

		expect(onDismiss.mock.calls).toEqual([['parent']])
	})

	// A layer that opens again takes a new place in the stack, over each layer
	// that opened while it was closed.
	it('stacks a layer that opens again over one that opened while it was closed', () => {
		const onDismiss = vi.fn()

		const tree = (first: boolean, second: boolean) => (
			<>
				<Layer name="first" open={first} onDismiss={onDismiss} />
				<Layer name="second" open={second} onDismiss={onDismiss} />
			</>
		)

		const { rerender } = render(tree(true, false))

		rerender(tree(false, false))

		rerender(tree(false, true))

		rerender(tree(true, true))

		pressEscape()

		expect(onDismiss.mock.calls).toEqual([['first']])
	})

	it('takes no Escape while it is turned off', () => {
		const onEscape = vi.fn()

		renderHook(() => useLayer({ open: true, enabled: false, onEscape }))

		pressEscape()

		expect(onEscape).not.toHaveBeenCalled()
	})

	// An IME uses Escape to cancel a composition. The key belongs to the textbox,
	// so no surface closes on it. The key that starts a composition reports
	// `keyCode` 229 before `isComposing` becomes true, so both signals count.
	it.each<[string, KeyboardEventInit]>([
		['isComposing', { isComposing: true }],
		['keyCode 229', { keyCode: 229 }],
	])('ignores an Escape that an IME composes (%s)', (_, init) => {
		const onDismiss = vi.fn()

		render(<Layer name="dialog" open onDismiss={onDismiss} />)

		pressEscape(init)

		expect(onDismiss).not.toHaveBeenCalled()

		pressEscape()

		expect(onDismiss.mock.calls).toEqual([['dialog']])
	})
})

describe('useLayer outside press', () => {
	function pointerDown() {
		act(() => {
			document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
		})
	}

	it('reaches the latest callback without registering again', () => {
		const element = attach(document.createElement('div'))

		const first = vi.fn()

		const second = vi.fn()

		const { rerender } = renderHook(
			({ onOutsidePress }: { onOutsidePress: () => void }) =>
				useLayer({ open: true, onEscape: () => {}, node: () => element, onOutsidePress }),
			{ initialProps: { onOutsidePress: first } },
		)

		rerender({ onOutsidePress: second })

		pointerDown()

		expect(first).not.toHaveBeenCalled()

		expect(second).toHaveBeenCalledOnce()
	})

	it('does not close a surface with no outside press, and lets the press go on', () => {
		const sheet = vi.fn()

		const sheetElement = attach(document.createElement('div'))

		const modalElement = attach(document.createElement('div'))

		renderHook(() =>
			useLayer({
				open: true,
				onEscape: () => {},
				node: () => sheetElement,
				onOutsidePress: sheet,
			}),
		)

		renderHook(() => useLayer({ open: true, onEscape: () => {}, node: () => modalElement }))

		pointerDown()

		expect(sheet).toHaveBeenCalledOnce()
	})

	it('reports whether a press goes to the surface', () => {
		const element = attach(document.createElement('div'))

		const { result: below } = renderHook(() =>
			useLayer({ open: true, onEscape: () => {}, node: () => element, modal: true }),
		)

		// A press in the element of the modal surface.
		const press = () => {
			const event = new PointerEvent('pointerdown', { bubbles: true })

			act(() => {
				element.dispatchEvent(event)
			})

			return event
		}

		expect(below.current(press())).toBe(true)

		const { result: above, unmount } = renderHook(() =>
			useLayer({
				open: true,
				onEscape: () => {},
				node: () => attach(document.createElement('div')),
				onOutsidePress: () => {},
			}),
		)

		expect(below.current(press())).toBe(false)

		expect(above.current(press())).toBe(true)

		unmount()

		expect(below.current(press())).toBe(true)
	})

	it('takes no press while it is closed, also after it was open', () => {
		const element = attach(document.createElement('div'))

		const press = () => {
			const event = new PointerEvent('pointerdown', { bubbles: true })

			act(() => {
				element.dispatchEvent(event)
			})

			return event
		}

		const { result, rerender } = renderHook(
			({ open }) => useLayer({ open, onEscape: () => {}, node: () => element, modal: true }),
			{ initialProps: { open: false } },
		)

		expect(result.current(press())).toBe(false)

		rerender({ open: true })

		rerender({ open: false })

		expect(result.current(press())).toBe(false)
	})
})

describe('useLayer overlay signal', () => {
	it('sends the signal for a surface with a node, and not for a layer with none', () => {
		const listener = vi.fn(() => undefined)

		const unsubscribe = subscribeOverlaySignal(listener)

		const bare = renderHook(() => useLayer({ open: true, onEscape: () => {} }))

		expect(listener).not.toHaveBeenCalled()

		const surface = renderHook(() =>
			useLayer({ open: true, onEscape: () => {}, node: () => document.body }),
		)

		expect(listener).toHaveBeenCalledOnce()

		surface.unmount()

		bare.unmount()

		unsubscribe()
	})
})
