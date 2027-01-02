import type { Session } from 'auth'
import { getSession } from 'auth'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type * as CollectionModule from '../../server/collection'
import { readFolders, readRecords, readServerAccount } from '../../server/discogs-collection'
import { FOLDERS, clearProcess, makeRecord } from '../fixtures'

/** Whether a request came, which `connection` of Next waits for. */
const connect = vi.hoisted(() => vi.fn(async () => {}))

const ACCOUNT = vi.hoisted(() => ({ pool: 'server', username: 'ada' }))

vi.mock('next/server', () => ({ connection: connect }))

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('../../server/discogs-collection', () => ({
	readFolders: vi.fn(),
	readRecords: vi.fn(),
	readServerAccount: vi.fn(async () => ACCOUNT),
}))

const record = makeRecord({
	mediaCondition: 'NM',
	sleeveCondition: 'VG',
	notes: 'A gift',
	rating: 4,
})

const signIn = (...roles: string[]) =>
	vi.mocked(getSession).mockResolvedValue({ user: { id: 'u1', roles } } as Session)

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
	it('gives an admin the collection with each field', async () => {
		signIn('user', 'admin')

		expect(await collection.readOwnCollection('ada')).toEqual({
			user: { id: 'u1', roles: ['user', 'admin'] },
			records: { data: [record], readAt: expect.any(Number) },
			folders: { data: FOLDERS, readAt: expect.any(Number) },
		})
	})

	it('gives nothing to another user, to a guest, and for another collection', async () => {
		signIn('user')

		expect(await collection.readOwnCollection('ada')).toBeUndefined()

		vi.mocked(getSession).mockResolvedValue(undefined)

		expect(await collection.readOwnCollection('ada')).toBeUndefined()

		signIn('admin')

		expect(await collection.readOwnCollection('grace')).toBeUndefined()

		expect(readRecords).not.toHaveBeenCalled()
	})
})

describe('the lists that the server keeps for the owner', () => {
	beforeEach(() => signIn('admin'))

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
		const grace = { pool: 'grace', username: 'grace' }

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
			records: [shown],
			folders: FOLDERS,
		})

		await collection.readSharedCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()
	})

	it('keeps the lists of each account apart', async () => {
		const ids = async (id: string) =>
			(await collection.readSharedCollection(id))?.records.map((one) => one.id)

		await collection.readSharedCollection('ada')

		vi.mocked(readServerAccount).mockResolvedValueOnce({ pool: 'grace', username: 'grace' })

		vi.mocked(readRecords).mockResolvedValue([makeRecord({ id: 'added' })])

		expect(await ids('grace')).toEqual(['added'])

		expect(await ids('ada')).toEqual([record.id])
	})

	it('gives nothing for the collection of another account', async () => {
		expect(await collection.readSharedCollection('grace')).toBeUndefined()

		expect(readRecords).not.toHaveBeenCalled()
	})
})

it('reads nothing while Next renders the page before a request', async () => {
	vi.mocked(readServerAccount).mockClear()

	connect.mockReturnValue(new Promise(() => {}))

	void collection.readOwnCollection('ada')

	void collection.readSharedCollection('ada')

	await new Promise((resolve) => setTimeout(resolve))

	connect.mockReset().mockResolvedValue()

	expect(readServerAccount).not.toHaveBeenCalled()
})
