'use client'

import { useCallback, useLayoutEffect, useRef } from 'react'
import { sameElements } from '../utilities/same-elements'

/**
 * Merges the values that a control holds into the values that it held before, so
 * that a value that comes back goes to its place.
 *
 * @param known - Each value that the control held, in order.
 * @param held - The values that the control holds now.
 * @returns A list that has `held` in its own order. A new value goes last. When
 * `held` has the known values in another order, a value from outside came in, so
 * `held` comes first and the other known values follow.
 */
function mergeOrder<T>(known: readonly T[], held: readonly T[]): readonly T[] {
	const knownSet = new Set(known)

	const heldSet = new Set(held)

	const merged = [...known, ...held.filter((entry) => !knownSet.has(entry))]

	const kept = merged.filter((entry) => heldSet.has(entry))

	if (sameElements(kept, held)) return merged

	return [...held, ...known.filter((entry) => !heldSet.has(entry))]
}

/**
 * Remembers the order of the values that a multiple choice held, and gives a
 * value that comes back its place. A bound Form field compares its list in
 * order, so it is then clean again when the reader restores the default choice.
 *
 * @param held - The values that the control holds, or `undefined` when it holds
 * no list.
 * @returns `add(list, item)`: a copy of `list` with `item` in its place, or last
 * when the control never held it. It keeps its identity.
 * @remarks Only a value that the control held gets a place, so a value that a
 * controlled parent refuses gets none.
 * @internal
 */
export function useToggleOrder<T>(held: readonly T[] | undefined) {
	const order = useRef<readonly T[]>([])

	useLayoutEffect(() => {
		if (held) order.current = mergeOrder(order.current, held)
	}, [held])

	return useCallback((list: readonly T[], item: T): T[] => {
		const known = mergeOrder(order.current, list)

		const all = known.includes(item) ? known : [...known, item]

		const next = new Set(list).add(item)

		return all.filter((entry) => next.has(entry))
	}, [])
}
