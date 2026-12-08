'use client'

import type { FloatingRootContext, OpenChangeReason } from '@floating-ui/react'
import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import { focusDropped } from '../focus/focus-dropped'
import { returnFocus, returnPath } from '../focus/focus-return'

/**
 * Whether the focus at a close goes back to the trigger. The focus goes back
 * only when the close left it in the panel, or dropped it to the body because
 * the panel unmounted. Focus on another element tells that a person or an
 * action put it there. An example is a menu action that moves the focus to a
 * composer. The trigger is such an element too: retargeting its first button
 * would yank focus from a typeable reference mid-edit.
 *
 * @internal
 */
function isFocusToRestore(panel: Element | null): boolean {
	return focusDropped() || (panel?.contains(document.activeElement) ?? false)
}

/**
 * Whether a close of `reason` gives the focus back. An outside press and a
 * focus-out do not: the focus follows the pointer or the Tab.
 */
function restores(reason: OpenChangeReason | undefined): boolean {
	return reason !== 'outside-press' && reason !== 'focus-out'
}

/**
 * The reason of the pending close request of a floating panel, which
 * {@link useFloatingFocusReturn} reads. `undefined` when no request is pending.
 *
 * @internal
 */
export type FloatingCloseReason = RefObject<{ reason: OpenChangeReason | undefined } | undefined>

/**
 * Records the reason of each close request that goes through the panel.
 * Give the returned handler to the panel as its `onOpenChange`, and the record
 * to {@link useFloatingFocusReturn}. Each close that goes through
 * `context.onOpenChange` records one: the interaction hooks,
 * `FloatingFocusManager`, and the dismiss listeners of `useFloatingDismissal`.
 * A close that the owner makes by its own state records none.
 *
 * A record lives to the end of its task, as a refused set does in
 * `useControllable`: an accepted close commits in that task, and a refused one
 * commits nothing, so its reason must not reach a later close. The handler
 * calls the owner before it queues the clear, so the commit of an accepted
 * close runs first.
 *
 * @returns The handler, and the record of the reason.
 * @internal
 */
export function useFloatingFocusReturnReason(
	onOpenChange: ((open: boolean, event?: Event, reason?: OpenChangeReason) => void) | undefined,
): [
	handleOpenChange: (open: boolean, event?: Event, reason?: OpenChangeReason) => void,
	closeReasonRef: FloatingCloseReason,
] {
	const closeReasonRef: FloatingCloseReason = useRef(undefined)

	// A plain closure, deliberately unmemoized. `useFloating` re-wraps whatever
	// it is handed in an effect event of its own and reads the option nowhere
	// else, so a fresh identity per render reaches no dependency array and the
	// newest closure is the one it calls.
	const handleOpenChange = (nextOpen: boolean, event?: Event, reason?: OpenChangeReason) => {
		if (nextOpen) {
			onOpenChange?.(nextOpen, event, reason)

			return
		}

		const record = { reason }

		closeReasonRef.current = record

		onOpenChange?.(nextOpen, event, reason)

		// Queued after the owner sets state, so the commit of an accepted close
		// runs first. A later request in the same task keeps its own record.
		queueMicrotask(() => {
			if (closeReasonRef.current === record) closeReasonRef.current = undefined
		})
	}

	return [handleOpenChange, closeReasonRef]
}

/**
 * Gives the focus back to `returnFocusTo` when the panel of `context` closes.
 * A wrapper that cannot take the focus hands it to its first tabbable
 * descendant instead. When an action removed the element, the focus goes into
 * its nearest ancestor that is still in the page. An overlay gives the focus
 * back by the same rule (`returnFocus`).
 *
 * An `'outside-press'` close skips the restore, because focus follows the
 * pointer. So does a `'focus-out'` close: Tab already carried focus to the next
 * tabbable, and snapping back would undo it. The reason comes from
 * {@link useFloatingFocusReturnReason}. A close with no reason gives the focus back.
 * The restore also skips a close that leaves the focus outside the panel and
 * not on the body. Examples are the trigger, or an element that an action
 * focused. Snapping to the descendant would yank a caret (Escape while typing
 * in an input-mode DatePicker's DateInput), or undo the move of the action.
 *
 * With no `returnFocusTo`, the hook does nothing.
 *
 * @internal
 */
export function useFloatingFocusReturn(
	context: FloatingRootContext,
	returnFocusTo: RefObject<HTMLElement | null> | undefined,
	closeReasonRef: FloatingCloseReason,
): void {
	const { open } = context

	const floatingElement = context.elements.floating

	const prevOpenRef = useRef(open)

	// The trigger of the open panel and the path of its ancestors, noted as the
	// panel opens. An action can remove the trigger, and the panel with it, so
	// the close cannot read them then.
	const opened = useRef<{ trigger: HTMLElement; path: Element[] } | null>(null)

	useEffect(() => {
		// An outside press skips restoration (focus follows the pointer), as
		// does a focus-out (Tab moved focus to the next tabbable; APG select
		// closes and lets the keystroke proceed). Every other close (Escape,
		// selection, programmatic) restores it, unless the focus is already on an
		// element outside the panel (see `isFocusToRestore`).
		const reason = closeReasonRef.current?.reason

		const trigger = returnFocusTo?.current ?? opened.current?.trigger

		if (open && trigger) opened.current = { trigger, path: returnPath(trigger) }

		if (
			prevOpenRef.current &&
			!open &&
			restores(reason) &&
			trigger &&
			isFocusToRestore(floatingElement)
		)
			returnFocus(trigger, opened.current?.path ?? [])

		if (!open) opened.current = null

		closeReasonRef.current = undefined

		prevOpenRef.current = open
	}, [open, returnFocusTo, floatingElement, closeReasonRef])

	// An action that removes the trigger can unmount the panel while it is open,
	// so the close above never runs. The browser then drops the focus to the
	// body. The focus goes back in a microtask, after the commit removes the
	// panel, and only from the body.
	useEffect(
		() => () => {
			const noted = opened.current

			if (!noted || !restores(closeReasonRef.current?.reason)) return

			queueMicrotask(() => {
				if (focusDropped()) returnFocus(noted.trigger, noted.path)
			})
		},
		[closeReasonRef],
	)
}
