'use client'

import { type ReactNode, useMemo } from 'react'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'
import {
	CurrentContext,
	type CurrentStore,
	CurrentStoreContext,
	SharedCurrentContext,
	useSharedCurrent,
} from './context'
import { useCurrentState } from './use-current-state'

/** Props for {@link CurrentRoot}: the controlled or uncontrolled current value of a root. @internal */
export type CurrentRootProps = {
	/** Controlled current value. `undefined` leaves it uncontrolled; `null` keeps it controlled with none current (CONVENTIONS §7.3). */
	value?: string | null
	/** Initial current value when uncontrolled. */
	defaultValue?: string
	/** Fires with the newly current value, or `null` once none is current. */
	onValueChange?: (value: string | null) => void
	children?: ReactNode
}

/**
 * The owner of the current-item cascade of one root, such as `Tabs`, `Nav`,
 * or `Sidebar`. It gives {@link CurrentContext} to the panels and a
 * {@link CurrentStore} to the items.
 *
 * @remarks
 * Each item subscribes to its own value in the store. A change therefore
 * renders only the item that stops being current and the item that becomes
 * current. The store publishes the value in a layout effect.
 *
 * A layout that renders copies of one root gives a
 * {@link SharedCurrentContext}. An uncontrolled root in it keeps its value
 * there, so each copy marks the same item. Before the first change,
 * `defaultValue` gives the value. The root removes the shared value from its
 * subtree, so a nested root keeps its own value.
 *
 * @internal
 */
export function CurrentRoot({ value, defaultValue, onValueChange, children }: CurrentRootProps) {
	const shared = useSharedCurrent()

	const sharedValue = value === undefined ? shared : undefined

	const context = useCurrentState(
		sharedValue
			? {
					value: sharedValue.value === undefined ? defaultValue : sharedValue.value,
					onValueChange: (next) => {
						sharedValue.setValue(next)

						onValueChange?.(next)
					},
				}
			: { value, defaultValue, onValueChange },
	)

	const current = useKeyedStore(context.value, keyMatcher)

	const store = useMemo<CurrentStore>(
		() => ({ current, onValueChange: context.onValueChange }),
		[current, context.onValueChange],
	)

	return (
		<CurrentContext value={context}>
			<CurrentStoreContext value={store}>
				<SharedCurrentContext value={undefined}>{children}</SharedCurrentContext>
			</CurrentStoreContext>
		</CurrentContext>
	)
}
