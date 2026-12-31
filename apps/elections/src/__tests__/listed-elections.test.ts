import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { electionResults, findRaceEntry, listedElections } from '../server/results'
import type { NationalRace } from '../types'
import senate from './fixtures/senate.json'

const nationalRace = vi.hoisted(() => vi.fn<(id: number) => Promise<NationalRace>>())

/** The race of the US House. */
const HOUSE = 87524

/** The national races of Brazil. */
const brazil = new Set(
	findElection('2026', 'br', 'general')?.contests.map((contest) => contest.aggregate),
)

/** The key of a region or a district that the race of an office holds. */
function regionKey(id: number): string {
	if (brazil.has(id)) return 'sp'

	return id === HOUSE ? 'ga-06' : 'ga'
}

vi.mock('../server/races', () => ({
	nationalRace,
	race: vi.fn(),
	specialElectionIds: async () => new Set(),
}))

describe('listedElections', () => {
	it('keeps the links and dates of elections whose results are unavailable', async () => {
		const read = US_READER.readNationalRace(87528, senate, [])

		nationalRace.mockImplementation(async (id) => {
			if (brazil.has(id)) throw new CivicUnavailable('No answer.')

			return { ...read, id, regions: [] }
		})

		const listed = await listedElections()

		expect(listed.map(({ country, status }) => [country, status])).toEqual([
			['us', 'upcoming'],
			['nz', 'past'],
			['br', 'unavailable'],
		])

		expect(listed.at(-1)).toMatchObject({
			country: 'br',
			date: '2026-10-04',
			status: 'unavailable',
		})

		const election = findElection('2026', 'br', 'general')

		if (election === undefined) throw new Error('The registry has no Brazil election.')

		await expect(electionResults(election)).rejects.toThrow(CivicUnavailable)
	})

	it('reads no races of other countries for a page of New Zealand', async () => {
		const election = findElection('2026', 'nz', 'general')

		if (election === undefined) throw new Error('The registry has no New Zealand election.')

		nationalRace.mockClear()

		await expect(listedElections([election])).resolves.toEqual([{ ...election, status: 'past' }])

		expect(nationalRace).not.toHaveBeenCalled()
	})

	it('still rejects an invalid result', async () => {
		const error = new Error('Invalid seats.')

		nationalRace.mockRejectedValue(error)

		await expect(listedElections()).rejects.toBe(error)
	})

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
				regions: [{ ...region, raceId: id, key: regionKey(id), reporting, candidates }],
			}))

			// The result of New Zealand is declared, so it moves with no read.
			return (await listedElections())
				.filter((election) => election.country !== 'nz')
				.map((election) => election.status)
		}

		expect(await statuses(60)).toEqual(['live', 'live'])

		expect(await statuses(99.9)).toEqual(['past', 'past'])
	})
})

describe('findRaceEntry', () => {
	const midterms = findElection('2026', 'us', 'midterms')

	const read = US_READER.readNationalRace(87528, senate, [])

	const [region] = read.regions

	if (midterms === undefined || region === undefined) throw new Error('The fixture has no race.')

	it('knows only the races of the election, and reads no other election', async () => {
		nationalRace.mockImplementation(async (id) => {
			if (brazil.has(id)) throw new Error('Brazil did not answer.')

			return { ...read, id, regions: id === 87528 ? [region] : [] }
		})

		expect(await findRaceEntry(midterms, region.raceId)).toMatchObject({
			raceId: region.raceId,
			region: { country: 'us', key: region.key },
			district: null,
		})

		expect(await findRaceEntry(midterms, 1)).toBeUndefined()
	})

	it('rejects a race id shared by two offices in the same state', async () => {
		nationalRace.mockImplementation(async (id) => ({
			...read,
			id,
			regions: id === 87528 || id === 87535 ? [region] : [],
		}))

		await expect(electionResults(midterms)).rejects.toThrow(
			`Race ${region.raceId} belongs to more than one office.`,
		)
	})

	it('knows no race of a declared result, because its id names no race of civicAPI', async () => {
		const election = findElection('2026', 'nz', 'general')

		expect(election && (await findRaceEntry(election, 1))).toBeUndefined()
	})
})
