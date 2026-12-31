import { beforeEach, expect, it, vi } from 'vitest'
import { getAlbum, getRelease, searchAlbums } from '../../server/discogs-catalog'

type Ask = (path: string, request?: { search?: Record<string, string> }) => Promise<unknown>

const ask = vi.hoisted(() => vi.fn<Ask>())

vi.mock('../../server/discogs-client', () => ({ askDiscogs: ask }))

const result = (id: number, title: string, fields: object = {}) => ({
	id,
	title,
	master_id: id * 10,
	...fields,
})

/** The searches, without the fields that each one has. */
const searches = () =>
	ask.mock.calls.map(([, request]) => {
		const { type: _type, format: _format, per_page: _size, ...query } = request?.search ?? {}

		return query
	})

const release = (fields: object) => ({
	id: 1,
	title: 'Kid A',
	artists: [],
	labels: [],
	formats: [],
	...fields,
})

beforeEach(() => ask.mockReset().mockResolvedValue({ results: [] }))

it('searches the vinyl releases two ways, and gives each album once', async () => {
	ask.mockResolvedValue({ results: [result(1, 'Radiohead - Kid A'), result(2, 'Muse - Drones')] })

	const albums = await searchAlbums(' Kid A ')

	expect(albums.map(({ id }) => id)).toEqual(['10', '20'])

	expect(searches()).toEqual([{ q: 'Kid A' }, { q: 'Kid A', sort: 'have', sort_order: 'desc' }])

	expect(ask.mock.calls[0]?.[1]?.search).toMatchObject({ type: 'release', format: 'Vinyl' })
})

it('searches without the last word when nothing names each word, because that word can have no end yet', async () => {
	await searchAlbums('radiohead rainb')

	expect(searches().map(({ q }) => q)).toEqual([
		'radiohead rainb',
		'radiohead rainb',
		'radiohead',
		'radiohead',
	])
})

it('ranks both searches by the original words and keeps the search order for ties', async () => {
	const full = [
		result(4, 'Radiohead - Kid A'),
		result(2, 'Muse - Drones', { community: { have: 100 } }),
	]

	const shorter = [
		result(1, 'Radiohead - The Bends', { community: { have: 0 } }),
		result(3, 'Radiohead - In Rainbows'),
	]

	ask.mockImplementation(async (_, request) => ({
		results: request?.search?.q === 'radiohead' ? shorter : full,
	}))

	const albums = await searchAlbums('radiohead rainb')

	expect(albums.map(({ id }) => id)).toEqual(['30', '40', '10', '20'])
})

it('keeps each pressing once when the shorter search finds the same release', async () => {
	const first = result(1, 'Radiohead - Kid A', { community: { have: 9 } })

	const second = result(2, 'Radiohead - Kid A', { master_id: 10, community: { have: 3 } })

	ask.mockImplementation(async (_, request) => ({
		results:
			request?.search?.q === 'radiohead' ? [second, { ...first, community: { have: 1 } }] : [first],
	}))

	const albums = await searchAlbums('radiohead rainb')

	expect(albums.map(({ pressings }) => pressings.map(({ id }) => id))).toEqual([['1', '2']])
})

it('has no shorter text for one word with a sign in it', async () => {
	await searchAlbums('blink-18')

	await searchAlbums('& abcdx')

	expect(searches().map(({ q }) => q)).toEqual(['blink-18', 'blink-18', '& abcdx', '& abcdx'])
})

it('searches a barcode as one, and then as a text', async () => {
	await searchAlbums('880882162313')

	expect(searches().map(({ barcode, q }) => barcode ?? q)).toEqual([
		'880882162313',
		'880882162313',
		'880882162313',
	])
})

it('asks for nothing without a word', async () => {
	expect(await searchAlbums(' - ')).toEqual([])

	expect(ask).not.toHaveBeenCalled()
})

it('gives an album with the pressings that most people have first', async () => {
	ask.mockResolvedValue({
		results: [
			result(1, 'Radiohead - Kid A', { community: { have: 3 } }),
			result(2, 'Radiohead - Kid A', { community: { have: 9 } }),
		],
	})

	const album = await getAlbum('10')

	expect(album?.id).toBe('10')

	expect(album?.pressings.map(({ id }) => id)).toEqual(['2', '1'])
})

it('gives a release with no album as an album of its own', async () => {
	ask.mockResolvedValue(
		release({ id: 5, tracklist: [{ position: 'A', type_: 'track', title: 'One', duration: '' }] }),
	)

	expect(await getAlbum('r5')).toMatchObject({ id: 'r5', title: 'Kid A', pressings: [{ id: '5' }] })

	expect(ask.mock.calls.map(([path]) => path)).toEqual(['releases/5'])
})

it('takes the tracks of the album for a release that lists none, and keeps the answer', async () => {
	const tracklist = [{ position: 'A1', type_: 'track', title: 'Everything', duration: '4:11' }]

	ask.mockImplementation(async (path) =>
		path === 'masters/90' ? { tracklist } : release({ id: 9, master_id: 90 }),
	)

	expect((await getRelease('9'))?.tracks).toEqual([
		{ position: 'A1', title: 'Everything', seconds: 251 },
	])

	await getRelease('9')

	expect(ask).toHaveBeenCalledTimes(2)
})

it('gives nothing for a release or an album that does not exist', async () => {
	ask.mockResolvedValue(null)

	expect(await getRelease('404')).toBeNull()

	expect(await getAlbum('404')).toBeNull()

	expect(await getAlbum('r405')).toBeNull()
})
