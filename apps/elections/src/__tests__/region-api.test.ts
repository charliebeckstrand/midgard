import { expect, it, vi } from 'vitest'
import { fetchSubregionResults } from '../api/region-api'
import { findRegion } from '../elections/regions'
import { findElection } from '../elections/registry'

const election = findElection('2026', 'us', 'midterms')
const region = findRegion('us', 'ga')

if (election === undefined || region === undefined) throw new Error('Georgia was not found.')

it('uses the server read time even for a missing county', async () => {
	const fetch = vi.fn(async () =>
		Response.json(
			{ message: 'Unknown region' },
			{ status: 404, headers: { 'X-Elections-Read-At': '123' } },
		),
	)

	vi.stubGlobal('fetch', fetch)

	await expect(fetchSubregionResults(election, region, '13121')).resolves.toEqual({
		data: null,
		readAt: 123,
	})

	expect(fetch).toHaveBeenCalledWith('/api/elections/2026/us/midterms/regions/ga/13121', {
		signal: undefined,
	})
})
