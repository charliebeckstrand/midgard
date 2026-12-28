import { beforeEach, expect, it, vi } from 'vitest'
import { matchRecords } from '../../server/catalog-matches'
import type { MatchQuery } from '../../types'
import { makeCatalogRelease } from '../fixtures'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const RAINBOWS: MatchQuery = { title: 'In Rainbows', artist: 'Radiohead' }

/** An album as MusicBrainz writes it in a search answer. */
const makeCatalogAlbum = (album: Record<string, unknown> = {}) => ({
	id: 'in-rainbows',
	title: 'In Rainbows',
	count: 60,
	'first-release-date': '2007-10-10',
	'artist-credit': [{ name: 'Radiohead', artist: { id: 'radiohead', 'sort-name': 'Radiohead' } }],
	tags: [
		{ name: 'art rock', count: 5 },
		{ name: 'seen live', count: 9 },
	],
	...album,
})

/** What each part of MusicBrainz answers. A case changes the parts that it needs. */
let answers: Record<'url' | 'release' | 'release-group', unknown>

/** The covers that the archive has. */
let covers: string[]

/** Each request, as its last word and its search. */
let requests: { name: string; search: URLSearchParams }[]

const request = vi.fn(async (input: string) => {
	const { hostname, pathname, searchParams: search } = new URL(input)

	if (hostname === 'coverartarchive.org') {
		return new Response(null, { status: covers.includes(pathname) ? 307 : 404 })
	}

	const name = pathname.replace('/ws/2/', '')

	requests.push({ name, search })

	return name === 'genre/all'
		? new Response('art rock\njazz\n')
		: Response.json(answers[name as keyof typeof answers])
})

beforeEach(() => {
	vi.useFakeTimers()

	vi.stubGlobal('fetch', request)

	answers = {
		url: {
			urls: [
				{
					resource: 'https://www.discogs.com/release/7',
					relations: [{ type: 'discogs', release: { id: 'united' } }],
				},
			],
		},
		release: { releases: [makeCatalogRelease()] },
		'release-group': { 'release-groups': [makeCatalogAlbum()] },
	}

	covers = ['/release-group/in-rainbows/front']

	requests = []

	return () => vi.useRealTimers()
})

/** Matches records to the end. The queue of the requests waits on the clock. */
async function match(...queries: MatchQuery[]) {
	const matches = matchRecords(queries)

	await vi.runAllTimersAsync()

	return matches
}

/** The query of each request to one part of MusicBrainz. */
const sentQueries = (name: string) =>
	requests.filter((sent) => sent.name === name).map(({ search }) => search.get('query'))

it('finds the exact pressing of a Discogs number, with the year, the genres, and the cover of its album', async () => {
	expect(await match({ ...RAINBOWS, discogsId: 7 })).toEqual([
		expect.objectContaining({
			title: 'In Rainbows',
			artist: 'Radiohead',
			releaseId: 'united',
			releaseGroupId: 'in-rainbows',
			catalogNumber: 'TBD0001',
			country: 'US',
			year: 2007,
			genres: ['art rock'],
			cover: { kind: 'release-group', id: 'in-rainbows' },
		}),
	])

	expect(requests[0]?.search.getAll('resource')).toEqual(['https://www.discogs.com/release/7'])

	expect(sentQueries('release')).toEqual(['(reid:"united")'])

	expect(sentQueries('release-group')).toEqual(['(rgid:"in-rainbows")'])
})

it('takes the cover of the pressing before that of the album', async () => {
	covers.push('/release/united/front')

	expect(await match({ ...RAINBOWS, releaseId: 'united', discogsId: 7 })).toEqual([
		expect.objectContaining({ cover: { kind: 'release', id: 'united' } }),
	])

	// The id of the file is the one of MusicBrainz, so no link is necessary.
	expect(requests.map(({ name }) => name)).not.toContain('url')
})

it('takes the album for a record that no link finds, and tells no pressing', async () => {
	answers.url = { urls: [] }

	const [found] = await match({ title: 'IN RAINBOWS', artist: 'radiohead', discogsId: 8 })

	expect(found).toMatchObject({
		title: 'In Rainbows',
		year: 2007,
		genres: ['art rock'],
		releaseGroupId: 'in-rainbows',
		cover: { kind: 'release-group', id: 'in-rainbows' },
	})

	expect(found).not.toHaveProperty('releaseId')

	expect(found).not.toHaveProperty('id')

	expect(sentQueries('release-group')).toEqual([
		'((releasegroup:"IN RAINBOWS" AND artist:"radiohead"))',
	])
})

it('takes the album with the most releases of those with one name', async () => {
	answers['release-group'] = {
		'release-groups': [
			makeCatalogAlbum({ id: 'bootleg', count: 1 }),
			makeCatalogAlbum({ id: 'in-rainbows', count: 60 }),
			makeCatalogAlbum({ id: 'other', title: 'In Rainbows Disk 2', count: 90 }),
		],
	}

	expect(await match(RAINBOWS)).toEqual([
		expect.objectContaining({ releaseGroupId: 'in-rainbows' }),
	])
})

it('gives null for a record that the catalog does not know, in the order of the records', async () => {
	const unknown = { title: 'Demo', artist: 'My band' }

	expect(await match(unknown, RAINBOWS, unknown)).toEqual([null, expect.anything(), null])
})

it('looks for few names in one search', async () => {
	await match(
		...Array.from({ length: 12 }, (_, index) => ({ title: `Demo ${index}`, artist: 'My band' })),
	)

	expect(
		sentQueries('release-group').map((query) => query?.match(/releasegroup:/g)?.length),
	).toEqual([10, 2])
})

it('fails when the archive does, so that the browser asks again', async () => {
	request.mockImplementationOnce(async () => Response.json(answers['release-group']))

	request.mockImplementationOnce(async () => new Response('art rock'))

	request.mockImplementationOnce(async () => new Response(null, { status: 502 }))

	const matches = expect(matchRecords([RAINBOWS])).rejects.toThrow('502')

	await vi.runAllTimersAsync()

	await matches
})
