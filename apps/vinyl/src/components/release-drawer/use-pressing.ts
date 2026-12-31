'use client'

import { useState } from 'react'
import { useAlbum, useRelease } from '../../queries/catalog-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { Album, Pressing, VinylRecord } from '../../types'
import { singleId } from '../../utilities/is-id'
import { sortPressings } from '../../utilities/pressing-text'
import { readerCountry } from '../../utilities/reader-country'

/**
 * The first 100 pressings can omit a match or a pressing that the reader chose
 * before a refresh. Keep the saved choice only if both lists omit it.
 */
function joinPressings(full: Album, album: Album, chosen: Pressing | undefined): Pressing[] {
	const pressings = new Map(
		[...full.pressings, ...album.pressings].map((pressing) => [pressing.id, pressing]),
	)

	if (chosen && !pressings.has(chosen.id)) pressings.set(chosen.id, chosen)

	return [...pressings.values()]
}

/** The first owned pressing in match order, or the first match when the reader owns none. */
function preferredPressing(matches: readonly Pressing[], held: readonly VinylRecord[] | undefined) {
	const first = matches[0]

	if (matches.length < 2 || !held?.length) return first

	// Build the set from the shorter list. An album can have more pressings than a small collection.
	if (held.length < matches.length) {
		const owned = new Set(held.map((record) => record.releaseId))

		return matches.find(({ id }) => owned.has(id)) ?? first
	}

	const missing = new Set(matches.map(({ id }) => id))

	for (const { releaseId } of held) {
		if (releaseId === first?.id) return first

		missing.delete(releaseId)
	}

	return matches.find(({ id }) => !missing.has(id)) ?? first
}

/**
 * The pressing of an album that shows, and the others to choose
 * from. The search can match only some pressings of the album, so the full list
 * loads beside the pressing. A pressing that the search matched is the first
 * choice: a catalog number or a barcode names it. Of these, one that the
 * collection holds comes first, and then one from the country of the reader.
 *
 * @param album - The album, with the pressings that the search or the scan matched.
 * @param scanned - Whether a scan opened the album.
 */
export function usePressing(album: Album, scanned: boolean) {
	const country = readerCountry()

	const matches = sortPressings(album.pressings, country)

	const [chosen, setChosen] = useState<Pressing>()

	const held = useHeldRecords()

	const id = chosen?.id ?? preferredPressing(matches, held)?.id ?? ''

	const sameBarcode = scanned && matches.length > 1

	const release = useRelease(id)

	// A release with no master is its own album. Its list has no other pressing.
	const loadPressings = !sameBarcode && singleId(album.id) === undefined

	const full = useAlbum(album.id, loadPressings)

	const pressings =
		full.data && loadPressings
			? sortPressings(joinPressings(full.data, album, chosen), country)
			: matches

	return {
		pressings,
		/** Whether the full list still loads. */
		loadingPressings: loadPressings && !full.isSuccess && full.fetchStatus !== 'idle',
		// A retry can clear the error before it gives an answer. Keep the message until success.
		retryPressings:
			loadPressings && full.errorUpdateCount > 0 && !full.isSuccess
				? () => void full.refetch({ cancelRefetch: false })
				: undefined,
		/** The pressing that shows. */
		pressing: pressings.find((one) => one.id === id),
		/** The query of everything that the catalog tells about it. */
		release,
		/** Whether the pressings have one barcode, so the scan does not tell which one the reader has. */
		sameBarcode,
		choosePressing: (id: string) => setChosen(pressings.find((one) => one.id === id)),
	}
}
