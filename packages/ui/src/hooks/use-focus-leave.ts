'use client'

import { type FocusEvent, useRef } from 'react'
import { useStableEvent } from './use-stable-event'

/** The focus handlers that {@link useFocusLeave} gives. @internal */
export type FocusLeaveHandlers = {
	onFocus: () => void
	onBlur: (event: FocusEvent<HTMLElement>) => void
}

/**
 * Calls `onLeave` when the focus leaves an element and each part that React
 * renders in it, and not when the focus moves between those parts.
 *
 * @remarks
 * A portaled part, such as a menu or a dialog that opens from the element, is
 * in the React tree of the element, but not in its DOM. DOM containment thus
 * reads a focus move into the part as a leave. React sends the focus events of
 * a portal along the React tree, so the `focus` of the next element comes to
 * the element when that element is in the tree. The browser sends that `focus`
 * in the same task as the `blur`, before each microtask. The check thus waits
 * one microtask, and a `focus` in the tree before it cancels the leave. A blur
 * with no next element, such as a press on empty space, leaves at once.
 *
 * @param onLeave - Runs once for each leave.
 * @returns The handlers to put on the element.
 * @internal
 */
export function useFocusLeave(onLeave: () => void): FocusLeaveHandlers {
	const within = useRef(false)

	const leave = useStableEvent(onLeave)

	const onFocus = useStableEvent(() => {
		within.current = true
	})

	const onBlur = useStableEvent((event: FocusEvent<HTMLElement>) => {
		if (event.currentTarget.contains(event.relatedTarget)) return

		within.current = false

		// No focus follows a blur with no next element.
		if (event.relatedTarget === null) return leave()

		queueMicrotask(() => {
			if (!within.current) leave()
		})
	})

	return { onFocus, onBlur }
}
