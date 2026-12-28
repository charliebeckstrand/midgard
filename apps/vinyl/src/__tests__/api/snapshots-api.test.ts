import { expect, it, vi } from 'vitest'
import {
	fetchSnapshots,
	removeSnapshot,
	restoreSnapshot,
	takeSnapshot,
} from '../../api/snapshots-api'
import { makeSnapshot } from '../fixtures'

/** Each request that a call sends. */
const send = vi.hoisted(() => vi.fn<(method: string, path: string, init?: unknown) => unknown>())

vi.mock('shared/mimir', () => ({
	createMimirClient: () => {
		const answer = (method: string) => async (path: string, init?: unknown) => ({
			data: send(method, path, init),
			response: { ok: true, status: 200 },
		})

		return { GET: answer('GET'), POST: answer('POST'), DELETE: answer('DELETE') }
	},
}))

const { signal } = new AbortController()

it.each([
	['reads the snapshots', () => fetchSnapshots(signal), 'GET', '/api/vinyl/snapshots', { signal }],
	['takes a snapshot', () => takeSnapshot(), 'POST', '/api/vinyl/snapshots', undefined],
	[
		'restores a snapshot',
		() => restoreSnapshot('s1'),
		'POST',
		'/api/vinyl/snapshots/{id}/restore',
		{ params: { path: { id: 's1' } } },
	],
])('%s', async (_, call, ...request) => {
	const answer = [makeSnapshot()]

	send.mockReset().mockReturnValue(answer)

	expect(await call()).toBe(answer)

	expect(send).toHaveBeenCalledExactlyOnceWith(...request)
})

it('removes a snapshot', async () => {
	send.mockReset()

	await removeSnapshot('s1')

	expect(send).toHaveBeenCalledExactlyOnceWith('DELETE', '/api/vinyl/snapshots/{id}', {
		params: { path: { id: 's1' } },
	})
})
