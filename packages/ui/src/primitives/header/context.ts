'use client'

import { createContext } from '../../core/create-context'
import type { ValueStore } from '../../utilities/emitter'

/**
 * The scope of a {@link HeaderActions}: whether the box takes the controls of
 * the widget in the box (`slotted`), and the store where the widget
 * puts the state of those controls. {@link useHeaderActions} writes the store,
 * and {@link useHeaderActionsValue} reads it. The store holds `null` until the
 * widget mounts.
 *
 * @internal
 */
export type HeaderActionsContextValue = {
	slotted: boolean
	store: ValueStore<unknown>
}

/**
 * Carries the {@link HeaderActionsContextValue} of the {@link HeaderActions} that
 * encloses the reader, or `null` outside one. A reader takes it with `use`.
 *
 * @internal
 */
export const [HeaderActionsContext] = createContext<HeaderActionsContextValue | null>(
	'HeaderActions',
	{
		default: null,
	},
)
