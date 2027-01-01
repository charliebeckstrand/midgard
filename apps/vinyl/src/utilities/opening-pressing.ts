import type { Pressing, VinylRecord } from '../types'
import { sortPressings } from './pressing-text'
import { readerCountry } from './reader-country'

/**
 * The pressing that an album opens on. Of those that the search or the scan matched, one
 * that the collection holds comes first, and then one from the country of the reader.
 */
export function openingPressing(
	matches: readonly Pressing[],
	held: readonly VinylRecord[] | undefined,
): Pressing | undefined {
	const owned = new Set(held?.map(({ releaseId }) => releaseId))

	const sorted = sortPressings(matches, readerCountry())

	return sorted.find(({ id }) => owned.has(id)) ?? sorted[0]
}
