import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchElectionRaces, fetchRace } from '../api/race-api'
import { findElection } from '../elections/registry'

const midterms = findElection('2026', 'us', 'midterms')

if (midterms === undefined) throw new Error('The registry has no 2026 Midterms.')

/** Stubs the answer of the route handler, and gives the stub. */
function answer(response: Response) {
	const fetch = vi.fn(async () => response)

	vi.stubGlobal('fetch', fetch)

	return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('race api', () => {
	it('asks the route handler of the election for one race', async () => {
		const fetch = answer(Response.json({ id: 87087 }))

		await expect(fetchRace(midterms, 87087)).resolves.toEqual({ id: 87087 })

		expect(fetch).toHaveBeenCalledWith('/api/elections/2026/us/midterms/races/87087', {
			signal: undefined,
		})
	})

	it('asks the route handler of the election for its races', async () => {
		const fetch = answer(Response.json([]))

		await expect(fetchElectionRaces(midterms)).resolves.toEqual([])

		expect(fetch).toHaveBeenCalledWith('/api/elections/2026/us/midterms/races', {
			signal: undefined,
		})
	})

	it('fails when the route handler gives no races', async () => {
		answer(Response.json({ message: 'Unknown election' }, { status: 404 }))

		await expect(fetchElectionRaces(midterms)).rejects.toThrow('The races did not load. Try again.')
	})
})
