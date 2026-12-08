'use client'

import { useLazyModule } from '../../hooks/use-lazy-module'
import { createLazyModule } from '../../utilities/lazy-module'
import type { ListDndParts } from './list-dnd'

/** The parts of the pointer drag, which load in a chunk of their own. */
const dndParts = createLazyModule(() => import('./list-dnd').then((module) => module.ListDnd))

/**
 * Loads the module of the parts of the pointer drag one time. Each later call gets the same
 * promise. If the load fails, the next call tries again.
 *
 * @internal
 */
export function loadListDnd(): Promise<ListDndParts> {
	return dndParts.load()
}

/**
 * The parts of the pointer drag of a reorderable {@link List}, or `undefined`
 * until their module arrives.
 *
 * When `enabled` is `true`, the hook loads the module after the list mounts.
 * Until the module arrives, the list renders a plain `<ul>`, and the keyboard
 * reorder works. A pointer drag starts after the module arrives. When the
 * module arrives, the `<ul>` moves into the sortable context of dnd-kit, and
 * React mounts the rows again. `useListKeepFocus` then gives the focus of a row
 * to the same control of its new row. When the module has arrived before the
 * list mounts, the list renders the parts in its first render, except in a
 * hydration render, which matches the server markup.
 *
 * The hook starts the load one time for each mount. If that load fails, the
 * hook does not try again. The error goes on as an unhandled rejection, so it
 * reaches the error reporting of the app. The list stays a plain `<ul>`, the
 * keyboard reorder works, and a pointer drag does not start. A later load that
 * is successful heals the list: for example, when a different reorderable list
 * mounts, or when this list mounts again.
 *
 * @internal
 */
export function useListDnd(enabled: boolean): ListDndParts | undefined {
	const parts = useLazyModule(dndParts, enabled)

	return enabled ? (parts ?? undefined) : undefined
}
