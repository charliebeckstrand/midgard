import { sameElements } from '../../utilities/same-elements'

/**
 * Merges the values that a group holds into the values that it held before, so
 * that a value that is checked again goes back to its place.
 *
 * @param known - Each value that the group held, in order.
 * @param held - The values that the group holds now.
 * @returns A list that has `held` in its own order. A new value goes last. When
 * `held` has the known values in another order, a value from outside came in, so
 * `held` comes first and the other known values follow.
 * @internal
 */
export function mergeOrder<T>(known: readonly T[], held: readonly T[]): readonly T[] {
	const merged = [...known, ...held.filter((entry) => !known.includes(entry))]

	const kept = merged.filter((entry) => held.includes(entry))

	if (sameElements(kept, held)) return merged

	return [...held, ...known.filter((entry) => !held.includes(entry))]
}
