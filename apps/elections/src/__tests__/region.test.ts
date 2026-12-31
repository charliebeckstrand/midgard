import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { race } from '../server/races'
import { officeMapSeed, regionOffices } from '../server/region'
import { readEntries } from '../utilities/results'
import house from './fixtures/house.json'

vi.mock('../server/races', () => ({ race: vi.fn(async () => ({ subregions: [], updated: null })) }))

const election = findElection('2026', 'us', 'midterms')
const contest = election && findContest(election, 'house')
const georgia = findRegion('us', 'ga')

if (contest === undefined || georgia === undefined)
	throw new Error('The registry has no Georgia House.')

const national = US_READER.readNationalRace(87524, house, [])

const result = { contest, national, entries: readEntries('us', contest, national) }

describe('regionOffices', () => {
	it('builds all Georgia House cards from the national result without a district read', () => {
		const [office] = regionOffices([result], georgia)

		expect(office?.entries).toHaveLength(14)

		expect(race).not.toHaveBeenCalled()

		expect(office?.updated).toBe(national.updated)
	})
})

it('leaves a map of 853 municipalities to the browser without a detail read', async () => {
	const region = findRegion('br', 'mg')
	const [office] = regionOffices([result], georgia)

	if (!region || !office) throw new Error('Missing map fixture.')

	expect(await officeMapSeed(region, office)).toBeNull()

	expect(race).not.toHaveBeenCalled()
})
