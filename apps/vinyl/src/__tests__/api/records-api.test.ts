import { expect, it, vi } from 'vitest'
import {
	createRecord,
	fetchRecord,
	fetchRecords,
	fetchTracks,
	importRecords,
	removeRecords,
	saveRecord,
	saveTracks,
} from '../../api/records-api'
import { releaseDraft } from '../../utilities/release-draft'
import { makeRecord, makeRelease } from '../fixtures'

/** Each request that a call sends. */
const send = vi.hoisted(() => vi.fn<(method: string, path: string, init?: unknown) => unknown>())

vi.mock('shared/mimir', () => ({
	createMimirClient: () => {
		const answer = (method: string) => async (path: string, init?: unknown) => ({
			data: send(method, path, init),
			response: { ok: true, status: 200 },
		})

		return { GET: answer('GET'), POST: answer('POST'), PUT: answer('PUT') }
	},
}))

const { signal } = new AbortController()

const draft = releaseDraft(makeRelease())

it.each([
	['reads the list', () => fetchRecords(signal), 'GET', '/api/vinyl', { signal }],
	[
		'reads one record',
		() => fetchRecord('r1', signal),
		'GET',
		'/api/vinyl/{id}',
		{ params: { path: { id: 'r1' } }, signal },
	],
	['reads the tracks', () => fetchTracks(signal), 'GET', '/api/vinyl/tracks', { signal }],
	['adds a record', () => createRecord(draft), 'POST', '/api/vinyl', { body: draft }],
	[
		'saves a record',
		() => saveRecord('r1', draft),
		'PUT',
		'/api/vinyl/{id}',
		{ params: { path: { id: 'r1' } }, body: draft },
	],
])('%s', async (_, call, ...request) => {
	const record = makeRecord()

	send.mockReset().mockReturnValue(record)

	expect(await call()).toBe(record)

	expect(send).toHaveBeenCalledExactlyOnceWith(...request)
})

it('adds the records of a file, and gives their ids', async () => {
	send.mockReset().mockReturnValue({ ids: ['r1', 'r2'] })

	expect(await importRecords([draft, draft])).toEqual(['r1', 'r2'])

	expect(send).toHaveBeenCalledExactlyOnceWith('POST', '/api/vinyl/import', {
		body: { records: [draft, draft] },
	})
})

it('removes records', async () => {
	send.mockReset()

	await removeRecords(['r1', 'r2'])

	expect(send).toHaveBeenCalledExactlyOnceWith('POST', '/api/vinyl/remove', {
		body: { ids: ['r1', 'r2'] },
	})
})

it('saves only the tracks of a record', async () => {
	const { tracks } = makeRecord()

	await saveTracks('r1', tracks)

	expect(send).toHaveBeenLastCalledWith('PUT', '/api/vinyl/{id}/tracks', {
		params: { path: { id: 'r1' } },
		body: { tracks },
	})
})
