import { unwrap } from 'shared/auth'
import type { Album, AlbumSearch, Release } from '../types'

/**
 * The calls of the browser to the catalog. The route handlers of the app
 * (`app/api/catalog`) read it from MusicBrainz.
 */

/** Reads one path of the catalog in the form that `unwrap` takes. */
async function readCatalog<T>(path: string, signal?: AbortSignal) {
	const response = await fetch(`/api/catalog/${path}`, { signal })

	if (!response.ok) return { error: { message: 'MusicBrainz is busy.' }, response }

	return { data: (await response.json()) as T, response }
}

/** The albums that match `text`: a title, an artist, a catalog number, or a barcode. */
export async function searchCatalog(text: string, signal?: AbortSignal): Promise<AlbumSearch> {
	return unwrap(readCatalog<AlbumSearch>(`search?${new URLSearchParams({ q: text })}`, signal))
}

/** One album with its vinyl pressings, 100 at most. */
export async function fetchAlbum(id: string, signal?: AbortSignal): Promise<Album> {
	return unwrap(readCatalog<Album>(`albums/${id}`, signal))
}

/** One pressing with its tracks, its genres, and its cover. */
export async function fetchRelease(id: string, signal?: AbortSignal): Promise<Release> {
	return unwrap(readCatalog<Release>(`releases/${id}`, signal))
}
