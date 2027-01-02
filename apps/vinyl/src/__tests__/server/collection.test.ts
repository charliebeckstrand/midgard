import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type * as CollectionModule from '../../server/collection'
import { DiscogsError } from '../../server/discogs-client'
import { readFolders, readRecords } from '../../server/discogs-collection'
import { readAccount } from '../../server/session'
import { FOLDERS, clearProcess, makeRecord } from '../fixtures'

/** Whether a request came, which `connection` of Next waits for. */
const connect = vi.hoisted(() => vi.fn(async () => {}))

const ACCOUNT = { pool: 'user:ada', username: 'ada', authorize: () => 'Discogs token=secret' }

vi.mock('next/server', () => ({ connection: connect }))

/** The headers of the request. */
const sent = vi.hoisted(() => new Headers())

vi.mock('next/headers', () => ({ headers: async () => sent }))

vi.mock('../../server/session', () => ({
	readAccount: vi.fn(),
	isUnauthorized: (error: { status?: number }) => error.status === 401,
}))

vi.mock('../../server/discogs-collection', () => ({
	readFolders: vi.fn(),
	readRecords: vi.fn(),
}))

const record = makeRecord({
	mediaCondition: 'NM',
	sleeveCondition: 'VG',
	notes: 'A gift',
	rating: 4,
})

const signIn = (username = 'ada', pool = ACCOUNT.pool) =>
	vi.mocked(readAccount).mockResolvedValue({ ...ACCOUNT, username, pool })

let collection: typeof CollectionModule

beforeEach(async () => {
	vi.mocked(readRecords).mockReset().mockResolvedValue([record])

	vi.mocked(readFolders).mockReset().mockResolvedValue(FOLDERS)

	// The process keeps what it read.
	clearProcess()

	vi.resetModules()

	collection = await import('../../server/collection')
})

describe('readOwnCollection', () => {
	it('gives the owner the collection with each field', async () => {
		signIn()

		expect(await collection.readOwnCollection('ada')).toEqual({
			username: 'ada',
			records: { data: [record], readAt: expect.any(Number) },
			folders: { data: FOLDERS, readAt: expect.any(Number) },
		})
	})

	it('gives nothing to another user and to a guest', async () => {
		signIn('grace')

		expect(await collection.readOwnCollection('ada')).toBeUndefined()

		vi.mocked(readAccount).mockResolvedValue(undefined)

		expect(await collection.readOwnCollection('ada')).toBeUndefined()

		expect(readRecords).not.toHaveBeenCalled()
	})

	it('ends the session of a token that the user took back', async () => {
		signIn()

		vi.mocked(readRecords).mockRejectedValue(new DiscogsError(401))

		await expect(collection.readOwnCollection('ada')).rejects.toMatchObject({
			digest: expect.stringContaining(';/login/expired;'),
		})
	})
})

describe('the lists that the server keeps for the owner', () => {
	beforeEach(() => signIn())

	const added = makeRecord({ id: 'added' })

	it('are those of the first read, which the browser then reads again at any age', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: 1000 })

		onTestFinished(() => void vi.useRealTimers())

		const first = await collection.readOwnCollection('ada')

		expect([first?.records.readAt, first?.folders.readAt]).toEqual([1000, 1000])

		vi.setSystemTime(1001)

		const next = await collection.readOwnCollection('ada')

		expect([next?.records.readAt, next?.folders.readAt]).toEqual([0, 0])

		vi.setSystemTime(10 * 60 * 1000)

		await collection.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()

		expect(readFolders).toHaveBeenCalledOnce()

		vi.setSystemTime(4 * 60 * 60 * 1000)

		await collection.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledTimes(2)
	})

	it('come from Discogs again after a write', async () => {
		await collection.readOwnCollection('ada')

		vi.mocked(readRecords).mockResolvedValue([added])

		vi.mocked(readFolders).mockResolvedValue([])

		collection.forgetOwnCollection(ACCOUNT)

		expect(await collection.readOwnCollection('ada')).toMatchObject({
			records: { data: [added] },
			folders: { data: [] },
		})
	})

	it('are apart from those of another account, also after a write', async () => {
		const grace = { ...ACCOUNT, pool: 'user:grace', username: 'grace' }

		vi.mocked(readRecords).mockImplementation(async ({ username }) =>
			username === 'ada' ? [record] : [added],
		)

		vi.mocked(readFolders).mockImplementation(async ({ username }) =>
			username === 'ada' ? FOLDERS : [],
		)

		await collection.readOwnCollection('ada')

		expect(await collection.refreshRecords(grace)).toEqual([added])

		expect(await collection.refreshFolders(grace)).toEqual([])

		collection.forgetOwnCollection(grace)

		expect(await collection.readOwnCollection('ada')).toMatchObject({
			records: { data: [record] },
			folders: { data: FOLDERS },
		})

		expect(readRecords).toHaveBeenCalledTimes(2)

		expect(readFolders).toHaveBeenCalledTimes(2)
	})

	it('are apart for each token of one account, so one that the user took back opens no newer list', async () => {
		await collection.readOwnCollection('ada')

		signIn('ada', 'user:old')

		vi.mocked(readRecords).mockRejectedValue(new DiscogsError(401))

		await expect(collection.readOwnCollection('ada')).rejects.toMatchObject({
			digest: expect.stringContaining(';/login/expired;'),
		})
	})

	it('are the same for the pages and the route handlers, which have a copy of the module each', async () => {
		await collection.readOwnCollection('ada')

		vi.resetModules()

		const routes = await import('../../server/collection')

		await routes.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()

		routes.forgetOwnCollection(ACCOUNT)

		await collection.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledTimes(2)
	})

	it('share each refresh across two tabs until the read ends', async () => {
		await collection.readOwnCollection('ada')

		vi.mocked(readRecords).mockResolvedValue([added])
		vi.mocked(readFolders).mockResolvedValue([])

		const refresh = () =>
			Promise.all([collection.refreshRecords(ACCOUNT), collection.refreshFolders(ACCOUNT)])

		const lists = [[added], []]

		expect(await Promise.all([refresh(), refresh()])).toEqual([lists, lists])

		expect(readRecords).toHaveBeenCalledTimes(2)

		expect(readFolders).toHaveBeenCalledTimes(2)

		await refresh()

		expect(readRecords).toHaveBeenCalledTimes(3)

		expect(readFolders).toHaveBeenCalledTimes(3)
	})

	it('start new reads after a write even while a refresh is in progress', async () => {
		const earlier = collection.refreshRecords(ACCOUNT)

		collection.forgetOwnCollection(ACCOUNT)

		vi.mocked(readRecords).mockResolvedValue([added])

		expect(await collection.refreshRecords(ACCOUNT)).toEqual([added])

		expect(await earlier).toEqual([record])

		expect((await collection.readOwnCollection('ada'))?.records.data).toEqual([added])

		expect(readRecords).toHaveBeenCalledTimes(2)
	})

	it('open a page while a refresh waits for Discogs, and after one that fails', async () => {
		await collection.readOwnCollection('ada')

		let fail = (_error: Error) => {}

		vi.mocked(readRecords).mockReturnValueOnce(
			new Promise((_, reject) => {
				fail = reject
			}),
		)

		const refresh = collection.refreshRecords(ACCOUNT)

		const lists = { records: { data: [record] }, folders: { data: FOLDERS } }

		expect(await collection.readOwnCollection('ada')).toMatchObject(lists)

		fail(new Error('down'))

		await expect(refresh).rejects.toThrow('down')

		expect(await collection.readOwnCollection('ada')).toMatchObject(lists)

		expect(readRecords).toHaveBeenCalledTimes(2)
	})

	it('are those of the last read of the browser, after which no page reads them again', async () => {
		await collection.readOwnCollection('ada')

		vi.mocked(readRecords).mockResolvedValue([added])

		vi.mocked(readFolders).mockResolvedValue([])

		expect(await collection.refreshRecords(ACCOUNT)).toEqual([added])

		expect(await collection.refreshFolders(ACCOUNT)).toEqual([])

		expect(await collection.readOwnCollection('ada')).toMatchObject({
			records: { data: [added] },
			folders: { data: [] },
		})

		expect(readRecords).toHaveBeenCalledTimes(2)
	})
})

describe('readSharedCollection', () => {
	it('gives the collection without the conditions and the notes, and reads it once', async () => {
		const { mediaCondition: _media, sleeveCondition: _sleeve, notes: _notes, ...shown } = record

		expect(await collection.readSharedCollection('ada')).toStrictEqual({
			records: [{ ...shown, albumYear: undefined }],
			folders: FOLDERS,
		})

		await collection.readSharedCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()
	})

	it('keeps the lists of each account apart', async () => {
		const ids = async (id: string) =>
			(await collection.readSharedCollection(id))?.records.map((one) => one.id)

		await collection.readSharedCollection('ada')

		vi.mocked(readRecords).mockResolvedValue([makeRecord({ id: 'added' })])

		expect(await ids('grace')).toEqual(['added'])

		expect(await ids('ada')).toEqual([record.id])
	})

	it.each([403, 404])(
		'gives nothing for a collection that Discogs answers with %i',
		async (status) => {
			// The module of this test is a new copy, with a class of its own.
			const client = await import('../../server/discogs-client')

			vi.mocked(readRecords).mockRejectedValue(new client.DiscogsError(status))

			expect(await collection.readSharedCollection('grace')).toBeUndefined()
		},
	)

	it('fails while Discogs is busy, and not as a collection that is not there', async () => {
		vi.mocked(readRecords).mockRejectedValue(new DiscogsError(429))

		await expect(collection.readSharedCollection('grace')).rejects.toThrow('429')
	})

	it('reads ten collections in five minutes for one network, and still gives the kept ones', async () => {
		vi.useFakeTimers()

		onTestFinished(() => {
			vi.useRealTimers()

			sent.delete('do-connecting-ip')
		})

		const ask = (name: string, address: string) => {
			sent.set('do-connecting-ip', address)

			return collection.readSharedCollection(name)
		}

		for (let index = 0; index < 10; index += 1) await ask(`a${index}`, `2001:db8::${index}:1:1:1`)

		await expect(ask('a10', '2001:db8::1')).rejects.toThrow('429')

		expect(readRecords).toHaveBeenCalledTimes(10)

		expect(await ask('a0', '2001:db8::1')).toBeDefined()

		expect(await ask('a10', '203.0.113.9')).toBeDefined()

		await vi.advanceTimersByTimeAsync(5 * 60 * 1000)

		expect(await ask('a11', '2001:db8::1')).toBeDefined()
	})

	it('reads what Discogs shows to everyone, also for the owner', async () => {
		signIn()

		await collection.readSharedCollection('ada')

		expect(readRecords).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ pool: 'guests', username: 'ada' }),
		)
	})

	it.each(['..', '.', 'a/b', 'a?b', ''])(
		'asks Discogs for nothing with the name %j',
		async (id) => {
			expect(await collection.readSharedCollection(id)).toBeUndefined()

			expect(readRecords).not.toHaveBeenCalled()
		},
	)
})

it('reads nothing while Next renders the page before a request', async () => {
	vi.mocked(readAccount).mockClear()

	connect.mockReturnValue(new Promise(() => {}))

	void collection.readOwnCollection('ada')

	void collection.readSharedCollection('ada')

	await new Promise((resolve) => setTimeout(resolve))

	connect.mockReset().mockResolvedValue()

	expect(readAccount).not.toHaveBeenCalled()

	expect(readRecords).not.toHaveBeenCalled()
})

it('puts the years that the server knows on the records, also after a write', async () => {
	signIn()

	const { keepAlbumYear } = await import('../../server/album-years')

	keepAlbumYear(record.albumId, 1969, Date.now())

	collection.forgetOwnCollection(ACCOUNT)

	const own = await collection.readOwnCollection('ada')

	const shared = await collection.readSharedCollection('ada')

	expect(own?.records.data).toEqual([{ ...record, albumYear: 1969 }])

	expect(shared?.records).toMatchObject([{ albumYear: 1969 }])

	expect(await collection.refreshRecords(ACCOUNT)).toMatchObject([{ albumYear: 1969 }])
})
