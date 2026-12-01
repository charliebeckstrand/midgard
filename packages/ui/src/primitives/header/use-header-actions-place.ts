'use client'

import { use, useSyncExternalStore } from 'react'
import { noopSubscribe } from '../../utilities/noop'
import { HeaderActionsHeldContext } from './context'
import { useHeaderActions } from './use-header-actions'

/**
 * Where a widget in a {@link HeaderActions} puts its controls. `'host'` gives
 * the element of the slot, for a portal. `'inline'` keeps the controls in the
 * layout of the widget. `'held'` shows no controls.
 *
 * @internal
 */
export type HeaderActionsPlace =
	| { place: 'host'; element: HTMLElement }
	| { place: 'inline' | 'held'; element: null }

const inline: HeaderActionsPlace = { place: 'inline', element: null }

const held: HeaderActionsPlace = { place: 'held', element: null }

const never = () => false

const always = () => true

/**
 * The one rule for where a widget puts its controls in a box with a header row.
 *
 * - When the slot gives its element, the controls go to the slot.
 * - Until a `slotted` box commits its first mount, the controls are held. The
 *   element of the slot comes only in that commit, so the server render shows
 *   no copy in the widget, and the controls do not move at hydration.
 * - Else, the controls stay in the widget. A `slotted` box that renders no slot
 *   thus keeps the controls after the mount.
 *
 * @returns The place of the controls.
 *
 * @internal
 */
export function useHeaderActionsPlace(): HeaderActionsPlace {
	const element = useHeaderActions()

	const store = use(HeaderActionsHeldContext)

	const isHeld = useSyncExternalStore(
		store?.subscribe ?? noopSubscribe,
		store?.get ?? never,
		store ? always : never,
	)

	if (element) return { place: 'host', element }

	return isHeld ? held : inline
}
