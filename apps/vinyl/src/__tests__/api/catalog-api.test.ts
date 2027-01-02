import { RequestError } from 'shared/auth'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlbum, fetchAlbumYears, fetchRelease, searchCatalog } from '../../api/catalog-api'

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
	vi.stubGlobal('fetch', request.mockReset())
})

it('asks the route of the app for each part of the catalog', async () => {
	request.mockImplementation(async () => Response.json({}))

	await searchCatalog('AC/DC & friends')

	await fetchAlbum('r7')

	await fetchRelease('100')

	await fetchAlbumYears(['7', 'r8'])

	expect(request.mock.calls.map(([url]) => url)).toEqual([
		'/api/catalog/search?q=AC%2FDC+%26+friends',
		'/api/catalog/albums/r7',
		'/api/catalog/releases/100',
		'/api/catalog/years?album=7&album=r8',
	])
})

it.each([
	['the text of the app', Response.json({ message: 'Discogs is busy.' }, { status: 503 })],
	['a text of its own for a page of a proxy', new Response('<html>', { status: 503 })],
])('fails with the status of the answer, and with %s', async (_, answer) => {
	request.mockResolvedValue(answer)

	const error = await searchCatalog('rumours').catch((reason: unknown) => reason)

	expect(error).toBeInstanceOf(RequestError)

	expect(error).toMatchObject({
		status: 503,
		message: expect.stringMatching(/^(Discogs is busy|Something went wrong)/),
	})
})
