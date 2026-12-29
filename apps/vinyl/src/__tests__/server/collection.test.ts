import type { Session } from 'auth'
import { getSession } from 'auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as CollectionModule from '../../server/collection'
import { readFolders, readRecords, readUsername } from '../../server/discogs-collection'
import { FOLDERS, makeRecord } from '../fixtures'

/** Whether a request came, which `connection` of Next waits for. */
const connect = vi.hoisted(() => vi.fn(async () => {}))

vi.mock('next/server', () => ({ connection: connect }))

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('../../server/discogs-collection', () => ({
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
	vi.mocked(readRecords).mockReset().mockResolvedValue([record])

	vi.mocked(readFolders).mockReset().mockResolvedValue(FOLDERS)

	// The module keeps what it read.
	vi.resetModules()

	collection = await import('../../server/collection')
})

describe('readOwnCollection', () => {
	it('gives an admin the collection with each field', async () => {
		signIn('user', 'admin')

		expect(await collection.readOwnCollection('ada')).toEqual({
			user: { id: 'u1', roles: ['user', 'admin'] },
			records: [record],
			folders: FOLDERS,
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

	it('gives nothing for the collection of another account', async () => {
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
