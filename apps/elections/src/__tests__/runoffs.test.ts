import { describe, expect, it } from 'vitest'
import { readNationalRace, readRace } from '../server/civic-race'
import { atlasCountyNames } from '../server/county-names'
import { applyRunoffs } from '../server/runoffs'
import type { NationalRace } from '../types'
import house from './fixtures/house.json'
import runoffRace from './fixtures/la-05-runoff.json'

const national = readNationalRace(87524, house)

const runoff = readRace(192000, runoffRace, '22', atlasCountyNames)

const runoffs = new Map([['la-05', runoff]])

/** The seats of each party of a national race, by the name of the party. */
function readSeats({ parties }: NationalRace) {
	return Object.fromEntries(parties.map((party) => [party.party, party.seats]))
}

/** The Louisiana 5th District of a national race. */
function findDistrict({ regions }: NationalRace) {
	return regions.find((region) => region.key === 'la-05')
}

/** The runoff with other values on each candidate. */
function makeRunoff(change: { winner?: boolean; party?: string }) {
	return new Map([
		[
			'la-05',
			{
				...runoff,
				candidates: runoff.candidates.map((candidate) => ({
					...candidate,
					...change,
					winner: candidate.winner && change.winner !== false,
				})),
			},
		],
	])
}

describe('applyRunoffs', () => {
	it('takes the result of a region from its runoff, and leaves each other region', () => {
		const result = applyRunoffs(national, runoffs)

		expect(findDistrict(result)).toEqual({
			key: 'la-05',
			name: "Louisiana's 5th Congressional District",
			raceId: 192000,
			reporting: runoff.reporting,
			candidates: runoff.candidates,
			firstRound: {
				day: { at: '2026-11-03T05:00:00.000Z', locale: 'en', text: 'November 3' },
				candidates: findDistrict(national)?.candidates,
			},
		})

		const others = (race: NationalRace) => race.regions.filter((region) => region.key !== 'la-05')

		expect(others(result)).toEqual(others(national))
	})

	it('gives a first round with no day when civicAPI gives none', () => {
		const undated = readNationalRace(87524, { ...house, election_date: null })

		expect(findDistrict(applyRunoffs(undated, runoffs))?.firstRound?.day).toBeNull()
	})

	it('gives the seat to the party of the winner of the runoff', () => {
		expect(readSeats(national)).toEqual({ Democratic: 252, Republican: 161 })

		expect(readSeats(applyRunoffs(national, runoffs))).toEqual({
			Democratic: 252,
			Republican: 162,
		})
	})

	it('adds no seat while the runoff has no winner', () => {
		const result = applyRunoffs(national, makeRunoff({ winner: false }))

		expect(readSeats(result)).toEqual(readSeats(national))
	})

	it('adds no seat for a region that the national race called', () => {
		const called: NationalRace = {
			...national,
			regions: national.regions.map((region) =>
				region.key === 'la-05' ? { ...region, candidates: runoff.candidates } : region,
			),
		}

		expect(readSeats(applyRunoffs(called, runoffs))).toEqual(readSeats(national))
	})

	it('lists a party that wins its first seat in a runoff', () => {
		const result = applyRunoffs(national, makeRunoff({ party: 'Independent' }))

		expect(readSeats(result)).toEqual({ Democratic: 252, Republican: 161, Independent: 1 })
	})

	it('keeps the parties most seats first when a seat changes the order', () => {
		const tied: NationalRace = {
			...national,
			parties: national.parties.map((party) => ({ ...party, seats: 200 })),
		}

		expect(tied.parties.map((party) => party.party)).toEqual(['Democratic', 'Republican'])

		expect(applyRunoffs(tied, runoffs).parties.map((party) => party.party)).toEqual([
			'Republican',
			'Democratic',
		])
	})

	it('takes the newest update of the national race and its runoffs', () => {
		expect(applyRunoffs({ ...national, updated: '2026-12-04T00:00:00Z' }, runoffs).updated).toBe(
			runoff.updated,
		)

		expect(applyRunoffs({ ...national, updated: '2027-01-01T00:00:00Z' }, runoffs).updated).toBe(
			'2027-01-01T00:00:00Z',
		)
	})

	it('throws for a runoff of a region that the national race does not hold', () => {
		expect(() => applyRunoffs(national, new Map([['la-99', runoff]]))).toThrow(
			'The race 87524 has no region la-99 for the runoff 192000.',
		)
	})
})
