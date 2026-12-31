import { describe, expect, it, vi } from 'vitest'
import { findElection } from '../elections/registry'
import { specialElectionIds } from '../server/races'
import { electionResults, officeRaces } from '../server/results'
import { packOffices, unpackOffices } from '../utilities/office-pack'
import { raceKind } from '../utilities/results'
import governors from './fixtures/governors.json'
import house from './fixtures/house.json'
import fifth from './fixtures/la-05-runoff.json'
import sixth from './fixtures/la-06-runoff.json'
import runoffs from './fixtures/runoff-search.json'
import senate from './fixtures/senate.json'

const cacheLife = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ cacheLife }))

const midterms = findElection('2026', 'us', 'midterms')

if (!midterms) throw new Error('Missing midterms.')

const answers: Record<string, unknown> = {
	87528: senate,
	87524: house,
	87535: governors,
	192000: fifth,
	192001: sixth,
}

const florida = {
	id: senate.region_results.fl.election_id,
	country: 'US',
	election_date: '2026-11-03T05:00:00.000Z',
	election_name: 'Florida US Senate Special',
}

function stubSearch(search: () => Response, results = answers) {
	const requests: URL[] = []
	vi.stubGlobal('fetch', async (url: string) => {
		const address = new URL(url)

		if (address.pathname === '/api/v2/race/search') {
			if (address.searchParams.get('query') === 'Runoff')
				return Response.json({ count: runoffs.length, races: runoffs })

			requests.push(address)
			return search()
		}

		return Response.json(results[address.pathname.split('/').pop() ?? ''])
	})

	return requests
}

describe('special elections', () => {
	it('caches only the IDs for hours, independent of the count', async () => {
		stubSearch(() => Response.json({ count: 1, races: [florida] }))

		expect(await specialElectionIds(midterms.date)).toEqual(new Set([florida.id]))

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith('hours')
	})

	it('rejects a first round ID that belongs to another office', async () => {
		const districts = house.region_results
		stubSearch(() => Response.json({ count: 1, races: [florida] }), {
			...answers,
			87524: {
				...house,
				region_results: {
					...districts,
					'la-05': { ...districts['la-05'], election_id: florida.id },
				},
			},
		})

		await expect(electionResults(midterms)).rejects.toThrow(
			`Race ${florida.id} belongs to more than one office.`,
		)
	})

	it('uses the runoff details when the first round has no match', async () => {
		stubSearch(() => Response.json({ count: 0, races: [] }), {
			...answers,
			192000: { ...fifth, election_name: 'Special election runoff' },
		})

		const results = await electionResults(midterms)
		const entry = results[1]?.entries.find(({ raceId }) => raceId === 192000)

		expect(raceKind(entry ?? null)).toBe('Special election runoff')
	})

	it('uses one search across offices and keeps the labels in the layout', async () => {
		const races = [
			florida,
			{
				...florida,
				id: senate.region_results.oh.election_id,
				election_name: 'Ohio US Senate Special General',
			},
			{ ...florida, id: senate.region_results.ga.election_id, election_name: 'Georgia US Senate' },
			{ ...florida, id: senate.region_results.ak.election_id, country: 'BR' },
			{ ...florida, id: senate.region_results.mn.election_id, election_date: '2024-11-03' },
			{ ...florida, id: 999999 },
			{
				...florida,
				id: house.region_results['la-05'].election_id,
				election_name: 'House special election',
			},
		]
		const requests = stubSearch(() => Response.json({ count: races.length, races }))

		const results = await electionResults(midterms)

		expect(requests).toHaveLength(1)

		expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toMatchObject({
			country: 'US',
			query: 'Special',
			startDate: midterms.date,
			endDate: midterms.date,
		})

		expect(Number(requests[0]?.searchParams.get('limit'))).toBeGreaterThan(344)

		const offices = unpackOffices(packOffices(officeRaces(results)))

		expect(
			offices.flatMap(({ entries }) =>
				entries.filter((entry) => entry.special).map((entry) => [entry.raceId, raceKind(entry)]),
			),
		).toEqual([
			[87068, 'Special election'],
			[87527, 'Special election'],
			[192000, 'Special election runoff'],
		])
	})

	it.each([
		['unavailable', () => new Response(null, { status: 503 })],
		['incomplete', () => Response.json({ count: 2, races: [florida] })],
		['invalid ID', () => Response.json({ count: 1, races: [{ ...florida, id: -1 }] })],
		['invalid', () => new Response('{')],
		[
			'offline',
			() => {
				throw new TypeError('Offline')
			},
		],
	] as const)('still gives the results when search is %s', async (_, response) => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		stubSearch(response)

		const results = await electionResults(midterms)
		const entry = results[0]?.entries.find(({ raceId }) => raceId === florida.id)

		expect(entry?.candidates.length).toBeGreaterThan(0)

		expect(raceKind(entry ?? null)).toBeNull()

		expect(cacheLife).toHaveBeenCalledWith('seconds')
	})
})
