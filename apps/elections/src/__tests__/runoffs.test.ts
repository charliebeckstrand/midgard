import { describe, expect, it } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { applyRunoffs } from '../server/runoffs'
import { subregionNames } from '../server/subregion-names'
import type { NationalRace } from '../types'
import house from './fixtures/house.json'
import runoffRace from './fixtures/la-05-runoff.json'

const national = US_READER.readNationalRace(87524, house, [])

const runoff = US_READER.readRace(192000, runoffRace, '22', subregionNames('us'))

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
	it('rejects a district that occurs twice even without a runoff', () => {
		const district = findDistrict(national)

		if (!district) throw new Error('Missing Louisiana district.')

		const regions = [...national.regions, { ...district, raceId: 999999 }]

		expect(() => applyRunoffs({ ...national, regions }, new Map())).toThrow(/87524.*la-05/)
	})

	it('rejects two districts that have the same race id', () => {
		const district = findDistrict(national)

		if (!district) throw new Error('Missing Louisiana district.')

		const regions = [...national.regions, { ...district, key: 'la-99' }]

		expect(() => applyRunoffs({ ...national, regions }, new Map())).toThrow(
			`race id ${district.raceId}`,
		)
	})

	it('rejects a runoff that has the race id of another district', () => {
		const other = national.regions.find((region) => region.key !== 'la-05')

		if (!other) throw new Error('Missing second district.')

		const repeated = new Map([['la-05', { ...runoff, id: other.raceId }]])

		expect(() => applyRunoffs(national, repeated)).toThrow(`race id ${other.raceId}`)
	})

	it('rejects two districts that share a new runoff race id', () => {
		const repeated = new Map(runoffs)

		repeated.set('la-06', runoff)

		expect(() => applyRunoffs(national, repeated)).toThrow('Race 87524 repeats race id 192000')
	})

	it('takes the result of a region from its runoff, and leaves each other region', () => {
		const result = applyRunoffs(national, runoffs)

		expect(findDistrict(result)).toEqual({
			key: 'la-05',
			raceId: 192000,
			special: false,
			reporting: runoff.reporting,
			candidates: runoff.candidates,
			seats: 1,
			firstRound: {
				raceId: findDistrict(national)?.raceId,
				day: { at: '2026-11-03T05:00:00.000Z', locale: 'en', text: 'November 3' },
				candidates: findDistrict(national)?.candidates,
			},
		})

		const others = (race: NationalRace) => race.regions.filter((region) => region.key !== 'la-05')

		expect(others(result)).toEqual(others(national))
	})

	it('gives a first round with no day when civicAPI gives none', () => {
		const undated = US_READER.readNationalRace(87524, { ...house, election_date: null }, [])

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

	it('moves the seat when a corrected call changes the party', () => {
		const called = applyRunoffs(national, runoffs)

		const corrected = applyRunoffs(called, makeRunoff({ party: 'Democratic' }))

		expect(readSeats(corrected)).toEqual({ Democratic: 253, Republican: 161 })

		expect(readSeats(called)).toEqual({ Democratic: 252, Republican: 162 })

		expect(findDistrict(corrected)?.firstRound).toEqual(findDistrict(called)?.firstRound)

		expect(applyRunoffs(corrected, makeRunoff({ party: 'Democratic' }))).toEqual(corrected)
	})

	it('removes the seat when a call is withdrawn, and counts it once on a new call', () => {
		const called = applyRunoffs(national, runoffs)

		const open = applyRunoffs(called, makeRunoff({ winner: false }))

		expect(open.parties).toEqual(national.parties)

		expect(applyRunoffs(open, runoffs)).toEqual(called)
	})

	it('drops a party that loses its last seat', () => {
		const called = applyRunoffs(national, makeRunoff({ party: 'Independent' }))

		expect(applyRunoffs(called, runoffs).parties).toEqual(applyRunoffs(national, runoffs).parties)
	})

	it('keeps the first round and the party names when the same result comes again', () => {
		const called = applyRunoffs(national, runoffs)

		expect(applyRunoffs(called, runoffs)).toEqual(called)
	})

	it('rejects a call that has no seat in the national total', () => {
		const called = applyRunoffs(national, makeRunoff({ party: 'Independent' }))

		expect(() => applyRunoffs({ ...called, parties: national.parties }, runoffs)).toThrow(
			/Independent/,
		)
	})

	it('cannot use a new seat to cover a missing seat in the previous calls', () => {
		const rounds = new Map([
			['la-05', runoff],
			['la-06', { ...runoff, id: 192001 }],
		])

		const called = applyRunoffs(national, rounds)

		const parties = called.parties.map((party) => ({ ...party, seats: 1 }))

		expect(() => applyRunoffs({ ...called, parties }, rounds)).toThrow(/Republican/)
	})

	it('rejects an addition that would make the seat count unsafe', () => {
		const parties = national.parties.map((party) => ({ ...party, seats: Number.MAX_SAFE_INTEGER }))

		expect(() => applyRunoffs({ ...national, parties }, runoffs)).toThrow(/Republican/)
	})

	it('counts both winners of a race for two seats', () => {
		const first = {
			...national,
			regions: national.regions.map((region) => ({ ...region, seats: 2 })),
		}

		const both = {
			...runoff,
			seats: 2,
			candidates: runoff.candidates.map((candidate) => ({ ...candidate, winner: true })),
		}

		const result = applyRunoffs(first, new Map([['la-05', both]]))

		expect(readSeats(result)).toEqual({ Democratic: 253, Republican: 162 })

		const open = {
			...both,
			candidates: both.candidates.map((candidate) => ({ ...candidate, winner: false })),
		}

		expect(applyRunoffs(result, new Map([['la-05', open]])).parties).toEqual(national.parties)
	})

	it('rejects a change in the number of seats or too many winners', () => {
		const replace = (race: typeof runoff) => applyRunoffs(national, new Map([['la-05', race]]))

		expect(() => replace({ ...runoff, seats: 2 })).toThrow(/la-05/)

		const candidates = runoff.candidates.map((candidate) => ({ ...candidate, winner: true }))

		expect(() => replace({ ...runoff, candidates })).toThrow(/la-05/)

		const regions = national.regions.map((region) =>
			region.key === 'la-05' ? { ...region, candidates } : region,
		)

		expect(() => applyRunoffs({ ...national, regions }, runoffs)).toThrow(/la-05/)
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
