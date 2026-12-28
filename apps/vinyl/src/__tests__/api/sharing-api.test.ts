import { beforeEach, expect, it, vi } from 'vitest'
import { fetchSharedTracks } from '../../api/catalog-api'
import { fetchSharedFolders, fetchSharedRecord, fetchSharedRecords } from '../../api/shared-api'
import { fetchSharing, saveSharing } from '../../api/sharing-api'
import { FOLDERS, makeRecord } from '../fixtures'

/** Each request that a call sends. */
const send = vi.hoisted(() => vi.fn<(method: string, path: string, init?: unknown) => unknown>())

vi.mock('shared/mimir', () => ({
	createMimirClient: () => {
		const answer = (method: string) => async (path: string, init?: unknown) => ({
			data: send(method, path, init),
			response: { ok: true, status: 200 },
		})

		return { GET: answer('GET'), PUT: answer('PUT') }
	},
}))

const { signal } = new AbortController()

// Mimir sends no photo of a shared record, not even an empty list.
const { photos: _, ...shown } = makeRecord()

beforeEach(() => {
	send.mockReset()
})

it('reads the records of a shared collection, each with no photo', async () => {
	send.mockReturnValue([shown])

	expect(await fetchSharedRecords('c1', signal)).toEqual([{ ...shown, photos: [] }])

	expect(send).toHaveBeenCalledExactlyOnceWith('GET', '/api/vinyl/collections/{id}/records', {
		params: { path: { id: 'c1' } },
		signal,
	})
})

it('reads one record of a shared collection, with no photo', async () => {
	send.mockReturnValue(shown)

	expect(await fetchSharedRecord('c1', 'r1', signal)).toEqual({ ...shown, photos: [] })

	expect(send).toHaveBeenCalledExactlyOnceWith(
		'GET',
		'/api/vinyl/collections/{id}/records/{recordId}',
		{ params: { path: { id: 'c1', recordId: 'r1' } }, signal },
	)
})

it('reads the folders of a shared collection', async () => {
	send.mockReturnValue(FOLDERS)

	expect(await fetchSharedFolders('c1', signal)).toBe(FOLDERS)

	expect(send).toHaveBeenCalledExactlyOnceWith('GET', '/api/vinyl/collections/{id}/folders', {
		params: { path: { id: 'c1' } },
		signal,
	})
})

it('reads and saves who sees the collection of the user', async () => {
	send.mockReturnValue({ id: 'c1', isPublic: true })

	expect(await fetchSharing(signal)).toEqual({ id: 'c1', isPublic: true })

	expect(send).toHaveBeenLastCalledWith('GET', '/api/vinyl/collection', { signal })

	await saveSharing(false)

	expect(send).toHaveBeenLastCalledWith('PUT', '/api/vinyl/collection', {
		body: { isPublic: false },
	})
})

it('reads the tracks that the catalog has for a shared record', async () => {
	const request = vi.fn(async (_url: RequestInfo | URL) => Response.json([]))

	vi.stubGlobal('fetch', request)

	expect(await fetchSharedTracks('c1', 'r1')).toEqual([])

	expect(request.mock.calls[0]?.[0]).toBe('/api/catalog/collections/c1/tracks/r1')

	vi.unstubAllGlobals()
})
