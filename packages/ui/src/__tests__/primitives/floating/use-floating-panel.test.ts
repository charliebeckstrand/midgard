import { render, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import { createElement, createRef, useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useTruncation } from '../../../hooks/use-truncation'
import {
	useFloatingFocusReturn,
	useFloatingFocusReturnReason,
} from '../../../primitives/floating/use-floating-focus-return'
import { useFloatingPanel } from '../../../primitives/floating/use-floating-panel'
import { attach } from '../../helpers'

/** A panel that gives the focus back to `returnFocusTo` at its close. */
function usePanelWithReturn(open: boolean, returnFocusTo: RefObject<HTMLElement | null>) {
	const [onOpenChange, closeReasonRef] = useFloatingFocusReturnReason(() => {})

	const panel = useFloatingPanel({ placement: 'bottom-start', open, onOpenChange })

	useFloatingFocusReturn(panel.context, returnFocusTo, closeReasonRef)

	return panel
}

describe('useFloatingPanel', () => {
	it('returns refs, floatingStyles, and context', () => {
		const { result } = renderHook(() =>
			useFloatingPanel({ placement: 'bottom-start', open: false, onOpenChange: () => {} }),
		)

		expect(result.current).toMatchObject({
			refs: expect.any(Object),
			floatingStyles: expect.any(Object),
			context: expect.any(Object),
		})
	})

	it('returns focus to returnFocusTo on close', () => {
		const triggerRef = createRef<HTMLElement>()

		const element = attach(document.createElement('button'))

		const focus = vi.spyOn(element, 'focus')

		;(triggerRef as { current: HTMLElement }).current = element

		const { rerender } = renderHook(
			({ open }: { open: boolean }) => usePanelWithReturn(open, triggerRef),
			{ initialProps: { open: true } },
		)

		expect(focus).not.toHaveBeenCalled()

		rerender({ open: false })

		expect(focus).toHaveBeenCalledTimes(1)
	})

	it('restores focus to the first focusable descendant of a wrapper returnFocusTo', () => {
		const wrapper = attach(document.createElement('div'))

		const button = document.createElement('button')

		wrapper.appendChild(button)

		const focus = vi.spyOn(button, 'focus')

		const triggerRef = { current: wrapper as HTMLElement }

		const { rerender } = renderHook(
			({ open }: { open: boolean }) => usePanelWithReturn(open, triggerRef),
			{ initialProps: { open: true } },
		)

		rerender({ open: false })

		expect(focus).toHaveBeenCalledTimes(1)
	})

	it('restores focus to a returnFocusTo in the tab order, not to its descendant', () => {
		// A tab stop that holds a control, such as a chat bubble with a citation,
		// takes the focus itself.
		const wrapper = attach(document.createElement('div'))

		wrapper.tabIndex = 0

		const button = document.createElement('button')

		wrapper.appendChild(button)

		const wrapperFocus = vi.spyOn(wrapper, 'focus')

		const buttonFocus = vi.spyOn(button, 'focus')

		const triggerRef = { current: wrapper as HTMLElement }

		const { rerender } = renderHook(
			({ open }: { open: boolean }) => usePanelWithReturn(open, triggerRef),
			{ initialProps: { open: true } },
		)

		rerender({ open: false })

		expect(wrapperFocus).toHaveBeenCalledTimes(1)

		expect(buttonFocus).not.toHaveBeenCalled()
	})

	it('restores focus into a truncation arm without a flush inside the commit', () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		// The restore runs in a passive effect. A `useTruncation` arm around the
		// trigger (a grid cell around its editor) takes the `focusin`, and a
		// `flushSync` there cannot flush.
		function Panel({ open }: { open: boolean }) {
			const triggerRef = useRef<HTMLDivElement>(null)

			const [ref] = useTruncation<HTMLDivElement>()

			usePanelWithReturn(open, triggerRef)

			return createElement(
				'div',
				{ ref },
				createElement(
					'div',
					{ ref: triggerRef },
					createElement('button', { type: 'button' }, 'Label'),
				),
			)
		}

		const { rerender, getByRole } = render(createElement(Panel, { open: true }))

		rerender(createElement(Panel, { open: false }))

		expect(getByRole('button')).toHaveFocus()

		expect(error).not.toHaveBeenCalledWith(
			expect.stringContaining('flushSync was called from inside a lifecycle method'),
		)
	})

	it('does not restore focus on an open transition', () => {
		const triggerRef = createRef<HTMLElement>()

		const element = attach(document.createElement('button'))

		const focus = vi.spyOn(element, 'focus')

		;(triggerRef as { current: HTMLElement }).current = element

		const { rerender } = renderHook(
			({ open }: { open: boolean }) => usePanelWithReturn(open, triggerRef),
			{ initialProps: { open: false } },
		)

		rerender({ open: true })

		expect(focus).not.toHaveBeenCalled()
	})
})
