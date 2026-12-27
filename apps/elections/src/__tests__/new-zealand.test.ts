// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { NationalMap, regionRows } from '../components/national-map'
import { PartyVoteTable } from '../components/party-vote-table'
import { COUNTRIES } from '../countries'
import { COUNTRY_ATLASES } from '../countries/atlases'
import { NZ_HOUSE_2026 } from '../countries/nz/house-2026'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { listedElections } from '../server/results'
import { subregionFeatures } from '../server/subregion-features'
import { subregions } from '../server/subregions'
import { atlasIds } from '../utilities/atlas-shapes'
import { drawerHref, drawerStep, readDrawerStep } from '../utilities/elections-url'
import { previewScope, scopePath } from '../utilities/preview'
import { searchGroups } from '../utilities/race-search'
import { civicRaceId, partyVoteRows, raceWinner, readEntries } from '../utilities/results'
import { stubBox } from './fixtures/measured-box'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../server/races', () => ({
	nationalRace: vi.fn(() => new Promise(() => {})),
	race: vi.fn(),
}))

const election = findElection('2026', 'nz', 'general')

const contest = election && findContest(election, 'house')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 House of New Zealand.')
}

const { parties, partyVote = [], regions } = NZ_HOUSE_2026

const entries = readEntries('nz', contest, NZ_HOUSE_2026)

const races = [{ contest, entries }]

/** The race of an electorate, by its key. */
function electorate(key: string) {
	const entry = entries.find(({ region }) => region.key === key)

	if (entry === undefined) throw new Error(`The House has no electorate ${key}.`)

	return entry
}

describe('the electorates of New Zealand', () => {
	it('has one shape and one race for each electorate', () => {
		const ids = COUNTRIES.nz.regions.map((region) => region.id).toSorted()

		const shapes = COUNTRY_ATLASES.nz.flatMap((atlas) => [...atlasIds(atlas)])

		expect(shapes.toSorted()).toEqual(ids)

		expect(regions.map(({ key }) => key).toSorted()).toEqual(ids)
	})

	it('has no subregions', () => {
		expect(subregions('nz')).toEqual([])

		expect(subregionFeatures('nz', 'epsom')).toEqual([])
	})
})

describe('the declared result of the House', () => {
	it('fills each seat of the House, from the electorates and the lists', () => {
		expect(parties.map(({ party, seats }) => [party, seats])).toEqual([
			['National', 40],
			['Labour', 36],
			['Green', 17],
			['ACT', 13],
			['NZ First', 12],
			['Opportunity', 7],
			['Te Pāti Māori', 5],
		])

		expect(parties.reduce((sum, { seats }) => sum + seats, 0)).toBe(contest.seats)

		expect(partyVote.reduce((sum, { regionSeats }) => sum + regionSeats, 0)).toBe(regions.length)
	})

	it('has one winner in each electorate, and no race of civicAPI to read', () => {
		expect(entries.every((entry) => raceWinner(entry) !== undefined)).toBe(true)

		expect(civicRaceId(electorate('epsom'))).toBeNull()
	})

	it('lists the election as past with no read of civicAPI', async () => {
		vi.mocked((await import('../server/races')).nationalRace).mockResolvedValue({
			...NZ_HOUSE_2026,
			regions: [],
		})

		const listed = await listedElections()

		expect(listed.find(({ country }) => country === 'nz')?.status).toBe('past')
	})
})

describe('an electorate, which is its own race', () => {
	const region = findRegion('nz', 'auckland-central')

	if (region === undefined) throw new Error('New Zealand has no Auckland Central.')

	it('opens the race from an address with no office', () => {
		const step = readDrawerStep(election, new URLSearchParams('region=auckland-central'))

		expect(step).toEqual(drawerStep(region, { office: 'house' }))

		const href = drawerHref('/2026/nz/general', drawerStep(region, { office: 'house' }))

		expect(readDrawerStep(election, new URLSearchParams(href.split('?')[1]))).toEqual(step)
	})

	it('has one row in the search, with or without the macrons of its name', () => {
		const find = (query: string) =>
			searchGroups({ election, races, subregions: [] }, query).map(({ heading, rows }) => [
				heading,
				rows.map(({ label }) => label),
			])

		expect(find('kaikoura')).toEqual([['House', ['Kaikōura']]])

		expect(find('Kaikōura')).toEqual(find('kaikoura'))
	})

	it('previews with the page of the House, because it has no page', () => {
		const page = { region: null, contest: null, district: null }

		const results = [{ contest, national: NZ_HOUSE_2026, entries }]

		const step = drawerStep(region, { office: 'house' })

		const scope = previewScope(election, results, page, step)

		expect(scope.region).toBe(region)

		expect(scopePath(election, scope)).toBe('/2026/nz/general/house')
	})
})

describe('PartyVoteTable', () => {
	it('gives the seats of each party, and merges the parties with no seat', () => {
		render(h(PartyVoteTable, { country: 'nz', parties: partyVote }))

		const cells = (party: string) =>
			within(screen.getByRole('row', { name: new RegExp(`^${party}`) }))
				.getAllByRole('cell')
				.map((cell) => cell.textContent)
				.slice(1)

		expect(cells('Labour')).toEqual(['22', '14', '36'])

		expect(cells('Te Pāti Māori')).toEqual(['5', '0', '5'])

		expect(cells('Other')).toEqual(['0', '0', '0'])
	})

	it('keeps the whole vote in its rows', () => {
		const total = (rows: readonly { votes: number }[]) =>
			rows.reduce((sum, { votes }) => sum + votes, 0)

		expect(total(partyVoteRows(partyVote))).toBe(total(partyVote))

		const seated = partyVote.filter(({ listSeats }) => listSeats > 0)

		expect(partyVoteRows(seated)).toEqual(seated)
	})
})

describe('the two maps', () => {
	it('shows the electorates of one map at a time', async () => {
		stubBox(1000, 625)

		render(
			h(NationalMap, {
				election,
				contest,
				rows: regionRows(entries, null),
				closest: [],
			}),
		)

		const row = (name: string) => screen.queryByRole('rowheader', { name })

		expect(row('Epsom')).not.toBeNull()

		expect(row('Waiariki')).toBeNull()

		fireEvent.click(screen.getByRole('radio', { name: 'Māori' }))

		expect(await screen.findByRole('rowheader', { name: 'Waiariki' })).toBeDefined()

		expect(row('Epsom')).toBeNull()
	})
})
