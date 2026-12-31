import { afterEach, describe, expect, it, vi } from 'vitest'
import { findContest, findElection } from '../elections/registry'
import { contestResult } from '../server/results'
import house from './fixtures/house.json'
import fifthRunoff from './fixtures/la-05-runoff.json'
import sixthRunoff from './fixtures/la-06-runoff.json'
import search from './fixtures/runoff-search.json'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const midterms = findElection('2026', 'us', 'midterms')

const contest = midterms && findContest(midterms, 'house')

if (contest === undefined) throw new Error('The registry has no 2026 House.')

/** The answer of civicAPI to the House and its two runoffs. */
const ANSWERS: Record<string, unknown> = {
	87524: house,
	192000: fifthRunoff,
	192001: sixthRunoff,
}

function stubRaces(answers: Record<string, unknown>) {
	vi.stubGlobal('fetch', async (url: string) =>
		url.includes('/race/search')
			? Response.json({ count: search.length, races: search })
			: Response.json(answers[url.slice(url.lastIndexOf('/') + 1)]),
	)
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('contestResult', () => {
	it('corrects one Louisiana call and withdraws the other in the districts and the totals', async () => {
		const callLeader = (key: 'la-05' | 'la-06') => {
			const district = house.region_results[key]

			return {
				...district,
				candidates: district.candidates.map((candidate, index) => ({
					...candidate,
					winner: index === 0,
				})),
			}
		}

		// The first candidate in each district of the capture is a Democrat.
		const aggregate = {
			...house,
			candidates: house.candidates.map((party) =>
				party.party === 'Democratic' ? { ...party, seats: party.seats + 2 } : party,
			),
			region_results: {
				...house.region_results,
				'la-05': callLeader('la-05'),
				'la-06': callLeader('la-06'),
			},
		}

		const open = {
			...sixthRunoff,
			candidates: sixthRunoff.candidates.map((candidate) => ({ ...candidate, winner: false })),
		}

		stubRaces({ ...ANSWERS, 87524: aggregate, 192001: open })

		const { entries, national } = await contestResult('us', contest)

		const districts = entries.filter((entry) => entry.region.key === 'la')

		expect(
			districts.map(({ district, called, candidates }) => [
				district,
				called,
				candidates.find((candidate) => candidate.winner)?.party,
			]),
		).toEqual([
			['05', true, 'Republican'],
			['06', false, undefined],
		])

		expect(national.parties.map(({ party, seats }) => [party, seats])).toEqual([
			['Democratic', 252],
			['Republican', 162],
		])
	})

	it('calls the Louisiana 5th and 6th Districts for the winners of their runoffs', async () => {
		stubRaces(ANSWERS)

		const { entries, national } = await contestResult('us', contest)

		const louisiana = entries.filter((entry) => entry.region.key === 'la')

		expect(
			louisiana.map(({ district, called, candidates }) => [
				district,
				called,
				candidates.find((candidate) => candidate.winner)?.name,
			]),
		).toEqual([
			['05', true, 'Gabe Firment'],
			['06', true, 'Blake Miguez'],
		])

		// The capture of the national race has 161 seats, without the two runoffs.
		expect(national.parties.find((party) => party.party === 'Republican')?.seats).toBe(163)
	})
})
