import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAlbum, getRelease, searchAlbums } from '../../server/catalog'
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
		request.mockResolvedValue(Response.json({ count: 2, releases: [makeCatalogRelease()] }))

		const search = await run(searchAlbums('880882162313'))

		expect(search.albums.map((album) => album.title)).toEqual(['In Rainbows'])

		expect(search.partial).toBe(true)

		const [url, init] = request.mock.calls[0] ?? []

		expect(new URL(url ?? '').searchParams.get('query')).toContain('barcode:880882162313')

		expect(new Headers(init?.headers).get('user-agent')).toMatch(/^Vinyl\//)
	})

	it('sends no request without a word', async () => {
		expect(await searchAlbums(' ')).toEqual({ albums: [], partial: false })

		expect(request).not.toHaveBeenCalled()
	})

	it('asks a busy catalog again', async () => {
		request.mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy())

		request.mockResolvedValueOnce(Response.json({ count: 0, releases: [] }))

		expect((await run(searchAlbums('rumours'))).albums).toEqual([])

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
		request.mockResolvedValue(Response.json({ count: 0, releases: [] }))

		expect(await run(getAlbum('in-rainbows'))).toBeNull()
	})
})

describe('getRelease', () => {
	/** Answers with a release, and with `cover` for the cover of its album. */
	function answer(front: boolean, cover: () => Promise<Response>) {
		request.mockImplementation(async (url) =>
			url.startsWith('https://coverartarchive.org')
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
