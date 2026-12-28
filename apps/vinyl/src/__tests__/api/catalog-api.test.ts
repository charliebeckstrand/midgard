import { RequestError } from 'shared/auth'
import { beforeEach, expect, it, vi } from 'vitest'
import {
	fetchAlbum,
	fetchAlbumTracks,
	fetchCatalogTracks,
	fetchCoveredPressings,
	fetchMatches,
	fetchRelease,
	fetchSharedCatalogTracks,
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

	await fetchAlbumTracks('in-rainbows')

	await fetchRelease('united')

	await fetchCatalogTracks({ releaseId: 'united', releaseGroupId: 'in-rainbows' })

	await fetchCatalogTracks({ releaseGroupId: 'in-rainbows', background: true })

	await fetchSharedCatalogTracks('c1', 'r1')

	expect(request.mock.calls.map(([url]) => url)).toEqual([
		'/api/catalog/search?q=AC%2FDC+%26+friends',
		'/api/catalog/albums/in-rainbows',
		'/api/catalog/albums/in-rainbows/covers',
		'/api/catalog/albums/in-rainbows/tracks',
		'/api/catalog/releases/united',
		'/api/catalog/tracks?release=united&album=in-rainbows',
		'/api/catalog/tracks?album=in-rainbows&background=',
		'/api/catalog/collections/c1/tracks/r1',
	])
})

it('sends the records of a file in the body', async () => {
	request.mockResolvedValue(Response.json([null]))

	const queries = [{ title: 'Rumours', artist: 'Fleetwood Mac', discogsId: 7 }]

	expect(await fetchMatches(queries)).toEqual([null])

	const [url, init] = request.mock.calls[0] ?? []

	expect([url, init?.method]).toEqual(['/api/catalog/matches', 'POST'])

	expect(JSON.parse(String(init?.body))).toEqual(queries)
})

it('fails with the status of the answer', async () => {
	request.mockResolvedValue(Response.json({}, { status: 503 }))

	const error = await searchCatalog('rumours').catch((reason: unknown) => reason)

	expect(error).toBeInstanceOf(RequestError)

	expect(error).toMatchObject({ status: 503 })
})
