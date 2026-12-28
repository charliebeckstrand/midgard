import { unwrap } from 'shared/auth'
import type { Album, CatalogMatch, MatchQuery, Pressing, Release, Track } from '../types'

/**
 * The calls of the browser to the catalog. The route handlers of the app
 * (`app/api/catalog`) read it from MusicBrainz.
 */

/** Reads one path of the catalog in the form that `unwrap` takes. */
async function readCatalog<T>(path: string, init?: RequestInit) {
	const response = await fetch(`/api/catalog/${path}`, init)

	if (!response.ok) return { error: { message: 'MusicBrainz is busy.' }, response }

	return { data: (await response.json()) as T, response }
}

/** The albums that match `text`: a title, an artist, a catalog number, or a barcode. */
export async function searchCatalog(text: string, signal?: AbortSignal): Promise<Album[]> {
	return unwrap(readCatalog<Album[]>(`search?${new URLSearchParams({ q: text })}`, { signal }))
}

/** One album with its vinyl pressings, 100 at most. */
export async function fetchAlbum(id: string, signal?: AbortSignal): Promise<Album> {
	return unwrap(readCatalog<Album>(`albums/${id}`, { signal }))
}

/** The vinyl pressings of an album that have a cover of their own. */
export async function fetchCoveredPressings(
	albumId: string,
	signal?: AbortSignal,
): Promise<Pressing[]> {
	return unwrap(readCatalog<Pressing[]>(`albums/${albumId}/covers`, { signal }))
}

/** The tracks of an album, as one of its releases lists them. */
export async function fetchAlbumTracks(albumId: string, signal?: AbortSignal): Promise<Track[]> {
	return unwrap(readCatalog<Track[]>(`albums/${albumId}/tracks`, { signal }))
}

/** One pressing with its tracks, its genres, and its cover. */
export async function fetchRelease(id: string, signal?: AbortSignal): Promise<Release> {
	return unwrap(readCatalog<Release>(`releases/${id}`, { signal }))
}

/** Which record {@link fetchCatalogTracks} reads the tracks of. At least one of the ids is present. */
export type CatalogTracksQuery = {
	/** The id of the pressing. */
	releaseId?: string
	/** The id of the album. */
	releaseGroupId?: string
	/** Whether no reader waits for the answer. Then each other request to the catalog goes first. */
	background?: boolean
}

/** The tracks that the catalog has for a record of the user: those of its pressing, or else of its album. */
export async function fetchCatalogTracks(
	{ releaseId, releaseGroupId, background = false }: CatalogTracksQuery,
	signal?: AbortSignal,
): Promise<Track[]> {
	const query = new URLSearchParams({
		...(releaseId && { release: releaseId }),
		...(releaseGroupId && { album: releaseGroupId }),
		...(background && { background: '' }),
	})

	return unwrap(readCatalog<Track[]>(`tracks?${query}`, { signal }))
}

/** The tracks that the catalog has for a record of a shared collection. It needs no session. */
export async function fetchSharedCatalogTracks(
	id: string,
	recordId: string,
	signal?: AbortSignal,
): Promise<Track[]> {
	return unwrap(readCatalog<Track[]>(`collections/${id}/tracks/${recordId}`, { signal }))
}

/** What the catalog tells of up to `MATCH_LIMIT` records of a file, in their order, with `null` for one that it does not know. */
export async function fetchMatches(
	queries: readonly MatchQuery[],
	signal?: AbortSignal,
): Promise<(CatalogMatch | null)[]> {
	return unwrap(
		readCatalog<(CatalogMatch | null)[]>('matches', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(queries),
			signal,
		}),
	)
}
