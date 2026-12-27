import { describe, expect, it, vi } from 'vitest'
import { deletePicks, listPicks, savePicks } from '../api/predictions-api'

// Stubs the gateway with one answer, and the page location with a spy.
function stub(response: Response) {
	const assign = vi.fn()

	vi.stubGlobal(
		'fetch',
		vi.fn(async () => response),
	)
	vi.stubGlobal('window', { location: { assign } })

	return assign
}

function json(body: unknown, status: number) {
	return Response.json(body, { status })
}

describe('predictions api', () => {
	it('throws an ended session with its status, for the query client to send to the sign-in page', async () => {
		const assign = stub(json({ error: 'unauthorized', message: 'Not signed in' }, 401))

		await expect(listPicks(2026)).rejects.toMatchObject({ message: 'Not signed in', status: 401 })

		expect(assign).not.toHaveBeenCalled()
	})

	it('throws the message of the service and stays on the page', async () => {
		const assign = stub(json({ error: 'conflict', message: 'The week has kicked off' }, 409))

		await expect(deletePicks(2026, 5)).rejects.toThrow('The week has kicked off')

		expect(assign).not.toHaveBeenCalled()
	})

	it('answers with the stored picks', async () => {
		const stored = { g1: { team: 'KC', line: -3.5 } }

		stub(json(stored, 200))

		await expect(savePicks(2026, 5, { g1: 'KC' })).resolves.toEqual(stored)
	})

	// The route handlers of `app/api/picks` check the kickoffs, so a write must
	// have their path. The gateway takes any other one.
	it.each([
		['PUT', () => savePicks(2026, 5, { g1: 'KC' })],
		['DELETE', () => deletePicks(2026, 5)],
	])('sends a %s to the route that checks the kickoffs', async (method, write) => {
		stub(json({}, 200))

		await write()

		const [request] = vi.mocked(fetch).mock.calls[0] as unknown as [Request]

		expect(request.method).toBe(method)

		expect(new URL(request.url).pathname).toBe('/api/picks/2026/5')
	})

	it('answers a delete with nothing', async () => {
		stub(new Response(null, { status: 204 }))

		await expect(deletePicks(2026, 5)).resolves.toBeUndefined()
	})
})
