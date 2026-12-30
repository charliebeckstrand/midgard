import { RequestError } from 'shared/auth'
import { describe, expect, it, vi } from 'vitest'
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

describe('race api', () => {
	it.each([404, 408, 429, 503])(
		'gives the query client the status of a failed read (%i)',
		async (status) => {
			answer(new Response(null, { status }))

			const read = fetchRace(midterms, 87087)

			await expect(read).rejects.toThrow(RequestError)

			await expect(read).rejects.toMatchObject({ status })

			await expect(fetchElectionRaces(midterms)).rejects.toMatchObject({ status })
		},
	)

	it('asks the route handler of the election for one race', async () => {
		const fetch = answer(
			Response.json({ id: 87087 }, { headers: { 'X-Elections-Read-At': '123' } }),
		)

		await expect(fetchRace(midterms, 87087)).resolves.toEqual({ data: { id: 87087 }, readAt: 123 })

		expect(fetch).toHaveBeenCalledWith('/api/elections/2026/us/midterms/races/87087', {
			signal: undefined,
		})
	})

	it.each([undefined, 'bad', '0', '-1', '1.5'])(
		'rejects an invalid read time (%s)',
		async (readAt) => {
			answer(
				Response.json(
					{ id: 87087 },
					{ headers: readAt === undefined ? {} : { 'X-Elections-Read-At': readAt } },
				),
			)

			await expect(fetchRace(midterms, 87087)).rejects.toThrow(
				'The results did not load. Try again.',
			)
		},
	)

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
