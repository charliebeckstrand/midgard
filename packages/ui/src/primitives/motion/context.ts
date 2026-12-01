'use client'

import { createContext } from '../../core/create-context'
import type { MotionFeatureSet } from './motion-features'

/**
 * Whether the Motion setting of the app asks for reduced motion.
 * `AppearanceProvider` gives it, and it is `false` outside one.
 * `usePrefersReducedMotion` and `MotionRoot` read it with the platform
 * preference, so the setting reaches each JS reader of reduced motion.
 *
 * @internal
 */
export const [ReducedMotionContext] = createContext<boolean>('ReducedMotion', { default: false })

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
 * runs.
 *
 * @internal
 */
export type MotionHeightHost = {
	/**
	 * Tells the box that the content starts to move its own height. It returns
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
