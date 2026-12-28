import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
	getAlbum,
	getAlbumTracks,
	getCoveredPressings,
	getRecordTracks,
	getRelease,
	searchAlbums,
} from '../../server/catalog'
import { makeCatalogRelease } from '../fixtures'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
	vi.useFakeTimers()

	vi.stubGlobal('fetch', request.mockReset())

	return () => vi.useRealTimers()
})

const busy = () => new Response('busy', { status: 503 })

/** Runs a read to its end. The queue of the requests waits on the clock. */
async function run<T>(read: Promise<T>): Promise<T> {
	const settled = read.then(
		(value) => () => value,
		(error: unknown) => () => {
			throw error
		},
	)

	await vi.runAllTimersAsync()

	return (await settled)()
}

describe('searchAlbums', () => {
	it('reads the albums, and names the app to the catalog', async () => {
		request.mockResolvedValue(Response.json({ releases: [makeCatalogRelease()] }))

		const albums = await run(searchAlbums('880882162313'))

		expect(albums.map((album) => album.title)).toEqual(['In Rainbows'])

		const [url, init] = request.mock.calls[0] ?? []

		expect(new URL(url ?? '').searchParams.get('query')).toContain('barcode:880882162313')

		expect(new Headers(init?.headers).get('user-agent')).toMatch(/^Vinyl\//)
	})

	it('sends no request without a word', async () => {
		expect(await searchAlbums(' ')).toEqual([])

		expect(request).not.toHaveBeenCalled()
	})

	it('asks a busy catalog again', async () => {
		request.mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy())

		request.mockResolvedValueOnce(Response.json({ releases: [] }))

		expect(await run(searchAlbums('rumours'))).toEqual([])

		expect(request).toHaveBeenCalledTimes(3)
	})

	it('fails when the catalog stays busy', async () => {
		request.mockImplementation(async () => busy())

		await expect(run(searchAlbums('rumours'))).rejects.toThrow('503')

		expect(request).toHaveBeenCalledTimes(3)
	})

	it('does not ask again after another failure', async () => {
		request.mockResolvedValue(new Response(null, { status: 400 }))

		await expect(run(searchAlbums('rumours'))).rejects.toThrow('400')

		expect(request).toHaveBeenCalledOnce()
	})
})

describe('getAlbum', () => {
	it('reads the pressings of the album', async () => {
		request.mockResolvedValue(Response.json({ count: 1, releases: [makeCatalogRelease()] }))

		expect((await run(getAlbum('in-rainbows')))?.pressings).toHaveLength(1)
	})

	it('gives null for no such album', async () => {
		request.mockResolvedValue(Response.json({ releases: [] }))

		expect(await run(getAlbum('in-rainbows'))).toBeNull()
	})
})

describe('getCoveredPressings', () => {
	it('reads the vinyl pressings of the album that have a cover', async () => {
		const front = { 'cover-art-archive': { front: true } }

		request.mockResolvedValue(
			Response.json({
				releases: [
					makeCatalogRelease(front),
					makeCatalogRelease({ id: 'cd', media: [{ format: 'CD' }], ...front }),
					makeCatalogRelease({ id: 'bare', 'cover-art-archive': { front: false } }),
					makeCatalogRelease({ id: 'unknown' }),
				],
			}),
		)

		const pressings = await run(getCoveredPressings('in-rainbows'))

		expect(pressings.map(({ id }) => id)).toEqual(['united'])

		const url = new URL(request.mock.calls[0]?.[0] ?? '')

		expect(url.pathname).toBe('/ws/2/release')

		expect(Object.fromEntries(url.searchParams)).toMatchObject({
			'release-group': 'in-rainbows',
			inc: 'media',
		})
	})

	it('gives none for no such album', async () => {
		request.mockResolvedValue(new Response(null, { status: 404 }))

		expect(await run(getCoveredPressings('gone'))).toEqual([])
	})
})

describe('getAlbumTracks', () => {
	it('reads the tracks of the releases of the album', async () => {
		const media = [{ format: '12" Vinyl', tracks: [{ number: 'A1', title: '15 Step' }] }]

		request.mockResolvedValue(Response.json({ releases: [makeCatalogRelease({ media })] }))

		expect(await run(getAlbumTracks('in-rainbows'))).toEqual([{ position: 'A1', title: '15 Step' }])

		const url = new URL(request.mock.calls[0]?.[0] ?? '')

		expect(url.pathname).toBe('/ws/2/release')

		expect(Object.fromEntries(url.searchParams)).toMatchObject({
			'release-group': 'in-rainbows',
			inc: 'recordings',
		})
	})

	it('gives none for no such album', async () => {
		request.mockResolvedValue(new Response(null, { status: 404 }))

		expect(await run(getAlbumTracks('gone'))).toEqual([])
	})
})

describe('getRelease', () => {
	/** Answers with a release, and with `cover` for the cover of its album. */
	function answer(front: boolean, cover: () => Promise<Response>) {
		request.mockImplementation(async (url) =>
			new URL(url).hostname === 'coverartarchive.org'
				? cover()
				: Response.json(makeCatalogRelease({ 'cover-art-archive': { front } })),
		)
	}

	const redirect = async () => new Response(null, { status: 307 })

	it('takes the cover of the release, and does not look for another', async () => {
		answer(true, redirect)

		expect((await run(getRelease('united')))?.cover).toEqual({ kind: 'release', id: 'united' })

		expect(request).toHaveBeenCalledOnce()
	})

	it('takes the cover of the album for a release with none', async () => {
		answer(false, redirect)

		expect((await run(getRelease('united')))?.cover).toEqual({
			kind: 'release-group',
			id: 'in-rainbows',
		})
	})

	it.each([
		['has none', async () => new Response(null, { status: 404 })],
		['fails', async () => new Response(null, { status: 500 })],
	])('gives the release with no cover when the archive %s', async (_case, cover) => {
		answer(false, cover)

		const release = await run(getRelease('united'))

		expect(release?.title).toBe('In Rainbows')

		expect(release?.cover).toBeUndefined()
	})

	it('gives null for no such release', async () => {
		request.mockResolvedValue(new Response(null, { status: 404 }))

		expect(await run(getRelease('united'))).toBeNull()
	})
})

describe('getRecordTracks', () => {
	const media = [{ format: '12" Vinyl', tracks: [{ number: 'A1', title: '15 Step' }] }]

	const paths = () => request.mock.calls.map(([url]) => new URL(url).pathname)

	it('gives the tracks of the pressing, and does not read the album', async () => {
		request.mockResolvedValue(Response.json(makeCatalogRelease({ media })))

		expect(
			await run(getRecordTracks({ releaseId: 'united', releaseGroupId: 'in-rainbows' })),
		).toEqual([{ position: 'A1', title: '15 Step' }])

		expect(paths()).toEqual(['/ws/2/release/united'])
	})

	it('gives the tracks of the album for a pressing that lists none', async () => {
		request.mockImplementation(async (url) =>
			new URL(url).pathname === '/ws/2/release'
				? Response.json({ releases: [makeCatalogRelease({ media })] })
				: Response.json(makeCatalogRelease()),
		)

		expect(await run(getRecordTracks({ releaseId: 'united' }))).toEqual([
			{ position: 'A1', title: '15 Step' },
		])

		expect(paths()).toEqual(['/ws/2/release/united', '/ws/2/release'])
	})

	it('gives none for a pressing that the catalog no longer has', async () => {
		request.mockResolvedValue(new Response(null, { status: 404 }))

		expect(await run(getRecordTracks({ releaseId: 'gone' }))).toEqual([])
	})

	it('reads nothing for a record that the catalog does not have', async () => {
		expect(await getRecordTracks({})).toEqual([])

		expect(request).not.toHaveBeenCalled()
	})

	it('waits for each reader in the background, also with the read of the album', async () => {
		request.mockImplementation(async (url) =>
			new URL(url).pathname === '/ws/2/release/united'
				? Response.json(makeCatalogRelease())
				: Response.json({ releases: [] }),
		)

		const reads = [
			searchAlbums('first'),
			getRecordTracks({ releaseId: 'united' }, 'background'),
			getAlbumTracks('second'),
			getAlbumTracks('third'),
		]

		// The read of the release starts, and that of its album waits behind the next reader.
		await vi.advanceTimersByTimeAsync(3400)

		reads.push(getAlbumTracks('fourth'), getAlbumTracks('fifth'))

		await run(Promise.all(reads))

		expect(
			request.mock.calls.map(([url]) => {
				const { pathname, searchParams } = new URL(url)

				return searchParams.get('release-group') ?? pathname.split('/')[4] ?? 'search'
			}),
		).toEqual(['search', 'third', 'second', 'united', 'fifth', 'fourth', 'in-rainbows'])
	})
})
