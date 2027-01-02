import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type * as CatalogModule from '../../server/discogs-catalog'
import { clearProcess } from '../fixtures'

type Ask = (
	credential: object,
	path: string,
	request?: { search?: Record<string, string>; signal?: AbortSignal },
) => Promise<unknown>

const SERVER = { pool: 'server', authorize: () => undefined }

const ask = vi.hoisted(() => vi.fn<Ask>())

const canReadAhead = vi.hoisted(() => vi.fn(() => true))

vi.mock('../../server/discogs-client', () => ({ askDiscogs: ask, canReadAhead }))

const result = (id: number, title: string, fields: object = {}) => ({
	id,
	title,
	master_id: id * 10,
	...fields,
})

/** The searches, without the fields that each one has. */
const searches = () =>
	ask.mock.calls.map(([, , request]) => {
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

const tracks = (title: string) => ({
	tracklist: [{ position: 'A1', type_: 'track', title, duration: '' }],
})

let catalog: typeof CatalogModule

beforeEach(async () => {
	ask.mockReset().mockResolvedValue({ results: [] })

	canReadAhead.mockReset().mockReturnValue(true)

	clearProcess()

	// Each test starts with empty caches for searches, releases and tracks.
	vi.resetModules()

	catalog = await import('../../server/discogs-catalog')
})

it('searches the vinyl releases two ways, and gives each album once', async () => {
	ask.mockResolvedValue({ results: [result(1, 'Radiohead - Kid A'), result(2, 'Muse - Drones')] })

	const albums = await catalog.searchAlbums(SERVER, ' Kid A ')

	expect(albums.map(({ id }) => id)).toEqual(['10', '20'])

	expect(searches()).toEqual([{ q: 'Kid A' }, { q: 'Kid A', sort: 'have', sort_order: 'desc' }])

	expect(ask.mock.calls[0]?.[2]?.search).toMatchObject({ type: 'release', format: 'Vinyl' })
})

it('searches without the last word when nothing names each word, because that word can have no end yet', async () => {
	await catalog.searchAlbums(SERVER, 'radiohead rainb')

	expect(searches().map(({ q }) => q)).toEqual([
		'radiohead rainb',
		'radiohead rainb',
		'radiohead',
		'radiohead',
	])
})

it('uses a recent search for the shorter text and ranks its results by the new words', async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: 0 })

	onTestFinished(() => void vi.useRealTimers())

	const results = [result(1, 'Radiohead - The Bends'), result(2, 'Radiohead - In Rainbows')]

	ask.mockImplementation(async (_credential, _path, request) => ({
		results: request?.search?.q === 'radiohead' ? results : [],
	}))

	await catalog.searchAlbums(SERVER, 'radiohead')

	vi.setSystemTime(9999)

	const albums = await catalog.searchAlbums(SERVER, 'radiohead rainb')

	expect(albums.map(({ id }) => id)).toEqual(['20', '10'])

	expect(searches().map(({ q }) => q)).toEqual([
		'radiohead',
		'radiohead',
		'radiohead rainb',
		'radiohead rainb',
	])

	vi.setSystemTime(10_000)

	await catalog.searchAlbums(SERVER, 'radiohead bend')

	expect(ask).toHaveBeenCalledTimes(8)
})

it('leaves the two Discogs requests for the other reader but skips the cancelled fallback', async () => {
	const reader = new AbortController()

	const cancelled = catalog.searchAlbums(SERVER, 'muse dron', reader.signal)

	const kept = catalog.searchAlbums(SERVER, 'muse dron', new AbortController().signal)

	reader.abort()

	await expect(cancelled).rejects.toBe(reader.signal.reason)

	expect(await kept).toEqual([])

	expect(searches().map(({ q }) => q)).toEqual(['muse dron', 'muse dron', 'muse', 'muse'])

	expect(ask.mock.calls[0]?.[2]?.signal?.aborted).toBe(false)
})

it('cancels both text requests without starting the shorter search', async () => {
	const reader = new AbortController()

	const albums = catalog.searchAlbums(SERVER, 'muse dron', reader.signal)

	reader.abort()

	await expect(albums).rejects.toBe(reader.signal.reason)

	expect(ask.mock.calls.map(([, , request]) => request?.signal?.aborted)).toEqual([true, true])
})

it('stops both requests of the shorter search when the reader leaves', async () => {
	const reader = new AbortController()

	let started = () => {}

	const shorter = new Promise<void>((resolve) => {
		started = resolve
	})

	ask.mockImplementation(async (_credential, _path, request) => {
		if (request?.search?.q === 'muse') started()

		return { results: [] }
	})

	const albums = catalog.searchAlbums(SERVER, 'muse dron', reader.signal)

	await shorter

	reader.abort()

	await expect(albums).rejects.toBe(reader.signal.reason)

	expect(ask.mock.calls.map(([, , request]) => request?.signal?.aborted)).toEqual([
		false,
		false,
		true,
		true,
	])
})

it('passes the signal to a barcode lookup and skips the text search after cancellation', async () => {
	const reader = new AbortController()

	const albums = catalog.searchAlbums(SERVER, '880882162313', reader.signal)

	reader.abort()

	await expect(albums).rejects.toBe(reader.signal.reason)

	expect(ask).toHaveBeenCalledOnce()

	expect(ask.mock.calls[0]?.[2]?.signal).toBe(reader.signal)
})

it('shares a search in progress but reads the full text again after it ends', async () => {
	await Promise.all([catalog.searchAlbums(SERVER, 'muse'), catalog.searchAlbums(SERVER, 'muse')])

	expect(ask).toHaveBeenCalledTimes(2)

	await catalog.searchAlbums(SERVER, 'muse')

	expect(ask).toHaveBeenCalledTimes(4)
})

it('shares a search that still waits for Discogs after ten seconds', async () => {
	vi.useFakeTimers()

	onTestFinished(() => void vi.useRealTimers())

	const results = [result(1, 'Muse - Drones')]

	ask.mockImplementationOnce(
		() => new Promise((resolve) => setTimeout(() => resolve({ results }), 11_000)),
	)

	const first = catalog.searchAlbums(SERVER, 'muse')

	await vi.advanceTimersByTimeAsync(10_000)

	const same = catalog.searchAlbums(SERVER, 'muse')

	const partial = catalog.searchAlbums(SERVER, 'muse dron')

	await vi.advanceTimersByTimeAsync(1000)

	expect(searches().filter(({ q }) => q === 'muse')).toHaveLength(2)

	const albums = await first

	expect(albums.map(({ id }) => id)).toEqual(['10'])

	expect(await same).toEqual(albums)

	expect(await partial).toEqual(albums)
})

it('tries a failed shorter search again and keeps the answer as the reader types', async () => {
	ask
		.mockResolvedValueOnce({ results: [] })
		.mockResolvedValueOnce({ results: [] })
		.mockRejectedValueOnce(new Error('down'))
		.mockReturnValueOnce(new Promise(() => {}))

	await expect(catalog.searchAlbums(SERVER, 'radiohead rai')).rejects.toThrow('down')

	expect(ask.mock.calls[3]?.[2]?.signal?.aborted).toBe(true)

	await catalog.searchAlbums(SERVER, 'radiohead rain')

	expect(ask).toHaveBeenCalledTimes(8)

	await catalog.searchAlbums(SERVER, 'radiohead rainb')

	expect(searches().filter(({ q }) => q === 'radiohead')).toHaveLength(4)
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

	ask.mockImplementation(async (_credential, _path, request) => ({
		results: request?.search?.q === 'radiohead' ? shorter : full,
	}))

	const albums = await catalog.searchAlbums(SERVER, 'radiohead rainb')

	expect(albums.map(({ id }) => id)).toEqual(['30', '40', '10', '20'])
})

it('keeps each pressing once when the shorter search finds the same release', async () => {
	const first = result(1, 'Radiohead - Kid A', { community: { have: 9 } })

	const second = result(2, 'Radiohead - Kid A', { master_id: 10, community: { have: 3 } })

	ask.mockImplementation(async (_credential, _path, request) => ({
		results:
			request?.search?.q === 'radiohead' ? [second, { ...first, community: { have: 1 } }] : [first],
	}))

	const albums = await catalog.searchAlbums(SERVER, 'radiohead rainb')

	expect(albums.map(({ pressings }) => pressings.map(({ id }) => id))).toEqual([['1', '2']])
})

it('has no shorter text for one word with a sign in it', async () => {
	await catalog.searchAlbums(SERVER, 'blink-18')

	await catalog.searchAlbums(SERVER, '& abcdx')

	expect(searches().map(({ q }) => q)).toEqual(['blink-18', 'blink-18', '& abcdx', '& abcdx'])
})

it('searches a barcode as one, and then as a text', async () => {
	await catalog.searchAlbums(SERVER, '880882162313')

	expect(searches().map(({ barcode, q }) => barcode ?? q)).toEqual([
		'880882162313',
		'880882162313',
		'880882162313',
	])
})

it('asks for nothing without a word', async () => {
	expect(await catalog.searchAlbums(SERVER, ' - ')).toEqual([])

	expect(ask).not.toHaveBeenCalled()
})

it('gives an album with the pressings that most people have first', async () => {
	ask.mockResolvedValue({
		results: [
			result(1, 'Radiohead - Kid A', { community: { have: 3 } }),
			result(2, 'Radiohead - Kid A', { community: { have: 9 } }),
		],
	})

	const album = await catalog.getAlbum(SERVER, '10')

	expect(album?.id).toBe('10')

	expect(album?.pressings.map(({ id }) => id)).toEqual(['2', '1'])
})

it('gives a release with no album as an album of its own', async () => {
	ask.mockResolvedValue(
		release({ id: 5, tracklist: [{ position: 'A', type_: 'track', title: 'One', duration: '' }] }),
	)

	expect(await catalog.getAlbum(SERVER, 'r5')).toMatchObject({
		id: 'r5',
		title: 'Kid A',
		pressings: [{ id: '5' }],
	})

	expect(ask.mock.calls.map(([, path]) => path)).toEqual(['releases/5'])
})

it('takes the tracks of the album for a release that lists none, and keeps the answer', async () => {
	const tracklist = [{ position: 'A1', type_: 'track', title: 'Everything', duration: '4:11' }]

	ask.mockImplementation(async (_credential, path) =>
		path === 'masters/90' ? { tracklist } : release({ id: 9, master_id: 90 }),
	)

	expect((await catalog.getRelease(SERVER, '9'))?.tracks).toEqual([
		{ position: 'A1', title: 'Everything', seconds: 251 },
	])

	await catalog.getRelease(SERVER, '9')

	expect(ask).toHaveBeenCalledTimes(2)
})

it('shares a master read across pressings and keeps their own tracks first', async () => {
	ask.mockImplementation(async (_credential, path) => {
		if (path.startsWith('masters/')) return tracks(path)
		if (path === 'releases/3') return release({ id: 3, master_id: 30 })
		if (path === 'releases/4') return release({ id: 4, master_id: 90, ...tracks('Own') })
		if (path === 'releases/5') return release({ id: 5 })

		return release({ id: Number(path.split('/')[1]), master_id: 90 })
	})

	const pressings = await Promise.all(
		['1', '2', '3', '4', '5'].map((id) => catalog.getRelease(SERVER, id)),
	)

	expect(pressings.map((one) => one?.tracks[0]?.title)).toEqual([
		'masters/90',
		'masters/90',
		'masters/30',
		'Own',
		undefined,
	])

	expect(ask).toHaveBeenCalledTimes(7)
})

describe('a release that lists its tracks with no lengths', () => {
	const own = release({ master_id: 90, ...tracks('Everything') })

	const master = {
		tracklist: [{ position: '1', type_: 'track', title: 'Everything', duration: '4:11' }],
	}

	it('takes the lengths of the album', async () => {
		ask.mockImplementation(async (_credential, path) => (path === 'masters/90' ? master : own))

		expect((await catalog.getRelease(SERVER, '1'))?.tracks).toEqual([
			{ position: 'A1', title: 'Everything', seconds: 251 },
		])
	})

	it('shows its tracks when the read of the album fails', async () => {
		ask.mockResolvedValueOnce(own).mockRejectedValueOnce(new Error('down'))

		expect((await catalog.getRelease(SERVER, '1'))?.tracks).toMatchObject([
			{ position: 'A1', title: 'Everything' },
		])
	})
})

it('reads no album for a release that lists a length', async () => {
	const tracklist = [{ position: 'A1', type_: 'track', title: 'Everything', duration: '4:11' }]

	ask.mockResolvedValue(release({ master_id: 90, tracklist }))

	await catalog.getRelease(SERVER, '1')

	expect(ask).toHaveBeenCalledOnce()
})

describe('readAlbumYears', () => {
	const years: Record<string, number> = { 'masters/10': 1969, 'masters/20': 0 }

	beforeEach(
		() => void ask.mockImplementation(async (_credential, path) => ({ year: years[path] })),
	)

	it('gives the year of each album, and none for an album that has none', async () => {
		expect(await catalog.readAlbumYears(SERVER, ['10', '20', 'r5'])).toEqual({
			10: 1969,
			20: null,
			r5: null,
		})

		expect(ask).toHaveBeenCalledTimes(2)
	})

	it('reads an album again only after five hours', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: 0 })

		onTestFinished(() => void vi.useRealTimers())

		await catalog.readAlbumYears(SERVER, ['10'])

		vi.setSystemTime(5 * 60 * 60 * 1000 - 1)

		await catalog.readAlbumYears(SERVER, ['10'])

		expect(ask).toHaveBeenCalledOnce()

		vi.setSystemTime(5 * 60 * 60 * 1000)

		await catalog.readAlbumYears(SERVER, ['10'])

		expect(ask).toHaveBeenCalledTimes(2)
	})

	it('leaves out the albums that Discogs has no room for', async () => {
		canReadAhead.mockReturnValueOnce(true).mockReturnValue(false)

		expect(await catalog.readAlbumYears(SERVER, ['10', '20'])).toEqual({ 10: 1969 })
	})

	it('leaves out an album whose read fails, and gives the others', async () => {
		ask.mockRejectedValueOnce(new Error('down'))

		expect(await catalog.readAlbumYears(SERVER, ['30', '10'])).toEqual({ 10: 1969 })
	})

	it('fails as its reads do when it has no year to give', async () => {
		ask.mockRejectedValue(new Error('refused'))

		await expect(catalog.readAlbumYears(SERVER, ['10', '20'])).rejects.toThrow('refused')
	})
})

it('expires the tracks an hour after the master read, even for a later pressing', async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: 0 })

	onTestFinished(() => void vi.useRealTimers())

	ask.mockImplementation(async (_credential, path) =>
		path === 'masters/90'
			? tracks(Date.now() === 0 ? 'Original' : 'Updated')
			: release({ id: Number(path.split('/')[1]), master_id: 90 }),
	)

	await catalog.getRelease(SERVER, '1')

	vi.setSystemTime(3_599_999)

	expect((await catalog.getRelease(SERVER, '2'))?.tracks[0]?.title).toBe('Original')

	vi.setSystemTime(3_600_000)

	expect((await catalog.getRelease(SERVER, '2'))?.tracks[0]?.title).toBe('Updated')

	expect(ask.mock.calls.map(([, path]) => path)).toEqual([
		'releases/1',
		'masters/90',
		'releases/2',
		'masters/90',
	])
})

it('retries a failed master read without another read of the pressing', async () => {
	ask
		.mockResolvedValueOnce(release({ master_id: 90 }))
		.mockRejectedValueOnce(new Error('down'))
		.mockImplementation(async (_credential, path) =>
			path === 'masters/90' ? tracks('Recovered') : release({ master_id: 90 }),
		)

	await expect(catalog.getRelease(SERVER, '1')).rejects.toThrow('down')

	expect((await catalog.getRelease(SERVER, '1'))?.tracks[0]?.title).toBe('Recovered')

	expect(ask.mock.calls.map(([, path]) => path)).toEqual(['releases/1', 'masters/90', 'masters/90'])
})

it('gives nothing for a release or an album that does not exist', async () => {
	ask.mockResolvedValue(null)

	expect(await catalog.getRelease(SERVER, '404')).toBeNull()

	expect(await catalog.getAlbum(SERVER, '404')).toBeNull()

	expect(await catalog.getAlbum(SERVER, 'r405')).toBeNull()
})

it('gives each account the same answer of the catalog, from one request', async () => {
	ask.mockResolvedValue(release(tracks('Kid A')))

	const first = await catalog.getRelease(SERVER, '1')

	expect(await catalog.getRelease({ ...SERVER, pool: 'other' }, '1')).toEqual(first)

	expect(ask).toHaveBeenCalledOnce()
})
