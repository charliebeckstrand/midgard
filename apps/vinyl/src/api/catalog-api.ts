import type { Album, Release } from '../types'
import { readAnswer } from './read-answer'

/** The calls of the browser to the catalog. The route handlers of the app (`app/api/catalog`) read it from Discogs. */

/** The albums that match `text`: a title, an artist, a catalog number, or a barcode. */
export function searchCatalog(text: string, signal?: AbortSignal): Promise<Album[]> {
	return readAnswer(`/api/catalog/search?${new URLSearchParams({ q: text })}`, { signal })
}

/** One album with its vinyl pressings, 100 at most. */
export function fetchAlbum(id: string, signal?: AbortSignal): Promise<Album> {
	return readAnswer(`/api/catalog/albums/${id}`, { signal })
}

/** One pressing with its tracks, its genres, and its cover. */
export function fetchRelease(id: string, signal?: AbortSignal): Promise<Release> {
	return readAnswer(`/api/catalog/releases/${id}`, { signal })
}

/** As {@link fetchRelease}, before the reader asks. It gives nothing while Discogs has no room for it. */
export function fetchReleaseAhead(id: string, signal?: AbortSignal): Promise<Release | undefined> {
	return readAnswer(`/api/catalog/releases/${id}?ahead`, { signal })
}
