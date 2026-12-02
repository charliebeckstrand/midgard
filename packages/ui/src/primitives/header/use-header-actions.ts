'use client'

import { use, useLayoutEffect, useSyncExternalStore } from 'react'
import { noopSubscribe } from '../../utilities/noop'
import { HeaderActionsContext } from './context'

const none = () => null

/**
 * Gives the state of the controls of a widget to the header row of the box
 * around it. The header row of a `slotted` {@link HeaderActions} draws the
 * controls, and reads the state with {@link useHeaderActionsValue}. A
 * `slotted` box can also show no controls, as a dashboard tile in edit mode
 * does.
 *
 * @param controls - The state that the controls in the header row act on, or
 * `null` to give nothing. A copy of the widget that has no controls, such as a
 * fullscreen copy, gives `null`, so it does not clear the state of the widget.
 * @returns Whether the box takes the controls: the box is `slotted`, and the
 * widget gives a state. When it does, the widget draws no copy of them. The
 * value is the same in the server render and in the hydration render, so the
 * markup does not change at hydration.
 *
 * @example
 * ```tsx
 * const hosted = useHeaderActions(menu)
 *
 * return hosted ? null : <MenuButton menu={menu} />
 * ```
 */
export function useHeaderActions<T>(controls: T | null): boolean {
	const scope = use(HeaderActionsContext)

	const slotted = scope?.slotted ?? false

	const store = scope?.store

	const hosted = slotted && controls !== null

	useLayoutEffect(() => {
		if (!hosted || !store) return

		store.set(controls)

		// A widget clears only its own state, so it never clears the state that
		// another widget gave after it.
		return () => {
			if (store.get() === controls) store.set(null)
		}
	}, [hosted, store, controls])

	return hosted
}

/**
 * The state that the widget in the box gives to its controls in the header row
 * with {@link useHeaderActions}. It is `null` outside a {@link HeaderActions},
 * in the server render, in the hydration render, and until the widget mounts.
 * The controls then draw the same markup from what the box names.
 *
 * @remarks
 * The store holds what the widget gives, with no check of its type. The
 * controls and the widget of one module pair up, as `ChartHeaderActions` and
 * a chart do.
 */
export function useHeaderActionsValue<T>(): T | null {
	const store = use(HeaderActionsContext)?.store

	return useSyncExternalStore(
		store?.subscribe ?? noopSubscribe,
		store?.get ?? none,
		none,
	) as T | null
}
