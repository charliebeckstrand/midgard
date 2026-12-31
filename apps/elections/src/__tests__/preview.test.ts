import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import type { Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { listPreview, readPreview } from '../server/preview'
import { nationalRace } from '../server/races'
import { applyRunoffs } from '../server/runoffs'
import { subregionNames } from '../server/subregion-names'
import type { Candidate, NationalRace } from '../types'
import type { PreviewScope } from '../utilities/preview'
import { APP_DESCRIPTION } from '../utilities/trail'
import governors from './fixtures/governors.json'
import house from './fixtures/house.json'
import la5 from './fixtures/la-05-runoff.json'
import la6 from './fixtures/la-06-runoff.json'
import senate from './fixtures/senate.json'

vi.mock('../server/races', () => ({
	race: vi.fn(),
	nationalRace: vi.fn(),
	specialElectionIds: async () => new Set(),
}))

const midterms = findElection('2026', 'us', 'midterms')

if (midterms === undefined) throw new Error('The registry has no 2026 midterms.')

const election: Election = midterms

const runoffs = new Map([
	['la-05', US_READER.readRace(192000, la5, '22', subregionNames('us'))],
	['la-06', US_READER.readRace(192001, la6, '22', subregionNames('us'))],
])

const RACES: Record<number, NationalRace> = {
	87528: US_READER.readNationalRace(87528, senate, []),
	87524: applyRunoffs(US_READER.readNationalRace(87524, house, []), runoffs),
	87535: US_READER.readNationalRace(87535, governors, []),
}

/** Gives the national races to the reads of the preview, each one through `change`. */
function stubRaces(change: (race: NationalRace) => NationalRace = (race) => race) {
	vi.mocked(nationalRace).mockImplementation(async (id) => {
		const race = RACES[id]

		if (race === undefined) throw new Error(`The test has no race ${id}.`)

		return change(race)
	})
}

/** The same race with no call: no candidate won, and no party holds a seat. */
function uncall(race: NationalRace): NationalRace {
	return {
		...race,
		parties: [],
		whole: null,
		regions: race.regions.map((region) => ({
			...region,
			candidates: region.candidates.map((candidate) => ({ ...candidate, winner: false })),
		})),
	}
}

/** A candidate that won with no counted votes, with the fields of a case. */
function makeCandidate(fields: Partial<Candidate>): Candidate {
	return {
		name: 'Ann Lee Jr.',
		party: 'Republican',
		slot: 'red',
		votes: 0,
		percent: 0,
		winner: true,
		incumbent: false,
		...fields,
	}
}

/** The preview of a page of the midterms with a query string. */
async function preview(query = '', page: Partial<PreviewScope> = {}) {
	const params = Object.fromEntries(new URLSearchParams(query))

	const { title, description, images } = await readPreview(
		election,
		{ region: null, contest: null, district: null, ...page },
		Promise.resolve(params),
	)

	const { url, alt } = images as { url: string; alt: string }

	return { title, description, url, alt }
}

const BASE = '/2026/us/midterms'

describe('readPreview', () => {
	it('gives the election the seats of its chambers, and leaves out the governors', async () => {
		stubRaces()

		const { title, description, url } = await preview()

		expect(title).toBe('2026 Midterms, United States')

		expect(description).toMatch(/^Senate: \d+ \w+, \d+ \w+.*\. House: \d+ \w+, \d+ \w+.*\.$/)

		expect(description).not.toContain('Governor')

		expect(url).toBe(`${BASE}/preview-image`)
	})

	it('gives an office and a state their own text and picture', async () => {
		stubRaces()

		const office = await preview('', { contest: findContest(election, 'senate') })

		expect(office).toMatchObject({
			title: 'Senate, 2026 Midterms, United States',
			url: `${BASE}/senate/preview-image`,
		})

		expect(office.description).toMatch(/^\d+ \w+, \d+ \w+/)

		const region = await preview('', { region: findRegion('us', 'ga') })

		expect(region).toMatchObject({
			title: 'Georgia, 2026 Midterms, United States',
			url: `${BASE}/georgia/preview-image`,
		})

		expect(region.description).toMatch(/House: \d+ Republicans, \d+ Democrats\./)
	})

	it('previews the race of an open Drawer, not the page under it', async () => {
		stubRaces()

		const race = await preview('region=de&office=senate', {
			contest: findContest(election, 'house'),
		})

		expect(race).toMatchObject({
			title: 'Delaware Senate, 2026 Midterms, United States',
			url: `${BASE}/delaware/senate/preview-image`,
		})

		expect(race.description).toMatch(/^Chris Coons won with \d+\.\d\d%\.$/)
	})

	it('names the district of a district race, with the picture of the House of its state', async () => {
		stubRaces()

		expect(await preview('region=la&office=house&district=05')).toEqual({
			title: 'Louisiana 5th District, 2026 Midterms, United States',
			description: expect.stringMatching(/won with \d+\.\d\d%\.$/),
			url: `${BASE}/louisiana/house/preview-image`,
			alt: 'Map of Louisiana House, 2026 Midterms, United States',
		})
	})

	it('writes one seat of a party in the singular', async () => {
		stubRaces()

		expect((await preview('region=mt&office=house')).description).toBe('1 Democrat, 1 Republican.')
	})

	it('names the winner of the one House race of a state', async () => {
		stubRaces((race) => ({
			...race,
			regions: race.regions.map((region) =>
				region.key === 'ak-al'
					? { ...region, candidates: [makeCandidate({ votes: 9, percent: 60 })] }
					: region,
			),
		}))

		expect((await preview('region=ak&office=house')).description).toBe(
			'Ann Lee Jr. won with 60.00%.',
		)

		expect((await preview('region=ak')).description).toBe('House: Ann Lee Jr.')
	})

	it('gives no share for a winner with no counted votes', async () => {
		stubRaces((race) => ({
			...race,
			regions: race.regions.map((region) => ({ ...region, candidates: [makeCandidate({})] })),
		}))

		expect((await preview('region=ga&office=senate')).description).toBe('Ann Lee Jr. won.')
	})

	it('falls back to the state, then to the page, for a step with no race', async () => {
		stubRaces()

		// No Senate race in California in 2026, and no race at all in the District of Columbia.
		expect((await preview('region=ca&office=senate')).url).toBe(`${BASE}/california/preview-image`)

		expect((await preview('region=dc')).url).toBe(`${BASE}/preview-image`)
	})

	it('names the map of the picture', async () => {
		stubRaces()

		expect((await preview()).alt).toBe('Map of 2026 Midterms, United States')
	})

	it('tells no count of a race that is not called', async () => {
		stubRaces(uncall)

		for (const query of ['', 'region=ga', 'region=ga&office=senate', 'region=ga&office=house']) {
			expect((await preview(query)).description).toBe(APP_DESCRIPTION)
		}
	})
})

describe('listPreview', () => {
	it('takes the picture of the newest election', () => {
		expect(listPreview('2026 elections', [election])).toMatchObject({
			title: '2026 elections',
			images: { url: `${BASE}/preview-image`, alt: 'Map of 2026 Midterms, United States' },
		})
	})
})
