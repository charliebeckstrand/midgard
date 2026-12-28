'use client'

import type { QueryClient } from '@tanstack/react-query'
import {
	QueryObserver,
	keepPreviousData,
	queryOptions,
	skipToken,
	useQuery,
} from '@tanstack/react-query'
import { useState } from 'react'
import { RequestError } from 'shared/auth'
import {
	fetchAlbum,
	fetchAlbumTracks,
	fetchCatalogTracks,
	fetchCoveredPressings,
	fetchMatches,
	fetchRelease,
	fetchSharedCatalogTracks,
	searchCatalog,
} from '../api/catalog-api'
import type { CatalogMatch, MatchQuery, Release, VinylRecord } from '../types'
import { MATCH_LIMIT } from '../utilities/catalog-query'

/** The query keys, in one place, so a reader and a writer name the same entry. */
export const catalogKeys = {
	search: (text: string) => ['catalog', 'search', text] as const,
	album: (id: string) => ['catalog', 'album', id] as const,
	covers: (albumId = '') => ['catalog', 'covers', albumId] as const,
	tracks: (albumId = '') => ['catalog', 'tracks', albumId] as const,
	release: (id = '') => ['catalog', 'release', id] as const,
	record: (releaseId = '', albumId = '', background = false) =>
		['catalog', 'record', releaseId, albumId, { background }] as const,
	shared: (id: string, recordId: string) => ['catalog', 'shared', id, recordId] as const,
	matches: (queries: readonly MatchQuery[]) => ['catalog', 'matches', queries] as const,
}

/** How many times the browser asks a busy catalog again: for about two minutes, while the reader still looks at the page. */
const RETRIES = 10

/** The wait before the first new try, in milliseconds. It gives a busy catalog a rest, because the server asked it a moment ago. */
const FIRST_WAIT_MS = 2000

/** The longest wait before a new try, in milliseconds. A longer one leaves a page that says it tries again and does nothing. */
const LONGEST_WAIT_MS = 15_000

/**
 * The options of each query of the catalog. MusicBrainz is often busy for some
 * seconds, so a query tries again for longer than the queries of the gateway
 * do. The page says that it tries again. The catalog changes slowly, so an
 * answer stays fresh for an hour.
 */
const CATALOG_OPTIONS = {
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

/** The vinyl pressings of an album that have a cover of their own. A record from an import can have no album in the catalog. */
export function useCoveredPressings(albumId: string | undefined) {
	return useQuery({
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.covers(albumId),
		queryFn:
			albumId === undefined ? skipToken : ({ signal }) => fetchCoveredPressings(albumId, signal),
	})
}

/** The tracks of an album, as one of its releases lists them. No id reads nothing. */
export function useAlbumTracks(albumId: string | undefined) {
	return useQuery({
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.tracks(albumId),
		queryFn: albumId === undefined ? skipToken : ({ signal }) => fetchAlbumTracks(albumId, signal),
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

/** One pressing with its tracks and its cover. A record from an import can have no pressing in the catalog. */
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

/**
 * The query of the tracks that the catalog has for a record of the user. With
 * `background`, each other request to the catalog goes first. The key tells the
 * two apart, so a reader who opens the record does not wait on that request.
 */
export function recordTracksQuery(
	{ releaseId, releaseGroupId }: Pick<VinylRecord, 'releaseId' | 'releaseGroupId'>,
	background = false,
) {
	return {
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.record(releaseId, releaseGroupId, background),
		queryFn: ({ signal }: { signal: AbortSignal }) =>
			fetchCatalogTracks({ releaseId, releaseGroupId, background }, signal),
	}
}

/** The query of the tracks that the catalog has for a record of the shared collection `id`. The catalog answers a visitor only for such a record. */
export function sharedTracksQuery(id: string, recordId: string) {
	return {
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.shared(id, recordId),
		queryFn: ({ signal }: { signal: AbortSignal }) =>
			fetchSharedCatalogTracks(id, recordId, signal),
	}
}

/**
 * What the catalog tells of each record of a file. It reads one part after the
 * other, because MusicBrainz takes one request each second, and `matches` has
 * the answers so far in the order of the records.
 */
export function useMatches(queries: readonly MatchQuery[]) {
	const [matches, setMatches] = useState<(CatalogMatch | null)[]>([])

	const part = queries.slice(matches.length, matches.length + MATCH_LIMIT)

	const { data, isError, failureCount, refetch } = useQuery({
		...CATALOG_OPTIONS,
		queryKey: catalogKeys.matches(part),
		queryFn: part.length === 0 ? skipToken : ({ signal }) => fetchMatches(part, signal),
		// `matches` holds the answer, and nothing reads it from the cache again.
		gcTime: 0,
	})

	if (data !== undefined) setMatches([...matches, ...data])

	return { matches, isMatching: part.length > 0, isError, failureCount, refetch }
}
