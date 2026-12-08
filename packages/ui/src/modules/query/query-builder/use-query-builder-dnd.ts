'use client'

import { useLazyModule } from '../../../hooks/use-lazy-module'
import { createLazyModule } from '../../../utilities/lazy-module'
import type { QueryBuilderDndParts } from './query-builder-dnd'

/** The parts of the pointer drag, which load in a chunk of their own. */
const dndParts = createLazyModule(() =>
	import('./query-builder-dnd').then((module) => module.QueryBuilderDnd),
)

/**
 * The parts of the pointer drag of a builder that reorders, or `undefined`
 * until their module arrives.
 *
 * When `enabled` is `true`, the hook loads the module after the builder
 * mounts. Until the module arrives, the builder renders the same markup, the
 * keys and the move menu move a node, and a pointer starts no drag. When the
 * module arrives, the tree of the builder mounts again in the board of the
 * drag, and the builder keeps the focus on the same control
 * (`useQueryBuilderKeepFocus`).
 *
 * If the load fails, the error goes on as an unhandled rejection, so it reaches
 * the error reporting of the app. The builder stays as it was, and a pointer
 * starts no drag.
 *
 * @internal
 */
export function useQueryBuilderDnd(enabled: boolean): QueryBuilderDndParts | undefined {
	const parts = useLazyModule(dndParts, enabled)

	return enabled ? (parts ?? undefined) : undefined
}

/**
 * Loads the module of the pointer drag one time. Each later call gets the same
 * promise. If the load fails, the next call tries again.
 *
 * @internal
 */
export function loadQueryBuilderDnd(): Promise<QueryBuilderDndParts> {
	return dndParts.load()
}
