import { RequestError } from 'shared/auth'
import { beforeEach, expect, it, vi } from 'vitest'
import {
	fetchAlbum,
	fetchCoveredPressings,
	fetchRelease,
	searchCatalog,
} from '../../api/catalog-api'

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
	vi.stubGlobal('fetch', request.mockReset())
})

it('asks the route of the app for each part of the catalog', async () => {
	request.mockImplementation(async () => Response.json({}))

	await searchCatalog('AC/DC & friends')

	await fetchAlbum('in-rainbows')

	await fetchCoveredPressings('in-rainbows')

	await fetchRelease('united')

	expect(request.mock.calls.map(([url]) => url)).toEqual([
		'/api/catalog/search?q=AC%2FDC+%26+friends',
		'/api/catalog/albums/in-rainbows',
		'/api/catalog/albums/in-rainbows/covers',
		'/api/catalog/releases/united',
	])
})

it('fails with the status of the answer', async () => {
	request.mockResolvedValue(Response.json({}, { status: 503 }))

	const error = await searchCatalog('rumours').catch((reason: unknown) => reason)

	expect(error).toBeInstanceOf(RequestError)

	expect(error).toMatchObject({ status: 503 })
})
