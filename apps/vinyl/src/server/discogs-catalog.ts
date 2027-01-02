import type { Album, Release } from '../types'
import { singleId } from '../utilities/is-id'
import { readBarcode } from '../utilities/read-barcode'
import { fillLengths } from '../utilities/track-lengths'
import type { Credential } from './account'
import { heldAlbumYear, keepAlbumYear } from './album-years'
import { askDiscogs, canReadAhead } from './discogs-client'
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

/** What a read of the catalog asks for, and the credential that signs it. */
type CatalogKey = { credential: Credential; value: string }

/** The catalog is the same for each reader, so they share one answer. */
const catalogName = ({ value }: CatalogKey) => value

async function search(
	credential: Credential,
	query: Record<string, string>,
	signal?: AbortSignal,
): Promise<ResultJson[]> {
	const answer = await askDiscogs(credential, 'database/search', {
		signal,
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
const searchText = remember(
	SEARCH_SPAN,
	async ({ credential, value: text }: CatalogKey, signal) => {
		const lists = await Promise.all([
			search(credential, { q: text }, signal),
			search(credential, { q: text, sort: 'have', sort_order: 'desc' }, signal),
		])

		return [...new Map(lists.flat().map((result) => [result.id, result])).values()]
	},
	catalogName,
)

/** The albums that match what the reader typed or scanned, the best match first. */
export async function searchAlbums(
	credential: Credential,
	text: string,
	signal?: AbortSignal,
): Promise<Album[]> {
	const query = text.trim().slice(0, MAX_LENGTH)

	const words = searchWords(query)

	if (words.length === 0) return []

	const barcode = readBarcode(query)

	const scanned = barcode === null ? [] : await search(credential, { barcode }, signal)

	if (scanned.length > 0) return readAlbums(byOwners(scanned))

	// The full text can share a read in progress but needs a new read after it ends.
	const found = await searchText({ credential, value: query }, 'refresh', signal)

	const scored = scoredResults(found, words)

	const shorter = query.split(/\s+/).slice(0, -1).join(' ')

	// One word with a sign in it, such as `blink-182`, has no shorter text with a word.
	if (searchWords(shorter).length === 0 || scored.some(({ named }) => named === words.length)) {
		return readAlbums(byRelevance(scored))
	}

	// Discogs finds whole words only, and a search does not wait for the end of the last word.
	const others = await searchText({ credential, value: shorter }, undefined, signal)

	// Keep the result of the full search when both searches find the same pressing.
	const seen = new Set(found.map(({ id }) => id))

	const extra = others.filter(({ id }) => !seen.has(id))

	return readAlbums(byRelevance([...scored, ...scoredResults(extra, words)]))
}

/** The vinyl pressings of one album, those that most people have first, or `null` for no such album. */
export async function getAlbum(credential: Credential, id: string): Promise<Album | null> {
	const single = singleId(id)

	if (single !== undefined) {
		const release = await getRelease(credential, single)

		if (release === null) return null

		const { title, artist, cover } = release

		return { id, title, artist, cover, pressings: [release] }
	}

	const results = byOwners(await search(credential, { master_id: id }))

	const [album] = readAlbums(results)

	return album ? { ...album, id, pressings: results.map(readPressing) } : null
}

/** How long the server keeps a pressing or the tracks of a master, in milliseconds. The terms of Discogs allow six hours. */
const RELEASE_SPAN = 60 * 60 * 1000

const getPressing = remember(
	RELEASE_SPAN,
	async ({ credential, value: id }: CatalogKey) => {
		const answer = (await askDiscogs(credential, `releases/${id}`)) as ReleaseJson | null

		return answer === null ? null : readRelease(answer)
	},
	catalogName,
)

const getMasterTracks = remember(
	RELEASE_SPAN,
	async ({ credential, value: id }: CatalogKey) => {
		const readAt = Date.now()

		const master = (await askDiscogs(credential, `masters/${id}`)) as Pick<
			ReleaseJson,
			'tracklist' | 'year'
		> | null

		keepAlbumYear(id, master?.year, readAt)

		return readTracks(master?.tracklist)
	},
	catalogName,
)

/**
 * One pressing with its tracks and its cover, or `null` for no such release.
 * A pressing that lists no tracks has those of its master, and one that lists no lengths
 * has the lengths of its master. Keep the reads separate so that a later pressing does not
 * extend the life of those tracks.
 */
export async function getRelease(credential: Credential, id: string): Promise<Release | null> {
	const release = await getPressing({ credential, value: id })

	if (
		release === null ||
		release.tracks.some(({ seconds }) => seconds !== undefined) ||
		singleId(release.albumId) !== undefined
	)
		return release

	const master = getMasterTracks({ credential, value: release.albumId })

	if (release.tracks.length === 0) return { ...release, tracks: await master }

	// The tracks are of use with no length, so a failure of the master does not hide them.
	return { ...release, tracks: fillLengths(release.tracks, await master.catch(() => [])) }
}

/**
 * The years when the albums came out first, by their ids. It leaves out each album that Discogs has
 * no room for now. It also leaves out an album whose read fails, and fails only when it has no year to give.
 */
export async function readAlbumYears(
	credential: Credential,
	ids: readonly string[],
): Promise<Record<string, number | null>> {
	// Each read takes its turn when it starts, so the next check counts it.
	const reads = ids.map((id) =>
		heldAlbumYear(id) === undefined && canReadAhead(credential)
			? getMasterTracks({ credential, value: id }, 'refresh')
			: undefined,
	)

	const results = await Promise.allSettled(reads)

	const years = ids
		.map((id) => [id, heldAlbumYear(id)] as const)
		.filter((one): one is [string, number | null] => one[1] !== undefined)

	const failure = results.find(({ status }) => status === 'rejected')

	// A token that the user took back fails each read, and the error ends the session.
	if (years.length === 0 && failure?.status === 'rejected') throw failure.reason

	return Object.fromEntries(years)
}
