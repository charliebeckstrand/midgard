import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findElection } from '../elections/registry'
import { isKnownRace, listedElections } from '../server/results'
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
				whole: null,
				// The key of a district, which a statewide race reads by its state.
				regions: [{ ...region, key: brazil.has(id) ? 'sp' : 'ga-06', reporting, candidates }],
			}))

			return (await listedElections()).map((election) => election.status)
		}

		expect(await statuses(60)).toEqual(['live', 'live'])

		expect(await statuses(99.9)).toEqual(['past', 'past'])
	})
})

describe('isKnownRace', () => {
	const midterms = findElection('2026', 'us', 'midterms')

	const read = US_READER.readNationalRace(87528, senate, [])

	const [region] = read.regions

	if (midterms === undefined || region === undefined) throw new Error('The fixture has no race.')

	it('knows only the races of the election, and reads no other election', async () => {
		nationalRace.mockImplementation(async (id) => {
			if (brazil.has(id)) throw new Error('Brazil did not answer.')

			return { ...read, id, regions: id === 87528 ? [region] : [] }
		})

		expect(await isKnownRace(midterms, region.raceId)).toBe(true)

		expect(await isKnownRace(midterms, 1)).toBe(false)
	})
})
