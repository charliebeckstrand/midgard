import { beforeEach, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders, removeFolder, renameFolder } from '../../api/folders-api'
import {
	createRecord,
	fetchRecords,
	moveRecords,
	removeRecords,
	saveRecord,
} from '../../api/records-api'
import { fetchSharedFolders, fetchSharedRecords, fetchSharedTracks } from '../../api/shared-api'
import { FOLDERS, makeRecord } from '../fixtures'

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
	vi.stubGlobal('fetch', request.mockReset())
})

const record = makeRecord({ folderId: '9' })

/** The part of the record that a write sends. */
const ref = { id: 'r1', releaseId: 'united', folderId: '9' }

it.each([
	['the records', () => fetchRecords(), '/api/collection/records'],
	['the folders', () => fetchFolders(), '/api/collection/folders'],
	['the records of a shared page', () => fetchSharedRecords('ada'), '/api/collections/ada/records'],
	['the folders of a shared page', () => fetchSharedFolders('ada'), '/api/collections/ada/folders'],
	[
		'the tracks of a shared record',
		() => fetchSharedTracks('ada', '7'),
		'/api/collections/ada/tracks/7',
	],
])('reads %s', async (_, call, path) => {
	request.mockResolvedValue(Response.json(FOLDERS))

	expect(await call()).toEqual(FOLDERS)

	expect(request).toHaveBeenCalledExactlyOnceWith(path, expect.anything())
})

it.each([
	[
		'a change',
		() => saveRecord(record, { rating: 4 }),
		'POST',
		'records/change',
		{ record: ref, change: { rating: 4 } },
	],
	[
		'a move',
		() => moveRecords([record], null),
		'POST',
		'records/move',
		{ records: [ref], folderId: null },
	],
	['a removal', () => removeRecords([record]), 'POST', 'records/remove', { records: [ref] }],
	[
		'a new name',
		() => renameFolder({ id: '9', name: 'Study' }),
		'PUT',
		'folders/9',
		{ name: 'Study' },
	],
	['the end of a folder', () => removeFolder('9'), 'DELETE', 'folders/9', {}],
])('sends %s', async (_, call, method, path, body) => {
	request.mockResolvedValue(new Response(null, { status: 204 }))

	expect(await call()).toBeUndefined()

	const [url, init] = request.mock.calls[0] ?? []

	expect([init?.method, url]).toEqual([method, `/api/collection/${path}`])

	expect(JSON.parse(String(init?.body))).toEqual(body)
})

it('gives the id of a new record, and a new folder', async () => {
	request.mockResolvedValueOnce(Response.json({ id: '7' }))

	expect(await createRecord({ releaseId: '100', folderId: '9' })).toBe('7')

	request.mockResolvedValueOnce(Response.json(FOLDERS[0]))

	expect(await createFolder('Living room')).toEqual(FOLDERS[0])
})
