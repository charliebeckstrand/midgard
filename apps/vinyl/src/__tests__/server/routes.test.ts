import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as album } from '../../../app/api/catalog/albums/[id]/route'
import { GET as release } from '../../../app/api/catalog/releases/[id]/route'
import { GET as search } from '../../../app/api/catalog/search/route'
import { GET as years } from '../../../app/api/catalog/years/route'
import {
	DELETE as removeFolder,
	PUT as renameFolder,
} from '../../../app/api/collection/folders/[id]/route'
import { POST as addFolder, GET as listFolders } from '../../../app/api/collection/folders/route'
import { POST as change } from '../../../app/api/collection/records/change/route'
import { POST as move } from '../../../app/api/collection/records/move/route'
import { POST as remove } from '../../../app/api/collection/records/remove/route'
import { POST as add, GET as list } from '../../../app/api/collection/records/route'
import { GET as sharedFolders } from '../../../app/api/collections/[id]/folders/route'
import { GET as sharedRecords } from '../../../app/api/collections/[id]/records/route'
import { GET as sharedTracks } from '../../../app/api/collections/[id]/tracks/[recordId]/route'
import {
	forgetOwnCollection,
	readSharedCollection,
	refreshFolders,
	refreshRecords,
} from '../../server/collection'
import { GUEST } from '../../server/credentials'
import { getAlbum, getRelease, readAlbumYears, searchAlbums } from '../../server/discogs-catalog'
import { DiscogsError, canReadAhead } from '../../server/discogs-client'
import * as edits from '../../server/discogs-edits'
import { endSession, isRevoked, readAccount } from '../../server/session'
import { FOLDERS, makeRecord, makeRelease } from '../fixtures'

vi.mock('@/server/collection', () => ({
	forgetOwnCollection: vi.fn(),
	readSharedCollection: vi.fn(),
	refreshFolders: vi.fn(),
	refreshRecords: vi.fn(),
}))

vi.mock('@/server/discogs-catalog', () => ({
	getAlbum: vi.fn(async () => ({})),
	getRelease: vi.fn(),
	readAlbumYears: vi.fn(async () => ({})),
	searchAlbums: vi.fn(),
}))

vi.mock('@/server/discogs-client', async (original) => ({
	...(await original<object>()),
	canReadAhead: vi.fn(),
}))

vi.mock('@/server/discogs-edits', () => ({
	addRecord: vi.fn(async () => '7'),
	changeRecord: vi.fn(async () => {}),
	createFolder: vi.fn(async (_account, name) => ({ id: '9', name })),
	moveRecords: vi.fn(async () => {}),
	removeRecords: vi.fn(async () => {}),
	removeFolder: vi.fn(async () => {}),
	renameFolder: vi.fn(async () => {}),
}))

const ACCOUNT = { pool: 'user:ada', username: 'ada', authorize: () => 'Discogs token=secret' }

vi.mock('@/server/session', () => ({
	endSession: vi.fn(),
	isRevoked: vi.fn(),
	isUnauthorized: (error: { status?: number }) => error.status === 401,
	readAccount: vi.fn(),
}))

const ref = { id: '7', releaseId: '100', folderId: '9' }

/** A write of the page of the app, or of another site. */
const send = (body: unknown, site = 'same-origin') =>
	new Request('https://vinyl.test/api/collection', {
		method: 'POST',
		headers: { 'sec-fetch-site': site },
		body: JSON.stringify(body),
	})

beforeEach(() => {
	vi.clearAllMocks()

	vi.spyOn(console, 'error').mockImplementation(() => {})

	vi.mocked(readAccount).mockResolvedValue(ACCOUNT)

	vi.mocked(refreshRecords).mockResolvedValue([makeRecord()])
})

describe('a read', () => {
	it('gives the records to the owner', async () => {
		const answer = await list()

		expect(await answer.json()).toEqual([makeRecord()])
	})

	it('gives the folders to the owner', async () => {
		vi.mocked(refreshFolders).mockResolvedValue(FOLDERS)

		expect(await (await listFolders()).json()).toEqual(FOLDERS)
	})

	it('refuses a guest, and asks Discogs for nothing', async () => {
		vi.mocked(readAccount).mockResolvedValue(undefined)

		expect((await list()).status).toBe(401)

		const { NextRequest } = await import('next/server')

		expect((await search(new NextRequest('https://vinyl.test/?q=a'))).status).toBe(401)

		expect([refreshRecords, searchAlbums].some((read) => vi.mocked(read).mock.calls.length)).toBe(
			false,
		)
	})

	it('passes the request signal to the search and reports no outage on disconnect', async () => {
		const { NextRequest } = await import('next/server')

		const reader = new AbortController()

		const request = new NextRequest('https://vinyl.test/?q=muse', { signal: reader.signal })

		vi.mocked(searchAlbums).mockImplementationOnce(async () => {
			reader.abort()

			throw request.signal.reason
		})

		expect((await search(request)).status).toBe(204)

		expect(searchAlbums).toHaveBeenCalledWith(ACCOUNT, 'muse', request.signal)

		expect(console.error).not.toHaveBeenCalled()
	})

	it('reports a timeout when the reader still waits for the search', async () => {
		const { NextRequest } = await import('next/server')

		vi.mocked(searchAlbums).mockRejectedValueOnce(new DOMException('Timeout', 'TimeoutError'))

		expect((await search(new NextRequest('https://vinyl.test/?q=muse'))).status).toBe(503)
	})

	it('ends the session when Discogs takes the token no more', async () => {
		vi.mocked(refreshRecords).mockRejectedValue(new DiscogsError(401))

		vi.mocked(isRevoked).mockResolvedValue(true)

		expect((await list()).status).toBe(401)

		expect(endSession).toHaveBeenCalledOnce()
	})

	it('keeps the session when the refusal is about the token of another reader', async () => {
		vi.mocked(refreshRecords).mockRejectedValue(new DiscogsError(401))

		vi.mocked(isRevoked).mockResolvedValue(false)

		expect((await list()).status).toBe(503)

		expect(endSession).not.toHaveBeenCalled()
	})

	it('is a 503 when Discogs is busy, so that the browser tries again', async () => {
		vi.mocked(refreshRecords).mockRejectedValue(new DiscogsError(429))

		const answer = await list()

		expect([answer.status, await answer.json()]).toEqual([503, { message: 'Discogs is busy.' }])
	})
})

describe('a path with an id', () => {
	const at = (id: string) => ({ params: Promise.resolve({ id }) })

	it('reads an album by its master, or by its one release', async () => {
		await album(send({}), at('5460'))

		await album(send({}), at('r249504'))

		expect(vi.mocked(getAlbum).mock.calls).toEqual([
			[ACCOUNT, '5460'],
			[ACCOUNT, 'r249504'],
		])
	})

	it('asks Discogs for nothing with another text', async () => {
		vi.mocked(getAlbum).mockClear()

		vi.mocked(getRelease).mockClear()

		const answers = [
			await album(send({}), at('../oauth')),
			await album(send({}), at('rr1')),
			await release(send({}), at('r1')),
		]

		expect(answers.map(({ status }) => status)).toEqual([404, 404, 404])

		expect(getAlbum).not.toHaveBeenCalled()

		expect(getRelease).not.toHaveBeenCalled()
	})

	it('gives a folder a new name, and refuses an empty one', async () => {
		expect((await renameFolder(send({ name: 'Jazz' }), at('9'))).status).toBe(204)

		expect((await renameFolder(send({ name: ' ' }), at('9'))).status).toBe(400)

		expect(edits.renameFolder).toHaveBeenCalledExactlyOnceWith(ACCOUNT, { id: '9', name: 'Jazz' })
	})
})

describe('a write', () => {
	it('adds a pressing, and gives the id', async () => {
		const answer = await add(send({ releaseId: '100' }))

		expect(await answer.json()).toEqual({ id: '7' })

		expect(edits.addRecord).toHaveBeenCalledExactlyOnceWith(ACCOUNT, '100', undefined)
	})

	it('changes a record, and gives no content', async () => {
		const answer = await change(send({ record: ref, change: { rating: 4, notes: '' } }))

		expect(answer.status).toBe(204)

		expect(edits.changeRecord).toHaveBeenCalledExactlyOnceWith(ACCOUNT, ref, {
			rating: 4,
			notes: '',
		})
	})

	it('moves records out of their folder', async () => {
		await move(send({ records: [ref], folderId: null }))

		expect(edits.moveRecords).toHaveBeenCalledExactlyOnceWith(ACCOUNT, [ref], undefined)
	})

	it('removes records, and adds a folder', async () => {
		expect((await remove(send({ records: [ref] }))).status).toBe(204)

		expect(edits.removeRecords).toHaveBeenCalledExactlyOnceWith(ACCOUNT, [ref])

		expect(await (await addFolder(send({ name: 'Jazz' }))).json()).toEqual({
			id: '9',
			name: 'Jazz',
		})
	})

	it('drops the lists that the server keeps, after it ends or fails', async () => {
		vi.mocked(edits.moveRecords).mockImplementationOnce(async () => {
			expect(forgetOwnCollection).not.toHaveBeenCalled()
		})

		await move(send({ records: [ref] }))

		expect(forgetOwnCollection).toHaveBeenCalledOnce()

		vi.mocked(edits.moveRecords).mockRejectedValueOnce(new DiscogsError(429))

		expect((await move(send({ records: [ref] }))).status).toBe(503)

		expect(forgetOwnCollection).toHaveBeenCalledTimes(2)
	})

	it('refuses the page of another site, and a guest', async () => {
		expect((await add(send({ releaseId: '100' }, 'cross-site'))).status).toBe(403)

		vi.mocked(readAccount).mockResolvedValue(undefined)

		expect((await add(send({ releaseId: '100' }))).status).toBe(401)

		expect(edits.addRecord).not.toHaveBeenCalled()
	})

	it.each([
		['an id that is a path', { record: { ...ref, id: '../7' }, change: {} }],
		['a rating of half a star', { record: ref, change: { rating: 2.5 } }],
		['a rating of 6 stars', { record: ref, change: { rating: 6 } }],
		['a grade that is none', { record: ref, change: { mediaCondition: 'A' } }],
		['a note that is no text', { record: ref, change: { notes: 1 } }],
		['no body', undefined],
	])('refuses %s', async (_, body) => {
		expect((await change(send(body))).status).toBe(400)

		expect(edits.changeRecord).not.toHaveBeenCalled()
	})

	it('refuses more records than one request takes', async () => {
		expect((await move(send({ records: Array(11).fill(ref) }))).status).toBe(400)
	})

	it('tells that Discogs refused it', async () => {
		vi.mocked(edits.removeFolder).mockRejectedValue(new DiscogsError(422))

		const answer = await removeFolder(send({}), { params: Promise.resolve({ id: '9' }) })

		expect([answer.status, await answer.json()]).toEqual([
			422,
			{ message: 'Discogs refused this.' },
		])
	})
})

describe('a read ahead of the reader', () => {
	const releasePath = (search: string) =>
		release(new Request(`https://vinyl.test/api/catalog/releases/100${search}`), {
			params: Promise.resolve({ id: '100' }),
		})

	beforeEach(() => {
		vi.mocked(getRelease)
			.mockReset()
			.mockResolvedValue(makeRelease({ id: '100' }))
	})

	it('gives the release while Discogs has room', async () => {
		vi.mocked(canReadAhead).mockReturnValue(true)

		expect((await releasePath('?ahead')).status).toBe(200)
	})

	it('gives nothing and asks for nothing while Discogs has no room', async () => {
		vi.mocked(canReadAhead).mockReturnValue(false)

		const answers = [
			await releasePath('?ahead'),
			await sharedTracks(new Request('https://vinyl.test/?ahead'), {
				params: Promise.resolve({ id: 'ada', recordId: '7' }),
			}),
		]

		expect(answers.map(({ status }) => status)).toEqual([204, 204])

		expect(getRelease).not.toHaveBeenCalled()
	})

	it('gives a signed-in reader nothing while the requests of the guests are used up', async () => {
		vi.mocked(canReadAhead).mockImplementation(({ pool }) => pool !== 'guests')

		const answer = await sharedTracks(new Request('https://vinyl.test/?ahead'), {
			params: Promise.resolve({ id: 'ada', recordId: '7' }),
		})

		expect(answer.status).toBe(204)

		expect(readSharedCollection).not.toHaveBeenCalled()
	})

	it('never refuses a reader for it', async () => {
		vi.mocked(canReadAhead).mockReturnValue(false)

		expect((await releasePath('')).status).toBe(200)
	})
})

describe('a shared collection', () => {
	const open = (recordId: string) =>
		sharedTracks(new Request('https://vinyl.test'), {
			params: Promise.resolve({ id: 'ada', recordId }),
		})

	beforeEach(() => {
		vi.mocked(readAccount).mockResolvedValue(undefined)

		vi.mocked(readSharedCollection).mockResolvedValue({
			records: [makeRecord({ id: '7', releaseId: '100' })],
			folders: FOLDERS,
		})

		vi.mocked(getRelease).mockResolvedValue(makeRelease())
	})

	it('gives a guest the tracks of its records only', async () => {
		expect(await (await open('7')).json()).toEqual(makeRelease().tracks)

		expect(getRelease).toHaveBeenCalledExactlyOnceWith(GUEST, '100')

		expect((await open('8')).status).toBe(404)

		expect(getRelease).toHaveBeenCalledOnce()
	})

	it('reads the tracks with the requests of a signed-in reader', async () => {
		vi.mocked(readAccount).mockResolvedValue(ACCOUNT)

		await open('7')

		expect(getRelease).toHaveBeenCalledExactlyOnceWith(ACCOUNT, '100')
	})

	it('is not there at the address of no collection', async () => {
		vi.mocked(readSharedCollection).mockResolvedValue(undefined)

		const context = { params: Promise.resolve({ id: 'ada' }) }

		expect((await sharedRecords(new Request('https://vinyl.test'), context)).status).toBe(404)

		expect((await sharedFolders(new Request('https://vinyl.test'), context)).status).toBe(404)

		expect((await open('7')).status).toBe(404)
	})

	it('gives a guest the folders', async () => {
		const context = { params: Promise.resolve({ id: 'ada' }) }

		const answer = await sharedFolders(new Request('https://vinyl.test'), context)

		expect(await answer.json()).toEqual(FOLDERS)
	})
})

describe('the years of the albums', () => {
	const path = async (...ids: string[]) => {
		const { NextRequest } = await import('next/server')

		return years(
			new NextRequest(
				`https://vinyl.test/api/catalog/years?${new URLSearchParams(ids.map((id) => ['album', id]))}`,
			),
		)
	}

	it('reads 10 albums at most, and no text that is not an id', async () => {
		const ids = Array.from({ length: 12 }, (_, at) => `${at + 1}`)

		expect((await path('../x', ...ids)).status).toBe(200)

		expect(vi.mocked(readAlbumYears).mock.lastCall?.[1]).toEqual(ids.slice(0, 10))
	})

	it('refuses a guest', async () => {
		vi.mocked(readAccount).mockResolvedValue(undefined)

		expect((await path('1')).status).toBe(401)
	})
})
