import { describe, expect, it, vi } from 'vitest'
import { findElection } from '../elections/registry'
import { US_READER } from '../server/readers/us'
import { listedElections } from '../server/results'
import type { NationalRace } from '../types'
import senate from './fixtures/senate.json'

const nationalRace = vi.hoisted(() => vi.fn<(id: number) => Promise<NationalRace>>())

/** The national races of Brazil. */
const brazil = new Set(
	findElection('2026', 'br', 'general')?.contests.map((contest) => contest.aggregate),
)

vi.mock('../server/races', () => ({ nationalRace, race: vi.fn() }))

describe('listedElections', () => {
	it('gives each election the status of its races', async () => {
		const [region] = US_READER.readNationalRace(87528, senate, []).regions

		const [leader] = region?.candidates ?? []

		if (region === undefined || leader === undefined) throw new Error('The fixture has no race.')

		const statuses = async (reporting: number) => {
			const candidates = [{ ...leader, votes: 900, winner: true }]

			nationalRace.mockImplementation(async (id) => ({
				id,
				name: 'Race',
				day: null,
				reporting,
				updated: '2026-12-04T05:49:52.190Z',
				parties: [],
				// The key of a district, which a statewide race reads by its state.
				regions: [{ ...region, key: brazil.has(id) ? 'sp' : 'ga-06', reporting, candidates }],
			}))

			return (await listedElections()).map(({ election }) => election.status)
		}

		expect(await statuses(60)).toEqual(['live', 'live'])

		expect(await statuses(99.9)).toEqual(['past', 'past'])
	})
})
