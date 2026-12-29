'use client'

import type { QueryClient } from '@tanstack/react-query'
import { QueryObserver, keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query'
import { RequestError } from 'shared/auth'
import { fetchAlbum, fetchRelease, searchCatalog } from '../api/catalog-api'
import type { Release } from '../types'

/** The query keys, in one place, so a reader and a writer name the same entry. */
export const catalogKeys = {
	search: (text: string) => ['catalog', 'search', text] as const,
	album: (id: string) => ['catalog', 'album', id] as const,
	release: (id = '') => ['catalog', 'release', id] as const,
}

/** How many times the browser asks a busy catalog again: for about two minutes, while the reader still looks at the page. */
const RETRIES = 10

/** The wait before the first new try, in milliseconds. It gives a busy catalog a rest, because the server asked it a moment ago. */
const FIRST_WAIT_MS = 2000

/** The longest wait before a new try, in milliseconds. A longer one leaves a page that says it tries again and does nothing. */
const LONGEST_WAIT_MS = 15_000

/**
 * The options of each query of the catalog. Discogs takes 60 requests in a
 * minute, so a query tries again for longer than the queries of the gateway do.
 * The page says that it tries again. The catalog changes slowly, so an answer
 * stays fresh for an hour.
 */
export const CATALOG_OPTIONS = {
	staleTime: 60 * 60 * 1000,
	retry: (failures: number, error: Error) =>
		failures < RETRIES && !(error instanceof RequestError && error.status < 500),
	retryDelay: (failures: number) => Math.min(FIRST_WAIT_MS * 1.5 ** failures, LONGEST_WAIT_MS),
}

/** The query of a search. A scan reads it outside a render. */
export function albumSearchQuery(text: string) {
	return queryOptions({
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.search(text),
		queryFn: ({ signal }) => searchCatalog(text, signal),
	})
}

/** The albums that match `text`. The albums of the last text stay until the new ones load. */
export function useAlbumSearch(text: string) {
	return useQuery({
		...albumSearchQuery(text),
		enabled: text !== '',
		placeholderData: keepPreviousData,
	})
}

/** An album with its pressings, 100 at most, once it is `active`. */
export function useAlbum(id: string, active: boolean) {
	return useQuery({
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.album(id),
		queryFn: ({ signal }) => fetchAlbum(id, signal),
		enabled: active,
	})
}

/** The query of one pressing. */
function releaseQuery(id: string) {
	return queryOptions({
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.release(id),
		queryFn: ({ signal }) => fetchRelease(id, signal),
	})
}

/** One pressing with its tracks and its cover. No id reads nothing. */
export function useRelease(id = '') {
	return useQuery({ ...releaseQuery(id), enabled: id !== '' })
}

/**
 * One pressing for a write that needs it. The read is the one that a page
 * started, when there is one. It also ends when the reader leaves that page: the
 * client stops a read that nothing observes, so this observes it.
 */
export async function readRelease(client: QueryClient, id: string): Promise<Release> {
	const query = releaseQuery(id)

	const letGo = new QueryObserver(client, query).subscribe(() => {})

	try {
		return await client.ensureQueryData(query)
	} finally {
		letGo()
	}
}
