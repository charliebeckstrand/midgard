import { cacheLife } from 'next/cache'
import type { Album, CatalogCover, Pressing, Release } from '../types'
import { albumQuery, searchQuery } from '../utilities/catalog-query'
import { readAlbums, readCoveredPressings, readRelease } from './musicbrainz-reader'
import { createRequestQueue } from './request-queue'

/** The API of MusicBrainz. It needs no key. */
const MUSICBRAINZ = 'https://musicbrainz.org/ws/2'

/** The covers of the releases of MusicBrainz. */
const COVER_ART_ARCHIVE = 'https://coverartarchive.org'

/** The name of the app and its address, which MusicBrainz asks each client to send. */
const USER_AGENT = 'Vinyl/1.0 ( https://vinyl.ivoryimage.dev )'

/** The most releases that MusicBrainz gives in one answer. */
const SEARCH_LIMIT = 100

/** The time that a request can take, with its body. A search of 100 releases is large, and the reader sees no news of a request until it ends. */
const TIMEOUT_MS = 10_000

/** How many times a request to a busy MusicBrainz starts. The browser goes on after that, because it can tell the reader. */
const TRIES = 3

/** MusicBrainz takes one request each second from one address. */
const nextTurn = createRequestQueue(1100)

/**
 * Reads one resource of MusicBrainz, or `null` for one that does not exist.
 * MusicBrainz answers `503` when it is busy, also to a client that keeps to
 * its limit, so the request then waits for another turn.
 */
async function readMusicBrainz(resource: string, search: Record<string, string>): Promise<unknown> {
	const url = `${MUSICBRAINZ}/${resource}?${new URLSearchParams({ fmt: 'json', ...search })}`

	for (let attempt = 1; ; attempt += 1) {
		await nextTurn()

		const response = await fetch(url, {
			headers: { 'user-agent': USER_AGENT },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})

		if (response.ok) return response.json()

		if (response.status === 404) return null

		if (response.status !== 503 || attempt === TRIES) {
			throw new Error(`MusicBrainz answered ${response.status}.`)
		}
	}
}

/** The albums with a vinyl pressing that matches `query`, in the query language of MusicBrainz. */
async function readSearch(query: string): Promise<Album[]> {
	'use cache'

	// People add records each day, so a search does not stay as long as a record.
	cacheLife('hours')

	return readAlbums(await readMusicBrainz('release', { query, limit: String(SEARCH_LIMIT) }))
}

/** The albums that match what the reader typed or scanned. */
export async function searchAlbums(text: string): Promise<Album[]> {
	const query = searchQuery(text)

	return query === null ? [] : readSearch(query)
}

/** The vinyl pressings of one album, {@link SEARCH_LIMIT} at most, or `null` for no such album. */
export async function getAlbum(id: string) {
	const albums = await readSearch(albumQuery(id))

	return albums[0] ?? null
}

/**
 * The vinyl pressings of an album that have a cover of their own. A search does
 * not tell which ones do, so this reads the releases of the album. It reads the
 * first {@link SEARCH_LIMIT}, which are enough to choose from.
 */
export async function getCoveredPressings(albumId: string): Promise<Pressing[]> {
	'use cache'

	// A person seldom adds a cover, as with the fields of a release.
	cacheLife('days')

	return readCoveredPressings(
		await readMusicBrainz('release', {
			'release-group': albumId,
			inc: 'media',
			limit: String(SEARCH_LIMIT),
		}),
	)
}

/** One release, as the reader gives it. A release changes only when a person corrects it. */
async function getCatalogRelease(id: string) {
	'use cache'

	cacheLife('days')

	return readRelease(
		await readMusicBrainz(`release/${id}`, {
			inc: 'artist-credits+labels+recordings+release-groups+genres',
		}),
	)
}

/** Whether the archive has a cover for an album. It redirects to the picture, or answers `404`. */
async function hasAlbumCover(id: string): Promise<boolean> {
	'use cache'

	cacheLife('days')

	const response = await fetch(`${COVER_ART_ARCHIVE}/release-group/${id}/front`, {
		method: 'HEAD',
		redirect: 'manual',
		signal: AbortSignal.timeout(TIMEOUT_MS),
	})

	if (response.status === 404) return false

	if (response.status >= 400) throw new Error(`The cover archive answered ${response.status}.`)

	return true
}

/**
 * One release with its tracks and its cover, or `null` for no such vinyl
 * record. A release with no picture of its own takes the cover of its album.
 */
export async function getRelease(id: string): Promise<Release | null> {
	const held = await getCatalogRelease(id)

	if (held === undefined) return null

	const { release, hasCover } = held

	const cover: CatalogCover | undefined = hasCover
		? { kind: 'release', id }
		: // A record is complete without a cover, so a failure of the archive does not fail the read.
			(await hasAlbumCover(release.albumId).catch(() => false))
			? { kind: 'release-group', id: release.albumId }
			: undefined

	return { ...release, cover }
}
