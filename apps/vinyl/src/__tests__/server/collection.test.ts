import type { Session } from 'auth'
import { getSession, requireGateway } from 'auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readOwnCollection, readSharedCollection, readSharedItem } from '../../server/collection'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('auth', () => ({ getSession: vi.fn(), requireGateway: vi.fn(), GatewayError: Error }))

vi.mock('../../server/mimir', () => ({ mimir: {} }))

const ID = 'cd061329-348f-46f7-b6c1-7460a88e5edb'

const { photos: _, ...shown } = makeRecord()

beforeEach(() => {
	vi.mocked(requireGateway).mockReset()
})

it('gives the records and the folders of a shared collection, with no photo', async () => {
	vi.mocked(requireGateway).mockImplementation(async (path) =>
		path.endsWith('/records') ? [shown] : FOLDERS,
	)

	expect(await readSharedCollection(ID)).toEqual({
		records: [{ ...shown, photos: [] }],
		folders: FOLDERS,
	})
})

it('gives nothing for a collection that is private or that does not exist', async () => {
	vi.mocked(requireGateway).mockResolvedValue(undefined)

	expect(await readSharedCollection(ID)).toBeUndefined()

	expect(vi.mocked(requireGateway).mock.calls.map(([, , options]) => options)).toEqual([
		{ absent: [404] },
		{ absent: [404] },
	])
})

it('reads nothing for a text that is not an id', async () => {
	expect(await readSharedCollection('../folders')).toBeUndefined()

	expect(await readSharedItem(ID, 'r1')).toBeUndefined()

	expect(await readSharedItem('c1', ID)).toBeUndefined()

	expect(requireGateway).not.toHaveBeenCalled()
})

describe('readOwnCollection', () => {
	const session = { user: { id: 'u1' } } as Session

	it('gives the collection of the user', async () => {
		vi.mocked(getSession).mockResolvedValue(session)

		const sharing = { id: ID, isPublic: false }

		vi.mocked(requireGateway).mockImplementation(async (path) => {
			if (path === '/api/vinyl/collection') return sharing

			return path === '/api/vinyl' ? [makeRecord()] : FOLDERS
		})

		expect(await readOwnCollection(ID)).toEqual({
			user: session.user,
			sharing,
			records: [makeRecord()],
			folders: FOLDERS,
		})
	})

	it('does not wait for the lists of another user, and does not fail with them', async () => {
		vi.mocked(getSession).mockResolvedValue(session)

		vi.mocked(requireGateway).mockImplementation(async (path) => {
			if (path === '/api/vinyl/collection') return { id: 'other', isPublic: true }

			return path === '/api/vinyl' ? new Promise(() => {}) : Promise.reject(new Error('503'))
		})

		expect(await readOwnCollection(ID)).toBeUndefined()
	})

	it('does not wait for the reads of a guest', async () => {
		vi.mocked(getSession).mockResolvedValue(undefined)

		vi.mocked(requireGateway).mockReturnValue(new Promise(() => {}))

		expect(await readOwnCollection(ID)).toBeUndefined()
	})
})
