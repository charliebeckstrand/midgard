import { cacheLife } from 'next/cache'
import type { Album, CatalogCover, Pressing, Release, SharedRecord, Track } from '../types'
import { albumQuery, searchQuery } from '../utilities/catalog-query'
import { findCover } from './cover-archive'
import { SEARCH_LIMIT, readMusicBrainz } from './musicbrainz-client'
import {
	readAlbumTracks,
	readAlbums,
	readCoveredPressings,
	readRelease,
} from './musicbrainz-reader'
import type { Priority } from './request-queue'

/** The releases of an album whose tracks one request reads. Nearly every release of an album lists the same tracks, and the answer for more is slow. */
const TRACK_RELEASES = 25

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

/** The tracks of an album. `priority` has no default, because an argument that a call leaves out gives a second entry of the cache. */
async function readTracksOfAlbum(albumId: string, priority: Priority): Promise<Track[]> {
	'use cache'

	// The tracks change as seldom as a release does.
	cacheLife('days')

	return readAlbumTracks(
		await readMusicBrainz(
			'release',
			{ 'release-group': albumId, inc: 'recordings', limit: String(TRACK_RELEASES) },
			priority,
		),
	)
}

/**
 * The tracks of an album, for a record whose pressing the catalog does not have
 * or lists with no tracks.
 */
export async function getAlbumTracks(albumId: string): Promise<Track[]> {
	return readTracksOfAlbum(albumId, 'reader')
}

/** One release, as the reader gives it. A release changes only when a person corrects it. `priority` is as in {@link readTracksOfAlbum}. */
async function getCatalogRelease(id: string, priority: Priority) {
	'use cache'

	cacheLife('days')

	return readRelease(
		await readMusicBrainz(
			`release/${id}`,
			{ inc: 'artist-credits+labels+recordings+release-groups+genres' },
			priority,
		),
	)
}

/**
 * The tracks of a record of the collection: those of its pressing. With no
 * pressing, or with one that lists none, they are those of the album. A record
 * that the catalog does not have, or no longer has, gives none.
 */
export async function getRecordTracks(
	{ releaseId, releaseGroupId }: Pick<SharedRecord, 'releaseId' | 'releaseGroupId'>,
	priority: Priority = 'reader',
): Promise<Track[]> {
	const held = releaseId === undefined ? undefined : await getCatalogRelease(releaseId, priority)

	if (held && held.release.tracks.length > 0) return held.release.tracks

	const albumId = releaseGroupId ?? held?.release.albumId

	return albumId === undefined ? [] : readTracksOfAlbum(albumId, priority)
}

/**
 * One release with its tracks and its cover, or `null` for no such vinyl
 * record. A release with no picture of its own takes the cover of its album.
 */
export async function getRelease(id: string): Promise<Release | null> {
	const held = await getCatalogRelease(id, 'reader')

	if (held === undefined) return null

	const { release, hasCover } = held

	const cover: CatalogCover | undefined = hasCover
		? { kind: 'release', id }
		: // A record is complete without a cover, so a failure of the archive does not fail the read.
			await findCover([{ kind: 'release-group', id: release.albumId }]).catch(() => undefined)

	return { ...release, cover }
}
