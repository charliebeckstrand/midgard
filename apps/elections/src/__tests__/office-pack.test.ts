import { describe, expect, it } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { packOffices, unpackOffices } from '../utilities/office-pack'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

const midterms = findElection('2026', 'us', 'midterms')
const contest = midterms && findContest(midterms, 'senate')

if (!contest) throw new Error('The registry lacks a fixture contest.')

const entries = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

describe('packOffices', () => {
	it('shares open races with the uncalled table and keeps the order during a count', () => {
		const races = [{ contest, entries }]

		const packed = packOffices(races)

		const index = entries.findIndex((entry) => !entry.called)

		expect(index).toBeGreaterThanOrEqual(0)

		expect(packed[0]?.entries[index]).toBe(entries[index])

		expect(unpackOffices(packed)).toStrictEqual(races)
	})

	it('rejects a region key that the browser cannot resolve', () => {
		const [race] = entries

		if (!race) throw new Error('The fixture lacks a race.')

		const entry = { ...race, called: true, region: { ...race.region, key: 'missing' } }

		const packed = packOffices([{ contest, entries: [entry] }])

		expect(() => unpackOffices(packed)).toThrow('Unknown region missing of us.')
	})

	it('packs a share of a national race even before the call and keeps the first round', () => {
		const [race] = entries

		if (!race) throw new Error('The fixture lacks a race.')

		const entry = {
			...race,
			seats: 0,
			called: false,
			firstRound: { day: null, candidates: race.candidates },
		}

		const races = [{ contest, entries: [entry] }]

		const packed = packOffices(races)

		expect(JSON.stringify(packed).length).toBeLessThan(JSON.stringify(races).length)

		expect(unpackOffices(packed)).toStrictEqual(races)
	})
})
