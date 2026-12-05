'use client'

import { use, useCallback } from 'react'
import { createContext } from '../../core/create-context'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { createFixedStore, type ReadableStore } from '../../utilities/emitter'
import type { MarkMotion } from './mark-springs'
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
 * The store of the Mark motion setting of the reader. `AppearanceProvider`
 * gives it, and it holds `'default'` outside one. The context carries the
 * store, not the value, and a mark reads the store only when it moves, so a
 * change of the setting renders no mark.
 *
 * @internal
 */
export const [MarkMotionContext] = createContext<ReadableStore<MarkMotion>>('MarkMotion', {
	default: createFixedStore<MarkMotion>('default'),
})

/**
 * A function that gives how the marks of the nearest `MarkScope` move now:
 * `'none'` under reduced motion or in a scope with `animate` off, and else the
 * Mark motion setting of the reader. Call it in a ref, an effect, or an event
 * handler, not in the render.
 *
 * @internal
 */
export function useMarkMotionReader(): () => MarkMotion {
	const setting = use(MarkMotionContext)

	const { animate } = useMarkScope()

	const reduce = usePrefersReducedMotionReader()

	return useCallback(
		() => (!animate || reduce() ? 'none' : setting.get()),
		[animate, reduce, setting],
	)
}

/**
 * The value of `data-mark-ink` for a label of the nearest `MarkScope`: the id
 * of the scope. A host gives it to the label of each item whose ink changes on
 * the mark, so that the ink of the label splits at the edge of a mark of the
 * scope that travels across it (`splitInk`). Outside a `MarkScope`, no label
 * splits, so it gives `undefined`.
 *
 * @internal
 */
export function useMarkInk(): string | undefined {
	return useMarkScope().state.ink
}
