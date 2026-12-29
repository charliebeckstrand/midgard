import type { Session } from 'auth'
import { getSession } from 'auth'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type * as CollectionModule from '../../server/collection'
import { showsToStranger } from '../../server/discogs-client'
import { readFolders, readRecords, readUsername } from '../../server/discogs-collection'
import { FOLDERS, clearProcess, makeRecord } from '../fixtures'

/** Whether a request came, which `connection` of Next waits for. */
const connect = vi.hoisted(() => vi.fn(async () => {}))

vi.mock('next/server', () => ({ connection: connect }))

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('../../server/discogs-client', () => ({ showsToStranger: vi.fn() }))

vi.mock('../../server/discogs-collection', () => ({
	collectionPath: async (rest: string) => `users/ada/collection/${rest}`,
	readFolders: vi.fn(),
	readRecords: vi.fn(),
	readUsername: vi.fn(async () => 'ada'),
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
	vi.mocked(showsToStranger).mockReset().mockResolvedValue(true)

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
			sharing: { id: 'ada', isPublic: true },
			records: { data: [record], readAt: expect.any(Number) },
			folders: { data: FOLDERS, readAt: expect.any(Number) },
		})
	})

	it('shows the collection when Discogs does not tell whether it is public', async () => {
		signIn('admin')

		vi.mocked(showsToStranger).mockRejectedValue(new Error('429'))

		expect(await collection.readOwnCollection('ada')).toMatchObject({
			sharing: { isPublic: false },
			records: { data: [record] },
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

		// A visitor would now cause a new read of the privacy setting. The owner does not wait for one.
		vi.setSystemTime(10 * 60 * 1000)

		await collection.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()

		expect(readFolders).toHaveBeenCalledOnce()

		expect(showsToStranger).toHaveBeenCalledOnce()

		vi.setSystemTime(4 * 60 * 60 * 1000)

		await collection.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledTimes(2)
	})

	it('come from Discogs again after a write', async () => {
		await collection.readOwnCollection('ada')

		vi.mocked(readRecords).mockResolvedValue([added])

		vi.mocked(readFolders).mockResolvedValue([])

		vi.mocked(showsToStranger).mockResolvedValue(false)

		collection.forgetOwnCollection()

		expect(await collection.readOwnCollection('ada')).toMatchObject({
			records: { data: [added] },
			folders: { data: [] },
			sharing: { isPublic: false },
		})
	})

	it('are the same for the pages and the route handlers, which have a copy of the module each', async () => {
		await collection.readOwnCollection('ada')

		vi.resetModules()

		const routes = await import('../../server/collection')

		await routes.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()

		routes.forgetOwnCollection()

		await collection.readOwnCollection('ada')

		expect(readRecords).toHaveBeenCalledTimes(2)
	})

	it('are those of the last read of the browser, which also tells whether the collection is public', async () => {
		await collection.readOwnCollection('ada')

		vi.mocked(readRecords).mockResolvedValue([added])

		vi.mocked(readFolders).mockResolvedValue([])

		vi.mocked(showsToStranger).mockResolvedValue(false)

		expect(await collection.refreshRecords()).toEqual([added])

		expect(await collection.refreshFolders()).toEqual([])

		expect(await collection.readOwnCollection('ada')).toMatchObject({
			records: { data: [added] },
			folders: { data: [] },
			sharing: { isPublic: false },
		})

		expect(readRecords).toHaveBeenCalledTimes(2)
	})
})

describe('readSharedCollection', () => {
	it('gives a public collection without the conditions and the notes, and reads it once', async () => {
		const { mediaCondition: _media, sleeveCondition: _sleeve, notes: _notes, ...shown } = record

		expect(await collection.readSharedCollection('ada')).toStrictEqual({
			records: [shown],
			folders: FOLDERS,
		})

		await collection.readSharedCollection('ada')

		expect(readRecords).toHaveBeenCalledOnce()
	})

	it('gives nothing for a private collection, or for that of another account', async () => {
		vi.mocked(showsToStranger).mockResolvedValue(false)

		expect(await collection.readSharedCollection('ada')).toBeUndefined()

		expect(await collection.readSharedCollection('grace')).toBeUndefined()

		expect(readRecords).not.toHaveBeenCalled()
	})
})

it('reads nothing while Next renders the page before a request', async () => {
	vi.mocked(readUsername).mockClear()

	connect.mockReturnValue(new Promise(() => {}))

	void collection.readOwnCollection('ada')

	void collection.readSharedCollection('ada')

	await new Promise((resolve) => setTimeout(resolve))

	connect.mockReset().mockResolvedValue()

	expect(readUsername).not.toHaveBeenCalled()
})
