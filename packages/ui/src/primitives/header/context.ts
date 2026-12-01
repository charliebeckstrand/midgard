'use client'

import { createContext } from '../../core/create-context'
import type { ValueStore } from '../../utilities/emitter'

/**
 * The store of the element in the header row of a box, or `null` while the box
 * shows no header row. {@link HeaderActionsSlot} gives it the element, and
 * {@link useHeaderActions} reads it. {@link useHeaderActionsStore} makes it.
 *
 * @internal
 */
export type HeaderActionsStore = ValueStore<HTMLElement | null>

/**
 * Carries the {@link HeaderActionsStore} of the {@link HeaderActions} that
 * encloses the reader, or `null` outside one. A reader takes it with `use`.
 *
 * @internal
 */
export const [HeaderActionsContext] = createContext<HeaderActionsStore | null>('HeaderActions', {
	default: null,
})

/**
 * The store of whether the {@link HeaderActions} that encloses the reader holds
 * its widgets back from the content, or `null` for a box that does not set
 * `slotted` and outside one. The store reads `true` until the box commits its
 * first mount: in the server render, in the hydration render, and in the
 * first render on the client. {@link useHeaderActionsPlace} reads it.
 *
 * @remarks
 * A store, not a value: the release changes no context, so it reaches no
 * boundary that did not hydrate yet.
 *
 * @internal
 */
export const [HeaderActionsHeldContext] = createContext<ValueStore<boolean> | null>(
	'HeaderActionsHeld',
	{ default: null },
)
