import { getSession } from 'auth'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getCoversRoute } from '../../../app/api/catalog/albums/[id]/covers/route'
import { GET as getAlbumRoute } from '../../../app/api/catalog/albums/[id]/route'
import { GET as getReleaseRoute } from '../../../app/api/catalog/releases/[id]/route'
import { GET as searchRoute } from '../../../app/api/catalog/search/route'
import { getAlbum, getCoveredPressings, getRelease, searchAlbums } from '../../server/catalog'
import { makeAlbum, makePressing, makeRelease } from '../fixtures'

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('../../server/catalog', () => ({
	getAlbum: vi.fn(),
	getCoveredPressings: vi.fn(),
	getRelease: vi.fn(),
	searchAlbums: vi.fn(),
}))

const ID = 'cd061329-348f-46f7-b6c1-7460a88e5edb'

const search = (query = '?q=rumours') =>
	searchRoute(new NextRequest(`http://vinyl.test/api/catalog/search${query}`))

const item = (id: string) => ({ params: Promise.resolve({ id }) })

const request = new Request('http://vinyl.test/api/catalog')

beforeEach(() => {
	vi.mocked(getSession).mockResolvedValue({ user: {} } as never)
})

describe('GET /api/catalog/search', () => {
	it('gives the albums that match the text', async () => {
		const found = [makeAlbum()]

		vi.mocked(searchAlbums).mockResolvedValue(found)

		const response = await search()

		expect(await response.json()).toEqual(found)

		expect(searchAlbums).toHaveBeenCalledWith('rumours')
	})

	it('searches for no text when the address has none', async () => {
		vi.mocked(searchAlbums).mockResolvedValue([])

		await search('')

		expect(searchAlbums).toHaveBeenCalledWith('')
	})

	it('refuses a guest, and reads nothing', async () => {
		vi.mocked(getSession).mockResolvedValue(undefined as never)

		expect((await search()).status).toBe(401)

		expect(searchAlbums).not.toHaveBeenCalled()
	})

	it('answers 503 when the read fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		vi.mocked(searchAlbums).mockRejectedValue(new Error('MusicBrainz answered 503.'))

		expect((await search()).status).toBe(503)
	})
})

describe('GET /api/catalog/albums/{id}, its covers, and /api/catalog/releases/{id}', () => {
	it('gives the album, the pressings with a cover, and the release', async () => {
		vi.mocked(getAlbum).mockResolvedValue(makeAlbum())

		vi.mocked(getCoveredPressings).mockResolvedValue([makePressing()])

		vi.mocked(getRelease).mockResolvedValue(makeRelease())

		expect(await (await getAlbumRoute(request, item(ID))).json()).toEqual(makeAlbum())

		expect(await (await getCoversRoute(request, item(ID))).json()).toEqual([makePressing()])

		expect(await (await getReleaseRoute(request, item(ID))).json()).toEqual(makeRelease())

		expect(getAlbum).toHaveBeenCalledWith(ID)

		expect(getCoveredPressings).toHaveBeenCalledWith(ID)

		expect(getRelease).toHaveBeenCalledWith(ID)
	})

	it('answers 404 for no such record', async () => {
		vi.mocked(getRelease).mockResolvedValue(null)

		expect((await getReleaseRoute(request, item(ID))).status).toBe(404)
	})

	it('answers 404 for a text that is not an id, and reads nothing', async () => {
		expect((await getReleaseRoute(request, item('../artist/1'))).status).toBe(404)

		expect(getRelease).not.toHaveBeenCalled()
	})
})
