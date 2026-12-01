'use client'

import { use, useCallback } from 'react'
import { ReducedMotionContext } from '../primitives/motion/context'
import { matchesMediaQuery, REDUCED_MOTION_QUERY } from '../utilities/media-query'
import { useMediaQuery } from './use-media-query'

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
 * The value is `true` on the server and in the hydration render, which is the
 * safe default for motion. For most readers it then changes to `false` after
 * the hydration, and the caller renders again. A caller that reads the value
 * only in an effect or in an event handler uses
 * {@link usePrefersReducedMotionReader}, which does not render again.
 *
 * @returns `true` when the reader asks for reduced motion.
 */
export function usePrefersReducedMotion(): boolean {
	const setting = use(ReducedMotionContext)

	const platform = useMediaQuery(REDUCED_MOTION_QUERY)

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
	const setting = use(ReducedMotionContext)

	return useCallback(() => setting || matchesMediaQuery(REDUCED_MOTION_QUERY), [setting])
}
