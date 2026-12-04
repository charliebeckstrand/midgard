'use client'

import { use } from 'react'
import { createContext } from '../../core/create-context'
import type { MarkAxis, MarkScopeState } from './mark-travel'

/**
 * The travel scope that a `MarkScope` opens: the state of its handoffs, the
 * axis of the travel, and whether its marks move.
 *
 * @internal
 */
export type MarkScopeValue = { state: MarkScopeState; axis: MarkAxis; animate: boolean }

/** The scope of a mark outside each `MarkScope`: one scope for all of them. */
const GLOBAL_SCOPE: MarkScopeValue = { state: { handoffs: [] }, axis: undefined, animate: true }

/**
 * The scope of the marks of one group of items. `MarkScope` gives it, and
 * `useMarkScope` reads it.
 *
 * @internal
 */
export const [MarkScopeContext, useMarkScope] = createContext<MarkScopeValue>('MarkScope', {
	default: GLOBAL_SCOPE,
})

/**
 * Whether the marks of the app move. The `markMotion` of `AppearanceProvider`
 * gives it, and it holds `true` outside one.
 *
 * @internal
 */
export const [MarkMotionContext] = createContext<boolean>('MarkMotion', { default: true })

/**
 * Whether the marks of the nearest `MarkScope` move: the `animate` of the
 * scope, and the `markMotion` of the app. Reduced motion is not part of the
 * value, because the caller reads it when the mark moves.
 *
 * @internal
 */
export function useMarkAnimate(): boolean {
	const app = use(MarkMotionContext)

	return useMarkScope().animate && app
}
