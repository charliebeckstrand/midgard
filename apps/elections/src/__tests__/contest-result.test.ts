import { afterEach, describe, expect, it, vi } from 'vitest'
import { findContest, findElection } from '../elections/registry'
import { contestResult } from '../server/results'
import house from './fixtures/house.json'
import fifthRunoff from './fixtures/la-05-runoff.json'
import sixthRunoff from './fixtures/la-06-runoff.json'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const midterms = findElection('2026', 'us', 'midterms')

const contest = midterms && findContest(midterms, 'house')

if (contest === undefined) throw new Error('The registry has no 2026 House.')

/** The answer of civicAPI to each race of the House that the registry names. */
const ANSWERS: Record<string, unknown> = {
	87524: house,
	192000: fifthRunoff,
	192001: sixthRunoff,
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('contestResult', () => {
	it('calls the Louisiana 5th and 6th Districts for the winners of their runoffs', async () => {
		vi.stubGlobal('fetch', async (url: string) =>
			Response.json(ANSWERS[url.slice(url.lastIndexOf('/') + 1)]),
		)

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
