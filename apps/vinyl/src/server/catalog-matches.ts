import { cacheLife } from 'next/cache'
import type { CatalogMatch, MatchQuery } from '../types'
import { albumsQuery, namesQuery, releasesQuery } from '../utilities/catalog-query'
import { releaseDraft } from '../utilities/release-draft'
import { titleKey } from '../utilities/title-key'
import { findCover } from './cover-archive'
import { SEARCH_LIMIT, askMusicBrainz, readMusicBrainz } from './musicbrainz-client'
import type { AlbumFacts } from './musicbrainz-reader'
import { readAlbumFacts, readLinkedReleases, readReleases } from './musicbrainz-reader'

/** The most albums that one search looks for by name. A famous title is on many releases, and the answer of a search has a limit. */
const NAMES_LIMIT = 10

/**
 * The release of each number of Discogs that MusicBrainz links to one, by that
 * number. The cache of this read and the next ones is for a new try after a
 * failure, so hours are enough. A file is seldom read again after that.
 */
async function getLinkedReleases(numbers: readonly number[]): Promise<Record<string, string>> {
	'use cache'

	cacheLife('hours')

	return readLinkedReleases(
		await readMusicBrainz('url', {
			inc: 'release-rels',
			resource: numbers.map((number) => `https://www.discogs.com/release/${number}`),
		}),
	)
}

/** The releases with one of `ids`, with no tracks. */
async function getReleases(ids: readonly string[]) {
	'use cache'

	cacheLife('hours')

	return readReleases(
		await readMusicBrainz('release', { query: releasesQuery(ids), limit: String(SEARCH_LIMIT) }),
	)
}

/** The names that MusicBrainz takes for a genre. A search gives the tags of an album, and a tag can be any word. The list seldom changes, so its cache lives for weeks. */
async function getGenreNames(): Promise<string[]> {
	'use cache'

	cacheLife('weeks')

	const response = await askMusicBrainz('genre/all', [['fmt', 'txt']])

	return response === null ? [] : (await response.text()).split('\n')
}

/** The albums that match `query`, the one with the most releases first. */
async function getAlbumFacts(query: string): Promise<AlbumFacts[]> {
	'use cache'

	cacheLife('hours')

	return readAlbumFacts(
		await readMusicBrainz('release-group', { query, limit: String(SEARCH_LIMIT) }),
		await getGenreNames(),
	)
}

/** The albums of releases, and those that have a name of `named`. */
async function findAlbums(
	albumIds: readonly string[],
	named: readonly MatchQuery[],
): Promise<AlbumFacts[]> {
	const albums = albumIds.length === 0 ? [] : await getAlbumFacts(albumsQuery(albumIds))

	for (let start = 0; start < named.length; start += NAMES_LIMIT) {
		albums.push(...(await getAlbumFacts(namesQuery(named.slice(start, start + NAMES_LIMIT)))))
	}

	return albums
}

/** Whether `album` has the title and the artist of `query`. */
function isNamed(album: AlbumFacts, query: MatchQuery): boolean {
	return (
		titleKey(album.title) === titleKey(query.title) &&
		titleKey(album.artist) === titleKey(query.artist)
	)
}

/**
 * What the catalog tells of each record of a file, in the order of `queries`,
 * and `null` for a record that it does not know.
 *
 * MusicBrainz links many of its releases to the same release of Discogs, and so
 * the number of a record finds its exact pressing. A record with no such link
 * takes what its title and its artist tell: its album. One request reads many
 * records, because MusicBrainz takes one each second.
 *
 * @remarks Each request has a cache of its own. The browser asks again after a
 * failure, and the reads that worked then cost nothing.
 */
export async function matchRecords(
	queries: readonly MatchQuery[],
): Promise<(CatalogMatch | null)[]> {
	const numbers = queries.flatMap(({ releaseId, discogsId }) =>
		releaseId === undefined && discogsId !== undefined ? discogsId : [],
	)

	const links = numbers.length === 0 ? {} : await getLinkedReleases(numbers)

	const releaseId = (query: MatchQuery) => query.releaseId ?? links[String(query.discogsId)]

	const ids = [...new Set(queries.flatMap((query) => releaseId(query) ?? []))]

	const releases = new Map(
		(ids.length === 0 ? [] : await getReleases(ids)).map((release) => [release.id, release]),
	)

	const findRelease = (query: MatchQuery) => releases.get(releaseId(query) ?? '')

	const albums = await findAlbums(
		[...new Set([...releases.values()].map(({ albumId }) => albumId))],
		queries.filter((query) => findRelease(query) === undefined),
	)

	return Promise.all(
		queries.map(async (query): Promise<CatalogMatch | null> => {
			const release = findRelease(query)

			const album = albums.find((album) =>
				release === undefined ? isNamed(album, query) : album.id === release.albumId,
			)

			if (release !== undefined) {
				const cover = await findCover([
					{ kind: 'release', id: release.id },
					{ kind: 'release-group', id: release.albumId },
				])

				return releaseDraft({
					...release,
					year: album?.year,
					genres: album?.genres ?? [],
					cover,
				})
			}

			if (album === undefined) return null

			const { id, ...facts } = album

			return {
				...facts,
				releaseGroupId: id,
				cover: await findCover([{ kind: 'release-group', id }]),
			}
		}),
	)
}
