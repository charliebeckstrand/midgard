'use client'

import { use, useSyncExternalStore } from 'react'
import { createContext } from '../../core/create-context'
import { ROOT_REDUCED_MOTION_CLASS } from '../../core/motion/root'
import type { ReadableStore } from '../../utilities/emitter'
import { createFixedStore } from '../../utilities/emitter'
import type { MotionFeatureSet } from './motion-features'

/**
 * The store of whether the Motion setting of the app asks for reduced motion.
 * `AppearanceProvider` gives it, and it holds `false` outside one. The context
 * carries the store, not the value, so a change of the setting renders only
 * its readers ({@link useReducedMotionSetting}).
 *
 * @internal
 */
export const [ReducedMotionContext] = createContext<ReadableStore<boolean>>('ReducedMotion', {
	default: createFixedStore(false),
})

/**
 * The setting of the server render and of the hydration render. The server
 * renders `false`, the value of the default setting. The hydration render
 * reads the root mark, which holds the stored setting from the first paint.
 */
function getServerSnapshot(): boolean {
	if (typeof document === 'undefined') return false

	return document.documentElement.classList.contains(ROOT_REDUCED_MOTION_CLASS)
}

/**
 * Whether the Motion setting of the app asks for reduced motion.
 * `usePrefersReducedMotion` and `MotionRoot` read it with the platform
 * preference, so the setting reaches each JS reader of reduced motion.
 *
 * @remarks The hydration render reads the root mark, not the default setting.
 * Motion reads the `reducedMotion` of `MotionConfig` one time, when an `m`
 * element mounts. Thus an element that mounts at hydration must get the stored
 * setting at once. The hydration render can then read another value than the
 * server render, but no reader puts the value in its markup:
 * `usePrefersReducedMotion` changes only how a part moves, and `MotionConfig`
 * renders no element.
 *
 * @internal
 */
export function useReducedMotionSetting(): boolean {
	const store = use(ReducedMotionContext)

	return useSyncExternalStore(store.subscribe, store.get, getServerSnapshot)
}

/**
 * The Motion features that the nearest `MotionRoot` loads for its
 * subtree. It is `undefined` outside a root. A nested root reads it and adds no
 * second `LazyMotion` when the outer root already loads the features it needs.
 *
 * @internal
 */
export const [MotionFeaturesContext] = createContext<MotionFeatureSet | undefined>(
	'MotionFeatures',
	{ default: undefined },
)

/**
 * A box that travels its own height to the height of its content, such as a
 * `fit` drawer.
 *
 * The box travels when its content changes in one step. Content that moves its
 * own height, such as a panel that opens, already moves on each frame. A travel
 * on top of that motion would chase it, so the box follows that motion while it
 * runs. The overlay around the box can also move the height, and it tells the
 * box in the same way. An example is the room that comes back when the on-screen
 * keyboard closes.
 *
 * @internal
 */
export type MotionHeightHost = {
	/**
	 * Tells the box that the content, or the overlay, starts to move the height. It returns
	 * the function that tells the box the motion ended. That function does
	 * nothing after its first call.
	 */
	move: () => () => void
}

/**
 * The box that encloses the reader, or `null` outside such a box. A panel that
 * animates its height tells the box when the motion starts and when it lands.
 *
 * @example
 * ```tsx
 * const host = useMotionHeightHost()
 *
 * const end = host?.move()
 *
 * // When the motion lands:
 * end?.()
 * ```
 *
 * @internal
 */
export const [MotionHeightContext, useMotionHeightHost] = createContext<MotionHeightHost | null>(
	'MotionHeight',
	{ default: null },
)
