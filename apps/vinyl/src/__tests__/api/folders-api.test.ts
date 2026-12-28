import { expect, it, vi } from 'vitest'
import {
	createFolder,
	fetchFolders,
	moveRecords,
	orderFolders,
	removeFolder,
	renameFolder,
} from '../../api/folders-api'
import { FOLDERS } from '../fixtures'

/** Each request that a call sends. */
const send = vi.hoisted(() => vi.fn<(method: string, path: string, init?: unknown) => unknown>())

vi.mock('shared/mimir', () => ({
	createMimirClient: () => {
		const answer = (method: string) => async (path: string, init?: unknown) => ({
			data: send(method, path, init),
			response: { ok: true, status: 200 },
		})

		return {
			GET: answer('GET'),
			POST: answer('POST'),
			PUT: answer('PUT'),
			DELETE: answer('DELETE'),
		}
	},
}))

const { signal } = new AbortController()

const draft = { name: 'Attic', recordIds: ['r1'] }

it.each([
	['reads the folders', () => fetchFolders(signal), 'GET', '/api/vinyl/folders', { signal }],
	['adds a folder', () => createFolder(draft), 'POST', '/api/vinyl/folders', { body: draft }],
	[
		'renames a folder',
		() => renameFolder({ id: 'office', name: 'Study' }),
		'PUT',
		'/api/vinyl/folders/{id}',
		{ params: { path: { id: 'office' } }, body: { name: 'Study' } },
	],
	[
		'orders the folders',
		() => orderFolders(['office', 'living']),
		'PUT',
		'/api/vinyl/folders/order',
		{ body: { ids: ['office', 'living'] } },
	],
])('%s', async (_, call, ...request) => {
	send.mockReset().mockReturnValue(FOLDERS)

	expect(await call()).toBe(FOLDERS)

	expect(send).toHaveBeenCalledExactlyOnceWith(...request)
})

it.each([
	[
		'removes a folder',
		() => removeFolder('office'),
		'DELETE',
		'/api/vinyl/folders/{id}',
		{ params: { path: { id: 'office' } } },
	],
	[
		'moves records out of any folder',
		() => moveRecords(['r1', 'r2'], null),
		'POST',
		'/api/vinyl/move',
		{ body: { ids: ['r1', 'r2'], folderId: null } },
	],
])('%s', async (_, call, ...request) => {
	send.mockReset()

	await call()

	expect(send).toHaveBeenCalledExactlyOnceWith(...request)
})
