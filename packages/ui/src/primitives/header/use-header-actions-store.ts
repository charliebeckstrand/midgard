'use client'

import { useState } from 'react'
import { createValueStore } from '../../utilities/emitter'
import type { HeaderActionsStore } from './context'

/**
 * Makes the {@link HeaderActionsStore} of a {@link HeaderActions}.
 *
 * @returns A store that keeps its identity for the mount. Pass it into
 * {@link HeaderActionsContext}.
 *
 * @remarks
 * A store, not state: the element arrives after the first commit, and only the
 * widget that reads it renders again.
 *
 * @internal
 */
export function useHeaderActionsStore(): HeaderActionsStore {
	const [store] = useState(() => createValueStore<HTMLElement | null>(null))

	return store
}
