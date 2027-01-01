'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useTimeout } from 'ui/hooks'
import { catalogKeys } from '../../queries/catalog-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { useReadTracksAhead } from '../../queries/tracks-queries'
import type { Album } from '../../types'
import { openingPressing } from '../../utilities/opening-pressing'

/** How long a row must have the mouse or the highlight before its tracks load, in milliseconds. A key and a move over the rows then cost no request. */
const REST_MS = 150

/**
 * Reads the tracks of the row under the mouse or the highlight of the keyboard, before
 * the reader opens it. An open never waits for the read.
 *
 * @param asked - The text of the catalog search whose albums show, or `undefined` for the collection.
 * @returns The function that takes the id of the row, or `null` for none.
 */
export function useSearchAhead(asked?: string): (id: string | null) => void {
	const client = useQueryClient()

	const held = useHeldRecords()

	const readAhead = useReadTracksAhead()

	const rest = useTimeout()

	const findRow = (id: string) => {
		if (asked === undefined) return held?.find((record) => record.id === id)

		const albums = client.getQueryData<Album[]>(catalogKeys.search(asked))

		const pressing = openingPressing(
			albums?.find((album) => album.id === id)?.pressings ?? [],
			held,
		)

		return pressing && { id, releaseId: pressing.id }
	}

	return (id) => {
		rest.clear()

		const row = id === null ? undefined : findRow(id)

		// After a failure, the viewer reads the tracks itself, and tells about it.
		if (row) rest.set(() => void readAhead(row).catch(() => {}), REST_MS)
	}
}
