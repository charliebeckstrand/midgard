import { describe, expect, it } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { subregionNames } from '../server/subregion-names'
import { packRace, unpackRace, unpackSeed } from '../utilities/race-pack'
import gaSenate from './fixtures/ga-senate.json'

const georgia = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

/** The size of a value as JSON. */
const size = (value: unknown) => JSON.stringify(value).length

describe('packRace', () => {
	it('gives the same race back', () => {
		expect(unpackRace(packRace(georgia))).toEqual(georgia)
	})

	it('sends the counties in less than half of their size', () => {
		expect(size(packRace(georgia).subregions)).toBeLessThan(size(georgia.subregions) / 2)
	})

	it('keeps a county candidate that differs from the race, and one that the race does not hold', () => {
		const [subregion] = georgia.subregions

		const [first] = subregion?.candidates ?? []

		if (subregion === undefined || first === undefined)
			throw new Error('The fixture has no county.')

		const race = {
			...georgia,
			subregions: [
				{
					...subregion,
					candidates: [
						{ ...first, winner: !first.winner },
						{ ...first, party: 'Other' },
						{ ...first, name: 'Nobody' },
					],
				},
			],
		}

		expect(unpackRace(packRace(race))).toEqual(race)
	})
})

describe('unpackRace', () => {
	it('skips an unknown index and keeps the other candidates in order', () => {
		const race = packRace(georgia)

		const [county] = race.subregions
		const [first] = race.candidates

		if (county === undefined || first === undefined) throw new Error('The fixture has no race.')

		const other = { ...first, name: 'Other' }

		county.candidates = [other, [race.candidates.length, 1, 1, false], [0, 20, 80, true]]

		expect(unpackRace(race).subregions[0]?.candidates).toEqual([
			other,
			{ ...first, votes: 20, percent: 80, winner: true },
		])
	})
})

describe('unpackSeed', () => {
	it('gives one seed for one packed seed, so a return to the page finds the last data', () => {
		const packed = { data: packRace(georgia), readAt: 1 }

		const seed = unpackSeed(packed)

		expect(seed).toEqual({ data: georgia, readAt: 1 })

		expect(unpackSeed(packed)).toBe(seed)
	})
})
