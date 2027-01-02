'use client'

import type { QueryClient } from '@tanstack/react-query'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAlbumYears } from '../api/catalog-api'
import { useSharedId } from '../hooks/use-shared-id'
import type { VinylRecord } from '../types'
import { ALBUMS_LIMIT } from '../utilities/albums-limit'
import { recordKeys } from './records-queries'

/** The time between two requests while some albums have no year yet, in milliseconds. */
const NEXT_PART = 15_000

/** The albums that the server has not read yet, each one once. */
function unreadAlbums(records: readonly VinylRecord[] = []): string[] {
	const unread = records.filter(({ albumYear }) => albumYear === undefined)

	return [...new Set(unread.map(({ albumId }) => albumId))]
}

/** Reads the years of the next albums, and puts them in the list on the page. */
async function readNextYears(client: QueryClient, signal: AbortSignal): Promise<null> {
	const ids = unreadAlbums(client.getQueryData(recordKeys.list)).slice(0, ALBUMS_LIMIT)

	if (ids.length === 0) return null

	const years = await fetchAlbumYears(ids, signal)

	// Each write starts the time to the next refresh of the list again, so a write must add a year.
	if (Object.keys(years).length === 0) return null

	const list = client.getQueryState(recordKeys.list)

	// A write makes a list valid. After a change that failed, the next change must read the list again.
	if (list === undefined || list.isInvalidated) return null

	client.setQueryData<VinylRecord[]>(
		recordKeys.list,
		(held) =>
			held?.map((record) => {
				const albumYear = years[record.albumId]

				return albumYear === undefined ? record : { ...record, albumYear }
			}),
		// The years do not make the list newer, so its next refresh keeps its time.
		{ updatedAt: list.dataUpdatedAt },
	)

	return null
}

/**
 * Reads the year of each album of the user's collection, some at a time, until the list on the
 * page has them all. A failure shows nothing, because the page then uses the year of the pressing.
 * A visitor gets only the years that the server knows, because all guests share the requests of the app.
 */
export function useAlbumYears(records: readonly VinylRecord[]): void {
	const client = useQueryClient()

	const isShared = useSharedId() !== undefined

	useQuery({
		queryKey: ['album-years'],
		queryFn: ({ signal }) => readNextYears(client, signal),
		enabled: !isShared && unreadAlbums(records).length > 0,
		refetchInterval: NEXT_PART,
	})
}
