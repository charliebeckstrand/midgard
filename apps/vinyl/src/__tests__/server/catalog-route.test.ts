import { getSession } from 'auth'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getCoversRoute } from '../../../app/api/catalog/albums/[id]/covers/route'
import { GET as getAlbumRoute } from '../../../app/api/catalog/albums/[id]/route'
import { GET as getTracksRoute } from '../../../app/api/catalog/albums/[id]/tracks/route'
import { GET as getSharedTracksRoute } from '../../../app/api/catalog/collections/[id]/tracks/[recordId]/route'
import { POST as matchRoute } from '../../../app/api/catalog/matches/route'
import { GET as getReleaseRoute } from '../../../app/api/catalog/releases/[id]/route'
import { GET as searchRoute } from '../../../app/api/catalog/search/route'
import { GET as getRecordTracksRoute } from '../../../app/api/catalog/tracks/route'
import {
	getAlbum,
	getAlbumTracks,
	getCoveredPressings,
	getRecordTracks,
	getRelease,
	searchAlbums,
} from '../../server/catalog'
import { matchRecords } from '../../server/catalog-matches'
import { readSharedItem } from '../../server/collection'
import { MATCH_LIMIT } from '../../utilities/catalog-query'
import { makeAlbum, makePressing, makeRecord, makeRelease } from '../fixtures'

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('../../server/catalog', () => ({
	getAlbum: vi.fn(),
	getAlbumTracks: vi.fn(),
	getCoveredPressings: vi.fn(),
	getRecordTracks: vi.fn(),
	getRelease: vi.fn(),
	searchAlbums: vi.fn(),
}))

vi.mock('../../server/catalog-matches', () => ({ matchRecords: vi.fn() }))

vi.mock('../../server/collection', () => ({ readSharedItem: vi.fn() }))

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

describe('GET /api/catalog/albums/{id}, its covers, its tracks, and /api/catalog/releases/{id}', () => {
	it('gives the album, the pressings with a cover, the tracks, and the release', async () => {
		vi.mocked(getAlbum).mockResolvedValue(makeAlbum())

		vi.mocked(getCoveredPressings).mockResolvedValue([makePressing()])

		vi.mocked(getAlbumTracks).mockResolvedValue([{ position: 'A1', title: '15 Step' }])

		vi.mocked(getRelease).mockResolvedValue(makeRelease())

		expect(await (await getAlbumRoute(request, item(ID))).json()).toEqual(makeAlbum())

		expect(await (await getCoversRoute(request, item(ID))).json()).toEqual([makePressing()])

		expect(await (await getTracksRoute(request, item(ID))).json()).toEqual([
			{ position: 'A1', title: '15 Step' },
		])

		expect(await (await getReleaseRoute(request, item(ID))).json()).toEqual(makeRelease())

		expect(getAlbum).toHaveBeenCalledWith(ID)

		expect(getCoveredPressings).toHaveBeenCalledWith(ID)

		expect(getAlbumTracks).toHaveBeenCalledWith(ID)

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

describe('GET /api/catalog/tracks', () => {
	const read = (query: string) =>
		getRecordTracksRoute(new NextRequest(`http://vinyl.test/api/catalog/tracks?${query}`))

	beforeEach(() => {
		vi.mocked(getRecordTracks).mockReset().mockResolvedValue([])
	})

	it('gives the tracks of a pressing and its album to a reader', async () => {
		const { tracks } = makeRecord()

		vi.mocked(getRecordTracks).mockResolvedValue(tracks)

		const response = await read(`release=${ID}&album=${ID}`)

		expect(await response.json()).toEqual(tracks)

		expect(getRecordTracks).toHaveBeenCalledWith({ releaseId: ID, releaseGroupId: ID }, 'reader')
	})

	it('lets each reader go first when no one waits for the answer', async () => {
		await read(`album=${ID}&background=`)

		expect(getRecordTracks).toHaveBeenCalledWith(
			{ releaseId: undefined, releaseGroupId: ID },
			'background',
		)
	})

	it('answers 404 for a text that is not an id, and 401 for a guest, and reads nothing', async () => {
		expect((await read('release=../artist/1')).status).toBe(404)

		vi.mocked(getSession).mockResolvedValue(undefined as never)

		expect((await read(`release=${ID}`)).status).toBe(401)

		expect(getRecordTracks).not.toHaveBeenCalled()
	})
})

describe('GET /api/catalog/collections/{id}/tracks/{recordId}', () => {
	const read = () =>
		getSharedTracksRoute(request, { params: Promise.resolve({ id: 'c1', recordId: 'r1' }) })

	beforeEach(() => {
		vi.mocked(getSession).mockResolvedValue(undefined as never)

		vi.mocked(getRecordTracks).mockReset()
	})

	it('gives a guest the tracks of a record of the collection', async () => {
		const record = makeRecord()

		vi.mocked(readSharedItem).mockResolvedValue(record)

		vi.mocked(getRecordTracks).mockResolvedValue(record.tracks)

		const response = await read()

		expect(await response.json()).toEqual(record.tracks)

		expect(readSharedItem).toHaveBeenCalledWith('c1', 'r1')

		expect(getRecordTracks).toHaveBeenCalledWith(record)
	})

	it('answers 404 for a record that no link shows, and does not read the catalog', async () => {
		vi.mocked(readSharedItem).mockResolvedValue(undefined)

		expect((await read()).status).toBe(404)

		expect(getRecordTracks).not.toHaveBeenCalled()
	})
})

describe('POST /api/catalog/matches', () => {
	const match = (body: unknown) =>
		matchRoute(
			new Request('http://vinyl.test/api/catalog/matches', {
				method: 'POST',
				body: typeof body === 'string' ? body : JSON.stringify(body),
			}),
		)

	const rumours = { title: 'Rumours', artist: 'Fleetwood Mac' }

	beforeEach(() => {
		vi.mocked(matchRecords).mockReset().mockResolvedValue([null])
	})

	it('gives what the catalog tells of each record', async () => {
		const response = await match([{ ...rumours, releaseId: ID, discogsId: 7 }])

		expect(await response.json()).toEqual([null])

		expect(matchRecords).toHaveBeenCalledWith([{ ...rumours, releaseId: ID, discogsId: 7 }])
	})

	it('leaves out an id of another form, which would be a part of a query', async () => {
		await match([{ ...rumours, releaseId: '" OR reid:*', discogsId: '7&inc=x' }])

		expect(matchRecords).toHaveBeenCalledWith([rumours])
	})

	it.each([
		['a body that is not JSON', '['],
		['a body that is not a list', rumours],
		['a record with no title', [{ artist: 'Fleetwood Mac' }]],
		['too many records', Array.from({ length: MATCH_LIMIT + 1 }, () => rumours)],
	])('refuses %s, and reads nothing', async (_, body) => {
		expect((await match(body)).status).toBe(404)

		expect(matchRecords).not.toHaveBeenCalled()
	})
})
