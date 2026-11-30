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
 * Whether the {@link HeaderActions} that encloses the reader renders a
 * {@link HeaderActionsSlot} (its `slotted` prop), or `false` outside one. The
 * server render knows it, but the element of the slot comes only after the
 * mount. {@link useHeaderActionsSlotted} reads it.
 *
 * @internal
 */
export const [HeaderActionsSlottedContext, useHeaderActionsSlotted] = createContext<boolean>(
	'HeaderActionsSlotted',
	{ default: false },
)
