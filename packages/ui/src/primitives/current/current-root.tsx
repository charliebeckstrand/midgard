'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useControllable } from '../../hooks/use-controllable'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'
import type { CurrentContextValue, CurrentStore, SharedCurrentContextValue } from './context'
import { CurrentContext, CurrentStoreContext } from './context'

/** Props for {@link CurrentRoot}: the controlled or uncontrolled current value of a root. @internal */
export type CurrentRootProps = {
	/** Controlled current value. `undefined` leaves it uncontrolled; `null` keeps it controlled with none current (CONVENTIONS §7.3). */
	value?: string | null
	/** Initial current value when uncontrolled. */
	defaultValue?: string
	/** Fires with the newly current value, or `null` once none is current. */
	onValueChange?: (value: string | null) => void
	/**
	 * The value that the copies of this root share, from
	 * {@link SharedCurrentContext}. An uncontrolled root keeps its value there.
	 */
	shared?: SharedCurrentContextValue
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
 * A layout that renders copies of one root gives the root a `shared` value.
 * An uncontrolled root keeps its value there, so each copy marks the same
 * item. Before the first change, `defaultValue` gives the value.
 *
 * @internal
 */
export function CurrentRoot({
	value,
	defaultValue,
	onValueChange,
	shared,
	children,
}: CurrentRootProps) {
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
			<CurrentStoreContext value={store}>{children}</CurrentStoreContext>
		</CurrentContext>
	)
}

/**
 * Holds the controlled or uncontrolled value of {@link CurrentRoot}. A
 * controlled root with no value holds `null`.
 */
function useCurrentState(props: {
	value?: string | null
	defaultValue?: string
	onValueChange?: (value: string | null) => void
}): CurrentContextValue {
	const [value, setValue] = useControllable({
		value: props.value,
		defaultValue: props.defaultValue,
		onValueChange: props.onValueChange,
	})

	const controlled = useControlledLatch(props.value)

	// `useControllable` folds `null` into `undefined`, and an owner can clear its
	// state to `undefined`. A controlled root with no value has none active, so
	// it does not read as an unvalued context.
	const contextValue = controlled ? (value ?? null) : value

	return useMemo<CurrentContextValue>(
		() => ({ value: contextValue, onValueChange: setValue }),
		[contextValue, setValue],
	)
}
