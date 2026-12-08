'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { useReducedMotionSetting } from '../primitives/motion/context'
import {
	REDUCED_MOTION_QUERY,
	matchesMediaQuery,
	subscribeMediaQuery,
} from '../utilities/media-query'

/** Subscribes to the platform setting of reduced motion. */
function subscribePlatform(callback: () => void): () => void {
	return subscribeMediaQuery(REDUCED_MOTION_QUERY, callback)
}

/** Whether the platform asks for reduced motion now. */
function getPlatformSnapshot(): boolean {
	return matchesMediaQuery(REDUCED_MOTION_QUERY)
}

/** The platform setting of the server render and of the hydration render: no reduced motion. */
function getPlatformServerSnapshot(): boolean {
	return false
}

/**
 * Whether the reader asks for reduced motion: through the platform setting, or
 * through the Motion setting of `AppearanceProvider`. The value is live: a
 * change to either setting during the session renders the caller again.
 *
 * @remarks
 * Use this hook, not the `useReducedMotion` hook of motion. That hook reads the
 * platform setting one time at mount and does not update. A caller that waits
 * for a `transitionend` can then wait forever, because the CSS stops the
 * transition when the reader turns reduced motion on.
 *
 * The value is `false` on the server. The hydration render reads the platform
 * as `false` too, and the Motion setting from the root mark. Thus most readers
 * do not render again after the hydration. For a reader that asks for reduced
 * motion, the value changes to `true` after the hydration, and the caller
 * renders again. A caller must not put the value in its markup: it can change
 * only a transition, an exit, or the state that Motion reads when an animation
 * starts. A chart mark picks its mount state from its entry, not from this
 * value. A caller that reads the value only in an effect or in an event handler
 * uses {@link usePrefersReducedMotionReader}, which does not render again.
 *
 * @returns `true` when the reader asks for reduced motion.
 */
export function usePrefersReducedMotion(): boolean {
	const setting = useReducedMotionSetting()

	const platform = useSyncExternalStore(
		subscribePlatform,
		getPlatformSnapshot,
		getPlatformServerSnapshot,
	)

	return setting || platform
}

/**
 * A function that tells whether the reader asks for reduced motion, as
 * {@link usePrefersReducedMotion} tells it. The function reads the platform
 * setting when it is called, so call it only in an effect or in an event
 * handler.
 *
 * @remarks
 * The hook does not subscribe to the platform setting. Thus the caller does not
 * render again after the hydration, and a change to the platform setting does
 * not render it again. The function reads the new setting at its next call. A
 * change to the Motion setting of `AppearanceProvider` gives a new function, so
 * an effect that lists the function as a dependency runs again.
 *
 * A caller that reads the value in the render uses
 * {@link usePrefersReducedMotion}.
 *
 * @returns A function that gives `true` when the reader asks for reduced motion.
 */
export function usePrefersReducedMotionReader(): () => boolean {
	const setting = useReducedMotionSetting()

	return useCallback(() => setting || matchesMediaQuery(REDUCED_MOTION_QUERY), [setting])
}
