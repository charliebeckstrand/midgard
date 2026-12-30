import { expect, it, vi } from 'vitest'
import { fetchSubregionResults, fetchSubregionShapes, fetchSubregions } from '../api/region-api'
import { findRegion } from '../elections/regions'
import { findElection } from '../elections/registry'

const election = findElection('2026', 'us', 'midterms')
const region = findRegion('us', 'ga')

if (election === undefined || region === undefined) throw new Error('Georgia was not found.')

it('passes the status of a failed map or county read to the query client', async () => {
	vi.stubGlobal('fetch', async () => new Response(null, { status: 403 }))

	await expect(fetchSubregions('us')).rejects.toMatchObject({ status: 403 })

	await expect(fetchSubregionShapes(region)).rejects.toMatchObject({ status: 403 })

	await expect(fetchSubregionResults(election, region, '13121')).rejects.toMatchObject({
		status: 403,
	})
})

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
