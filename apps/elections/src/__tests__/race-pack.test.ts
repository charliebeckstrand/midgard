import { describe, expect, it } from 'vitest'
import { readRace } from '../server/civic-race'
import { atlasCountyNames } from '../server/county-names'
import { packRace, unpackRace } from '../utilities/race-pack'
import gaSenate from './fixtures/ga-senate.json'

const georgia = readRace(87087, gaSenate, '13', atlasCountyNames)

/** The size of a value as JSON. */
const size = (value: unknown) => JSON.stringify(value).length

describe('packRace', () => {
	it('gives the same race back', () => {
		expect(unpackRace(packRace(georgia))).toEqual(georgia)
	})

	it('sends the counties in less than half of their size', () => {
		expect(size(packRace(georgia).counties)).toBeLessThan(size(georgia.counties) / 2)
	})

	it('keeps a county candidate that differs from the race, and one that the race does not hold', () => {
		const [county] = georgia.counties

		const [first] = county?.candidates ?? []

		if (county === undefined || first === undefined) throw new Error('The fixture has no county.')

		const race = {
			...georgia,
			counties: [
				{
					...county,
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
