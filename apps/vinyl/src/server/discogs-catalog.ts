import type { Album, Release, Track } from '../types'
import { singleId } from '../utilities/is-id'
import { readBarcode } from '../utilities/read-barcode'
import { askDiscogs } from './discogs-client'
import type { ReleaseJson, ResultJson } from './discogs-reader'
import {
	byOwners,
	byRelevance,
	readAlbums,
	readPressing,
	readRelease,
	readTracks,
	scoredResults,
	searchWords,
} from './discogs-reader'
import { remember } from './remember'

/** The most results that Discogs gives in one answer. */
const SEARCH_LIMIT = 100

/** How long a shorter search can use an earlier answer, in milliseconds. */
const SEARCH_SPAN = 10_000

/** The most characters of a search. A title with its artist is shorter. */
const MAX_LENGTH = 200

async function search(query: Record<string, string>): Promise<ResultJson[]> {
	const answer = await askDiscogs('database/search', {
		search: { type: 'release', format: 'Vinyl', per_page: String(SEARCH_LIMIT), ...query },
	})

	return (answer as { results: ResultJson[] } | null)?.results ?? []
}

/**
 * The pressings that match a text: the best matches of Discogs, and those that
 * most people have. The first list alone can hold one album with many
 * pressings, and the second one can miss a small artist. A search for albums
 * would leave out each album whose main release is no vinyl record.
 */
const searchText = remember(SEARCH_SPAN, async (text) => {
	const lists = await Promise.all([
		search({ q: text }),
		search({ q: text, sort: 'have', sort_order: 'desc' }),
	])

	return [...new Map(lists.flat().map((result) => [result.id, result])).values()]
})

/** The albums that match what the reader typed or scanned, the best match first. */
export async function searchAlbums(text: string): Promise<Album[]> {
	const query = text.trim().slice(0, MAX_LENGTH)

	const words = searchWords(query)

	if (words.length === 0) return []

	const barcode = readBarcode(query)

	const scanned = barcode === null ? [] : await search({ barcode })

	if (scanned.length > 0) return readAlbums(byOwners(scanned))

	// The full text can share a read in progress but needs a new read after it ends.
	const found = await searchText(query, 'refresh')

	const scored = scoredResults(found, words)

	const shorter = query.split(/\s+/).slice(0, -1).join(' ')

	// One word with a sign in it, such as `blink-182`, has no shorter text with a word.
	if (searchWords(shorter).length === 0 || scored.some(({ named }) => named === words.length)) {
		return readAlbums(byRelevance(scored))
	}

	// Discogs finds whole words only, and a search does not wait for the end of the last word.
	const others = await searchText(shorter)

	// Keep the result of the full search when both searches find the same pressing.
	const seen = new Set(found.map(({ id }) => id))

	const extra = others.filter(({ id }) => !seen.has(id))

	return readAlbums(byRelevance([...scored, ...scoredResults(extra, words)]))
}

/** The vinyl pressings of one album, those that most people have first, or `null` for no such album. */
export async function getAlbum(id: string): Promise<Album | null> {
	const single = singleId(id)

	if (single !== undefined) {
		const release = await getRelease(single)

		if (release === null) return null

		const { title, artist, cover } = release

		return { id, title, artist, cover, pressings: [release] }
	}

	const results = byOwners(await search({ master_id: id }))

	const [album] = readAlbums(results)

	return album ? { ...album, id, pressings: results.map(readPressing) } : null
}

/** The tracks of an album, or none for an id that is that of a pressing. */
async function getAlbumTracks(id: string): Promise<Track[]> {
	if (singleId(id) !== undefined) return []

	const master = (await askDiscogs(`masters/${id}`)) as Pick<ReleaseJson, 'tracklist'> | null

	return readTracks(master?.tracklist)
}

/** How long the server keeps a release, in milliseconds. The terms of Discogs allow six hours. */
const RELEASE_SPAN = 60 * 60 * 1000

/**
 * One pressing with its tracks and its cover, or `null` for no such release. A
 * pressing that lists no track has those of its album.
 */
export const getRelease = remember(RELEASE_SPAN, async (id): Promise<Release | null> => {
	const answer = (await askDiscogs(`releases/${id}`)) as ReleaseJson | null

	if (answer === null) return null

	const release = readRelease(answer)

	if (release.tracks.length > 0) return release

	return { ...release, tracks: await getAlbumTracks(release.albumId) }
})
