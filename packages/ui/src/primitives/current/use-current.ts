'use client'

import { use } from 'react'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { CurrentStoreContext } from './context'

/**
 * Reads whether `value` is the current value of the nearest
 * {@link CurrentRoot}, and the change handler of that root.
 *
 * @returns `current`, which is `false` for an unvalued item or outside a root,
 * and `onValueChange`.
 *
 * @remarks
 * The item subscribes to its own value in the {@link CurrentStore} of the
 * root. It therefore renders only when its own `current` changes.
 *
 * @internal
 */
export function useCurrentItem(value: string | undefined): {
	current: boolean
	onValueChange: ((value: string | null) => void) | undefined
} {
	const store = use(CurrentStoreContext)

	const current = useKeyedValue(store?.current ?? null, value, false)

	return { current, onValueChange: store?.onValueChange }
}
