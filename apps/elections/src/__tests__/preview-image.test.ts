import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import type { Region } from '../elections/regions'
import { findRegion } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { electionImage, officeImage, regionImage, regionOfficeImage } from '../server/preview-image'
import { nationalRace, race } from '../server/races'
import { subregionNames } from '../server/subregion-names'
import type { NationalRace, RegionRace } from '../types'
import gaSenate from './fixtures/ga-senate.json'
import governors from './fixtures/governors.json'
import house from './fixtures/house.json'
import senate from './fixtures/senate.json'

vi.mock('../server/races', () => ({
	race: vi.fn(),
	nationalRace: vi.fn(),
	specialElectionIds: async () => new Set(),
}))

// The markup stands in for the PNG, so a case reads what the picture draws.
vi.mock('next/og', () => ({
	ImageResponse: class extends Response {
		constructor(picture: ReactElement, { headers }: { headers: HeadersInit }) {
			super(renderToStaticMarkup(picture), { headers })
		}
	},
}))

const RACES: Record<number, NationalRace> = {
	87528: US_READER.readNationalRace(87528, senate, []),
	87524: US_READER.readNationalRace(87524, house, []),
	87535: US_READER.readNationalRace(87535, governors, []),
}

const georgia = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

// The fixture is from a count that goes on, so end the count of each county.
const subregions = georgia.subregions.map((subregion) => ({ ...subregion, counted: true }))

/** Gives the races to the reads of a picture, each region through its change. */
function stubRaces({
	region = (value) => value,
}: {
	region?: (value: RegionRace) => RegionRace
} = {}) {
	vi.mocked(nationalRace).mockImplementation(async (id) => {
		const national = RACES[id]

		if (national === undefined) throw new Error(`The test has no race ${id}.`)

		return { ...national, regions: national.regions.map(region) }
	})

	vi.mocked(race).mockImplementation(async ({ raceId: id }) => ({ ...georgia, id, subregions }))
}

/** The same region with no winner. */
function uncall(value: RegionRace): RegionRace {
	return {
		...value,
		candidates: value.candidates.map((candidate) => ({ ...candidate, winner: false })),
	}
}

/** The election, the office, and the state that the cases name. */
function named(office: string, key: string): [Election, Contest, Region] {
	const election = findElection('2026', 'us', 'midterms')

	const contest = election && findContest(election, office)

	const region = findRegion('us', key)

	if (election === undefined || contest === undefined || region === undefined) {
		throw new Error(`The midterms have no ${office} or no ${key}.`)
	}

	return [election, contest, region]
}

const [midterms, senateContest, ga] = named('senate', 'ga')

const [, houseContest, dc] = named('house', 'dc')

const [, , ca] = named('senate', 'ca')

/** The markup of a picture. */
async function markupText(picture: Promise<Response>): Promise<string> {
	return (await picture).text()
}

describe('the picture of a preview', () => {
	it('draws the map of the House for an election, and a cache keeps the picture for minutes', async () => {
		stubRaces()

		const response = await electionImage(midterms)

		expect(response.headers.get('Cache-Control')).toBe('public, max-age=300')

		expect(await response.text()).toBe(await markupText(officeImage(midterms, houseContest)))
	})

	it('draws the map of the first office for an election with no districts', async () => {
		stubRaces()

		expect(await markupText(electionImage({ ...midterms, contests: [senateContest] }))).toBe(
			await markupText(officeImage(midterms, senateContest)),
		)
	})

	it('draws a map with no words', async () => {
		stubRaces()

		const pictures = [
			electionImage(midterms),
			officeImage(midterms, senateContest),
			regionImage(midterms, ga),
			regionOfficeImage(midterms, senateContest, ga),
			regionOfficeImage(midterms, houseContest, ga),
		]

		for (const picture of pictures) {
			const markup = await markupText(picture)

			expect(markup).toContain('<path')

			expect(markup).not.toMatch(/>[^<]+</)
		}
	})

	it('draws the stripes of a split state only once each of its seats is called', async () => {
		stubRaces()

		expect(await markupText(officeImage(midterms, houseContest))).toContain('url(#stripes)')

		// Wisconsin has a tie of its called seats in the fixture. A tie of fewer seats can still break.
		const [first, second] = ['Democratic', 'Republican'].map(
			(party) =>
				RACES[87524]?.regions.find(
					({ key, candidates }) =>
						key.startsWith('wi-') && candidates.some((held) => held.winner && held.party === party),
				)?.key,
		)

		stubRaces({
			region: (value) => (value.key === first || value.key === second ? value : uncall(value)),
		})

		const open = await markupText(officeImage(midterms, houseContest))

		expect(open).not.toContain('url(#stripes)')

		expect(open).not.toMatch(/absolute text-(blue|red)-600/)
	})

	it('draws a state in one gray', async () => {
		stubRaces()

		expect(await markupText(regionImage(midterms, ga))).not.toMatch(/absolute text-(blue|red)-600/)
	})

	it('colors the counties of a race only once the race is called', async () => {
		stubRaces()

		expect(await markupText(regionOfficeImage(midterms, senateContest, ga))).toContain(
			'absolute text-blue-600',
		)

		stubRaces({ region: uncall })

		vi.mocked(race).mockClear()

		expect(await markupText(regionOfficeImage(midterms, senateContest, ga))).not.toMatch(
			/absolute text-(blue|red)-600/,
		)

		expect(race).not.toHaveBeenCalled()
	})

	it('gives a 404 for a state or an office with no race', async () => {
		stubRaces()

		await expect(regionImage(midterms, dc)).rejects.toThrow(/404/)

		await expect(regionOfficeImage(midterms, senateContest, ca)).rejects.toThrow(/404/)
	})
})
