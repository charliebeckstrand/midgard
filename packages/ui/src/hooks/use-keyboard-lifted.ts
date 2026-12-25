'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { announce } from '../core/announcer'
import { useIntl } from '../primitives/intl/context'
import { sortableMessages } from '../primitives/sortable/sortable-messages'
import { useStableEvent } from './use-stable-event'

/**
 * The start and the end of a keyboard lift, with the id of the item.
 *
 * @internal
 */
export type KeyboardLiftBracket = {
	onStart?: (id: string) => void
	onEnd?: (id: string) => void
}

/**
 * Runs `task`, and then `end`, also when the consumer code in `task` throws. It
 * is not in the hook, because the React Compiler skips a hook with a `finally`.
 */
function runBefore<R>(task: () => R, end: () => void): R {
	try {
		return task()
	} finally {
		end()
	}
}

/**
 * Lifted-item state for keyboard reordering. Space toggles an item's "lifted"
 * id; blur drops it. `refocus` gives the focus back to the item in the commit
 * that moves it. React sends no blur while it commits, so the move keeps the
 * lifted state.
 *
 * Each step of a lift commits, so Enter, Space, a blur, and an unmount keep
 * the moves.
 * Escape cancels (APG grabbed-element pattern): a lift holds the order of the
 * surface at its start, `O`, and `cancel` gives it to the surface after a move.
 * The surface then puts the item back at its place in that order, as a pointer
 * drag cancel does, and keeps each other change since the start.
 *
 * @param focus - Moves DOM focus to the item with the given id. The layout
 * effect of the commit that renders a new `order` calls it for the id of a
 * pending `refocus`. A later `refocus` replaces the pending id.
 * @param enabled - Whether the surface takes a lift. When it turns false, the
 * lift drops before paint. A disabled surface swaps or disables its handle, so
 * focus leaves the handle with no blur. A lift that stays would then move the
 * item on the first arrow after the surface turns enabled again.
 * @param order - The order that the surface renders, compared with
 * `Object.is`. It must change in the commit that moves an item, and only then,
 * so give a value such as a string of the keys and not an array that a
 * consumer can derive in render. A consumer can commit a move late, for
 * example in a transition or after an `await`, so the focus follows this
 * commit and not a guessed time.
 * @param bracket - Called with the id of the item when a lift starts and when
 * it ends. Each start has one end: a drop, an Escape, a blur, a lift of another
 * item, a turn to disabled, a removal of the item, or an unmount.
 * @param holds - Whether the surface holds the item with the given id. The
 * commit of a new `order` reads it. When the lifted item is gone, as when the
 * consumer removes it, the lift ends. React sends no blur while it commits, so
 * the item that leaves the DOM sends none. Omit it for a surface whose items
 * own their lift, because the unmount of the item ends the lift.
 * @returns
 * - `liftedId`: the lifted item of the last render, or `null`.
 * - `readLifted`: the lifted item of the last write. A second key in the same
 *   tick reads the lift of the first. It keeps its identity.
 * - `readOrigin`: the order of the surface at the start of the live lift, or
 *   `null`. It keeps its identity.
 * - `setLiftedId`: sets the lift. It writes `readLifted` before the commit.
 * - `toggleLift(id, describe, origin)`: lifts `id`, or drops it when it is
 *   lifted. It announces "Picked up" or "Dropped" with the text that `describe`
 *   gives, in the language of the reader. A lift holds `origin`, the order of
 *   the surface before the lift. Without it, Escape only drops. A surface with this lift model describes its
 *   handles with `sortableMessages.liftInstructions`.
 * - `markMoved()`: records that a step of the lift committed a move.
 * - `cancel(id, describe, putBack)`: ends the lift of `id` on Escape. After a
 *   step moved the item, it calls `putBack` with the `origin` of the lift. That
 *   call reports and announces the return, and gives whether the item went
 *   back. The focus then follows the item. With no step, or when `putBack` gives
 *   `false`, the lift only drops. The lift also ends when `putBack` throws.
 * - `drop(describe)`: drops the lift and announces "Dropped".
 * - `refocus(id)`: focuses `id` in the commit of the next `order`.
 * - `endRefocus()`: drops a pending `refocus`. Each key on an item calls it
 *   first, so a later change of the order does not focus an item whose move
 *   the consumer refused.
 * - `onBlur`: clears the lift and a pending `refocus`.
 *
 * @internal
 */
export function useKeyboardLifted<O>(
	focus: (id: string) => void,
	enabled: boolean,
	order: unknown,
	bracket?: KeyboardLiftBracket,
	holds?: (id: string) => boolean,
) {
	const intl = useIntl()

	const [liftedId, setLiftedState] = useState<string | null>(null)

	const liftedRef = useRef<string | null>(null)

	// The order of the surface at the start of the lift, and whether a step has
	// moved the item since. A new lift or a drop replaces it.
	const originRef = useRef<{ value: O; moved: boolean } | null>(null)

	const startLift = useStableEvent((id: string) => bracket?.onStart?.(id))

	const endLift = useStableEvent((id: string) => bracket?.onEnd?.(id))

	const setLiftedId = useCallback(
		(id: string | null) => {
			const prev = liftedRef.current

			liftedRef.current = id

			originRef.current = null

			setLiftedState(id)

			if (prev === id) return

			if (prev !== null) endLift(prev)

			if (id !== null) startLift(id)
		},
		[startLift, endLift],
	)

	const readLifted = useCallback(() => liftedRef.current, [])

	const readOrigin = useCallback(() => originRef.current?.value ?? null, [])

	// A layout effect, so the frame that shows the disabled surface shows no lift.
	useLayoutEffect(() => {
		if (!enabled) setLiftedId(null)
	}, [enabled, setLiftedId])

	// An unmount drops the lift, as a blur does, so each start of a lift has an
	// end. `setLiftedId` keeps its identity, so only the unmount runs the cleanup.
	useLayoutEffect(() => () => setLiftedId(null), [setLiftedId])

	const toggleLift = useCallback(
		(id: string, describe: () => string, origin?: O) => {
			const lifting = liftedRef.current !== id

			setLiftedId(lifting ? id : null)

			if (lifting && origin !== undefined) originRef.current = { value: origin, moved: false }

			const subject = describe()

			announce(
				lifting
					? `${intl.formatMessage(sortableMessages.pickedUp, { subject })} ${intl.formatMessage(sortableMessages.liftHint)}`
					: intl.formatMessage(sortableMessages.dropped, { subject }),
				{ assertive: true },
			)
		},
		[setLiftedId, intl],
	)

	const drop = useCallback(
		(describe: () => string) => {
			setLiftedId(null)

			announce(intl.formatMessage(sortableMessages.dropped, { subject: describe() }), {
				assertive: true,
			})
		},
		[setLiftedId, intl],
	)

	const markMoved = useCallback(() => {
		if (originRef.current) originRef.current.moved = true
	}, [])

	// The item to focus in the commit of the next order.
	const pendingRef = useRef<string | null>(null)

	const refocus = useCallback((id: string) => {
		pendingRef.current = id
	}, [])

	const endRefocus = useCallback(() => {
		pendingRef.current = null
	}, [])

	const cancel = useCallback(
		(id: string, describe: () => string, putBack: (origin: O) => boolean) => {
			const origin = originRef.current

			// The lift ends after the report of the return.
			const returned =
				origin?.moved === true &&
				runBefore(
					() => putBack(origin.value),
					() => setLiftedId(null),
				)

			if (returned) refocus(id)
			else drop(describe)
		},
		[setLiftedId, refocus, drop],
	)

	const focusItem = useStableEvent(focus)

	const holdsItem = useStableEvent((id: string) => holds?.(id) ?? true)

	// The order of the last commit.
	const shownRef = useRef(order)

	// The commit that moves the item. A late commit, as in a transition, still
	// gets the focus, and the item can mount again, as in a move across columns.
	useLayoutEffect(() => {
		if (shownRef.current === order) return

		shownRef.current = order

		// The new order has no lifted item, so the lift ends. The item can leave
		// with the focus, and then no blur comes to end it.
		const lifted = liftedRef.current

		if (lifted !== null && !holdsItem(lifted)) setLiftedId(null)

		const id = pendingRef.current

		if (id === null) return

		pendingRef.current = null

		focusItem(id)
	}, [order, focusItem, holdsItem, setLiftedId])

	// React sends no blur while it commits, so the blur of a moved or mounted
	// item never comes here. Each blur that comes is the user's, such as a press
	// outside the surface, so it ends a pending refocus too.
	const onBlur = useCallback(() => {
		pendingRef.current = null

		setLiftedId(null)
	}, [setLiftedId])

	return {
		liftedId,
		readLifted,
		readOrigin,
		setLiftedId,
		toggleLift,
		drop,
		markMoved,
		cancel,
		refocus,
		endRefocus,
		onBlur,
	}
}
