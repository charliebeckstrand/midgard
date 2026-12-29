'use client'

import { useState } from 'react'
import { useAlbum, useRelease } from '../../queries/catalog-queries'
import type { Album, Pressing } from '../../types'
import { sortPressings } from '../../utilities/pressing-text'
import { readerCountry } from '../../utilities/reader-country'

/** The pressings of two reads of one album. The catalog gives the first 100, which can leave out a match. */
function joinPressings(...albums: Album[]): Pressing[] {
	const pressings = albums.flatMap((album) => album.pressings)

	return [...new Map(pressings.map((pressing) => [pressing.id, pressing])).values()]
}

/**
 * The pressing of an album that shows, and the others to choose
 * from. The search can match only some pressings of the album, so the full list
 * loads after the pressing. A pressing that the search matched is the first
 * choice: a catalog number or a barcode names it. Of these, one from the
 * country of the reader comes first.
 *
 * @param album - The album, with the pressings that the search or the scan matched.
 * @param scanned - Whether a scan opened the album.
 */
export function usePressing(album: Album, scanned: boolean) {
	const country = readerCountry()

	const matches = sortPressings(album.pressings, country)

	const [chosen, setChosen] = useState<string>()

	const id = chosen ?? matches[0]?.id ?? ''

	const sameBarcode = scanned && matches.length > 1

	const release = useRelease(id)

	const full = useAlbum(album.id, !sameBarcode && release.isSuccess)

	const pressings =
		full.data && !sameBarcode ? sortPressings(joinPressings(full.data, album), country) : matches

	return {
		pressings,
		/** Whether the full list still loads. It does not when the pressing before it fails. */
		loadingPressings: !sameBarcode && !release.isError && full.isPending,
		/** The pressing that shows. */
		pressing: pressings.find((one) => one.id === id),
		/** The query of everything that the catalog tells about it. */
		release,
		/** Whether the pressings have one barcode, so the scan does not tell which one the reader has. */
		sameBarcode,
		choosePressing: setChosen,
	}
}
