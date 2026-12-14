'use client'

import { useLayoutEffect } from 'react'
import { useStableEvent } from './use-stable-event'

/**
 * Ends a live gesture, such as a pointer drag or a keyboard lift, when its
 * owner unmounts. This is the rule that pairs each start of a gesture with one
 * end. The drop, the cancel, and the unmount each end the gesture, and an end
 * when no gesture is live does nothing.
 *
 * The cleanup of a layout effect calls `end`, so the end comes in the commit
 * that removes the owner. A Suspense fallback or a hidden `Activity` also runs
 * this cleanup, so `end` must clear the live state that the owner keeps, and
 * not only report the end.
 *
 * @param end - Ends the live gesture as its cancel does. It does nothing when no
 * gesture is live. It can change on each render, and the call reads the newest.
 * @internal
 */
export function useEndOnUnmount(end: () => void): void {
	const stable = useStableEvent(end)

	useLayoutEffect(() => stable, [stable])
}
