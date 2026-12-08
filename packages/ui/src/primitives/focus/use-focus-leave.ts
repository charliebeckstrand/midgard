'use client'

import type { FocusEvent } from 'react'
import { useEffect, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'

/** The focus handlers that {@link useFocusLeave} gives. @internal */
export type FocusLeaveHandlers = {
	onFocus: (event: FocusEvent<HTMLElement>) => void
	onBlur: (event: FocusEvent<HTMLElement>) => void
}

/**
 * Calls `onLeave` when the focus leaves an element and each part that React
 * renders in it, and not when the focus moves between those parts.
 *
 * @remarks
 * A portaled part is in the React tree of the element, but not in its DOM. A
 * menu or a dialog that opens from the element is such a part. DOM containment
 * thus reads a focus move into the part as a leave. React sends the focus
 * events of a portal along the React tree. Thus the `focusin` of the next
 * element comes to `onFocus` when that element is in the tree.
 *
 * A blur to an element out of the DOM of the element thus waits for the
 * `focusin` of that element on the document. React handles a `focusin` on its
 * root or on a portal node, below the document. Thus `onFocus` has seen the
 * event by then when the element is in the tree. The decision does not wait
 * on a microtask or a timer. The browser runs a microtask checkpoint between
 * the `focusout` and the `focusin` of a focus move that it makes, such as a
 * Tab. A blur with no next element, such as a press on empty space, leaves at
 * once.
 *
 * A menu or a dialog that closes with the focus inside sets `inert` on its
 * surface and blurs the focused element. Then the focus goes back to the
 * trigger or to a different element in the tree. Thus a blur with no next
 * element from an `inert` subtree also waits for the next `focusin`, and that
 * event decides. A close by a press outside gives the focus back to nothing,
 * and a press on text moves the focus to `<body>` with no `focusin`. Thus the
 * `click` of a press also ends the wait, as a leave.
 *
 * @param onLeave - Runs once for each leave.
 * @returns The handlers to put on the element.
 * @internal
 */
export function useFocusLeave(onLeave: () => void): FocusLeaveHandlers {
	const leave = useStableEvent(onLeave)

	// The last native focus event that came to the element through the React tree.
	const entered = useRef<Event | null>(null)

	// Removes the document listener of a blur that waits for its `focusin`.
	const pending = useRef<(() => void) | null>(null)

	useEffect(() => () => pending.current?.(), [])

	const onFocus = useStableEvent((event: FocusEvent<HTMLElement>) => {
		entered.current = event.nativeEvent
	})

	const onBlur = useStableEvent((event: FocusEvent<HTMLElement>) => {
		if (event.currentTarget.contains(event.relatedTarget)) return

		// A surface that closes with the focus inside turns inert and blurs the
		// focused element before the focus goes back into the tree.
		const closing = event.target instanceof Element && event.target.closest('[inert]') !== null

		if (event.relatedTarget === null && !closing) return leave()

		if (pending.current) return

		const doc = event.currentTarget.ownerDocument

		const settle = (next: Event) => {
			pending.current?.()

			if (entered.current !== next) leave()
		}

		// A press moves the focus before its `click`. If the wait is still open
		// at the `click`, the press put the focus on nothing, such as a press on
		// text that closes a surface. The capture listener on the document does
		// not get the `click` that is in progress, such as the press that picks
		// an item and closes its surface.
		const pressed = () => {
			pending.current?.()

			leave()
		}

		doc.addEventListener('focusin', settle)

		doc.addEventListener('click', pressed, true)

		pending.current = () => {
			doc.removeEventListener('focusin', settle)

			doc.removeEventListener('click', pressed, true)

			pending.current = null
		}
	})

	return { onFocus, onBlur }
}
