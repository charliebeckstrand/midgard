import { requireGateway } from 'auth'
import { beforeEach, expect, it, vi } from 'vitest'
import { readSharedCollection, readSharedItem } from '../../server/collection'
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
