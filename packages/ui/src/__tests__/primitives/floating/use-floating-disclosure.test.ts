import { act, render, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import { createElement, useLayoutEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { FloatingDisclosureOptions } from '../../../primitives/floating/use-floating-disclosure'
import { useFloatingDisclosure } from '../../../primitives/floating/use-floating-disclosure'
import { attach } from '../../helpers'
import { scrollbarPress } from '../../helpers/scrollbar-press'

describe('useFloatingDisclosure', () => {
	/**
	 * Renders the hook over an attached reference and floating node, and writes
	 * the two refs. `open` is a prop, so `rerender({ open })` closes the panel.
	 */
	function setup({
		open = true,
		onOpenChange = vi.fn(),
		returnFocusTo,
		gate,
	}: {
		open?: boolean
		onOpenChange?: (open: boolean, event?: Event, reason?: string) => void
		returnFocusTo?: RefObject<HTMLElement | null>
		gate?: FloatingDisclosureOptions['gate']
	} = {}) {
		const reference = attach(document.createElement('button'))

		const floating = attach(document.createElement('div'))

		const floatingChild = floating.appendChild(document.createElement('span'))

		const { result, rerender, unmount } = renderHook(
			({ open }: { open: boolean }) =>
				useFloatingDisclosure({
					placement: 'bottom-start',
					open,
					onOpenChange,
					returnFocusTo,
					gate,
				}),
			{ initialProps: { open } },
		)

		result.current.refs.domReference.current = reference

		result.current.refs.floating.current = floating

		return { result, onOpenChange, reference, floatingChild, rerender, unmount }
	}

	function dispatchPointerDown(target: Element, init: PointerEventInit = {}) {
		target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, ...init }))
	}

	/** Presses a node outside the reference and the floating node. */
	function pressOutside() {
		dispatchPointerDown(attach(document.createElement('div')))
	}

	it('returns the panel shape, the gated setters, and the interactions', () => {
		const { result } = renderHook(() =>
			useFloatingDisclosure({ placement: 'bottom-start', open: false }),
		)

		expect(result.current).toMatchObject({
			refs: expect.any(Object),
			floatingStyles: expect.any(Object),
			context: expect.any(Object),
			setOpen: expect.any(Function),
			close: expect.any(Function),
			dismiss: expect.any(Object),
			role: expect.any(Object),
		})
	})

	// The caller owns the open state. Each request reaches its `onOpenChange`
	// through the gate.
	describe('open-state requests', () => {
		it('forwards setOpen and close to the onOpenChange of the caller', () => {
			const { result, onOpenChange } = setup({ open: false })

			act(() => result.current.setOpen(true))

			expect(onOpenChange).toHaveBeenLastCalledWith(true)

			act(() => result.current.close())

			expect(onOpenChange).toHaveBeenLastCalledWith(false)
		})

		it('vetoes setOpen when the gate returns false', () => {
			const gate = vi.fn((next: boolean) => !next)

			const { result, onOpenChange } = setup({ open: false, gate })

			act(() => result.current.setOpen(true))

			expect(gate).toHaveBeenCalledWith(true, expect.any(Object), undefined)

			expect(onOpenChange).not.toHaveBeenCalled()

			act(() => result.current.close())

			expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
		})

		it('gives the gate the reason of a dismissal', () => {
			const gate = vi.fn(() => false)

			const { onOpenChange } = setup({ gate })

			pressOutside()

			expect(gate).toHaveBeenCalledExactlyOnceWith(false, expect.any(Object), 'outside-press')

			expect(onOpenChange).not.toHaveBeenCalled()
		})

		it('calls the newest onOpenChange of the caller', () => {
			const first = vi.fn()

			const second = vi.fn()

			const { result, rerender } = renderHook(
				({ onOpenChange }: { onOpenChange: (open: boolean) => void }) =>
					useFloatingDisclosure({ placement: 'bottom-start', open: false, onOpenChange }),
				{ initialProps: { onOpenChange: first } },
			)

			rerender({ onOpenChange: second })

			act(() => result.current.setOpen(true))

			expect(first).not.toHaveBeenCalled()

			expect(second).toHaveBeenCalledExactlyOnceWith(true)
		})

		it('gives setOpen to the newest gate of the caller', () => {
			const onOpenChange = vi.fn()

			const { result, rerender } = renderHook(
				({ gate }: { gate: FloatingDisclosureOptions['gate'] }) =>
					useFloatingDisclosure({ placement: 'bottom-start', open: false, onOpenChange, gate }),
				{ initialProps: { gate: (): boolean => true } },
			)

			rerender({ gate: () => false })

			act(() => result.current.setOpen(true))

			expect(onOpenChange).not.toHaveBeenCalled()
		})

		// A child runs its layout effects before the hook syncs its refs, so a
		// request from there in the commit of a new owner reaches the new owner.
		it('gives a request of the engine to the onOpenChange of the current render', () => {
			function Request({ request }: { request: (open: boolean) => void }) {
				useLayoutEffect(() => request(false))

				return null
			}

			function Owner({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
				const { context } = useFloatingDisclosure({
					placement: 'bottom-start',
					open: true,
					onOpenChange,
				})

				return createElement(Request, { request: context.onOpenChange })
			}

			const first = vi.fn()

			const second = vi.fn()

			const { rerender } = render(createElement(Owner, { onOpenChange: first }))

			first.mockClear()

			rerender(createElement(Owner, { onOpenChange: second }))

			expect(first).not.toHaveBeenCalled()

			expect(second).toHaveBeenCalledWith(false, undefined, undefined)
		})

		it('gives a request of the engine to the gate of the current render', () => {
			function Request({ request }: { request: (open: boolean) => void }) {
				useLayoutEffect(() => request(false))

				return null
			}

			function Owner({ gate }: { gate: FloatingDisclosureOptions['gate'] }) {
				const { context } = useFloatingDisclosure({
					placement: 'bottom-start',
					open: true,
					onOpenChange,
					gate,
				})

				return createElement(Request, { request: context.onOpenChange })
			}

			const onOpenChange = vi.fn()

			const { rerender } = render(createElement(Owner, { gate: () => true }))

			onOpenChange.mockClear()

			rerender(createElement(Owner, { gate: () => false }))

			expect(onOpenChange).not.toHaveBeenCalled()
		})
	})

	describe('outside-press dismissal', () => {
		it('fires onOpenChange(false) on a press outside the reference and floating elements', () => {
			const { onOpenChange } = setup()

			pressOutside()

			expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
				false,
				expect.any(PointerEvent),
				'outside-press',
			)
		})

		it('does not fire on a press inside the floating element', () => {
			const { onOpenChange, floatingChild } = setup()

			dispatchPointerDown(floatingChild)

			expect(onOpenChange).not.toHaveBeenCalled()
		})

		it('does not fire on a press inside the reference element', () => {
			const { onOpenChange, reference } = setup()

			dispatchPointerDown(reference)

			expect(onOpenChange).not.toHaveBeenCalled()
		})

		it('does not fire on a scrollbar press', () => {
			const { onOpenChange } = setup()

			const scroller = attach(document.createElement('div'))

			scroller.dispatchEvent(scrollbarPress(scroller))

			expect(onOpenChange).not.toHaveBeenCalled()
		})

		it('does not attach a listener when closed', () => {
			const { onOpenChange } = setup({ open: false })

			pressOutside()

			expect(onOpenChange).not.toHaveBeenCalled()
		})
	})

	// Restoration is reason-aware: a dismissal's reason flows through
	// `context.onOpenChange` into `useFloatingFocusReturnReason`. The focus-return effect
	// skips `'outside-press'` (focus follows the pointer) and restores the
	// trigger for every other close.
	describe('reason-aware focus return', () => {
		it('skips focus return when the close was an outside press', () => {
			const trigger = attach(document.createElement('button'))

			const focus = vi.spyOn(trigger, 'focus')

			const { onOpenChange, rerender } = setup({ returnFocusTo: { current: trigger } })

			pressOutside()

			expect(onOpenChange).toHaveBeenCalledWith(false, expect.any(PointerEvent), 'outside-press')

			rerender({ open: false })

			expect(focus).not.toHaveBeenCalled()
		})

		it('returns focus on a later close after a refused outside press', async () => {
			const trigger = attach(document.createElement('button'))

			const focus = vi.spyOn(trigger, 'focus')

			// The owner refuses the close: it keeps `open` true and renders nothing.
			const { rerender } = setup({ returnFocusTo: { current: trigger } })

			pressOutside()

			// The task of the refused request ends.
			await Promise.resolve()

			// A later close with no reason, such as a close button, restores focus.
			rerender({ open: false })

			expect(focus).toHaveBeenCalledTimes(1)
		})

		// The record of the reason wraps the gate, so a close that the gate
		// refuses records its reason too, and the end of its task clears it.
		it('returns focus on a later close after an outside press that the gate refused', async () => {
			const trigger = attach(document.createElement('button'))

			const focus = vi.spyOn(trigger, 'focus')

			let refuse = true

			const { rerender } = setup({ returnFocusTo: { current: trigger }, gate: () => !refuse })

			pressOutside()

			await Promise.resolve()

			refuse = false

			rerender({ open: false })

			expect(focus).toHaveBeenCalledTimes(1)
		})

		it('returns focus when the close was an Escape press', () => {
			const trigger = attach(document.createElement('button'))

			const focus = vi.spyOn(trigger, 'focus')

			const { onOpenChange, rerender } = setup({ returnFocusTo: { current: trigger } })

			document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

			expect(onOpenChange).toHaveBeenCalledWith(false, expect.any(KeyboardEvent), 'escape-key')

			rerender({ open: false })

			expect(focus).toHaveBeenCalledTimes(1)
		})
	})

	// A menu action can move the focus, such as to a composer, before the close.
	// The mock gives no panel element, so the restore from a focus in the panel
	// is in `browser/floating-ui/context-menu-action-focus.test.tsx`.
	describe('focus that the close leaves', () => {
		it('skips focus return when the focus is on an element outside the panel', () => {
			const trigger = attach(document.createElement('button'))

			const focus = vi.spyOn(trigger, 'focus')

			const { rerender } = setup({ returnFocusTo: { current: trigger } })

			const composer = attach(document.createElement('textarea'))

			composer.focus()

			rerender({ open: false })

			expect(focus).not.toHaveBeenCalled()

			expect(document.activeElement).toBe(composer)
		})
	})

	describe('listener lifecycle', () => {
		it('detaches the listener on unmount', () => {
			const { onOpenChange, unmount } = setup()

			unmount()

			pressOutside()

			expect(onOpenChange).not.toHaveBeenCalled()
		})
	})
})
