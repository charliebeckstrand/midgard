import { describe, expect, it } from 'vitest'
import { regionRows } from '../components/national-map/region-rows'
import { US_READER } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { delegation } from '../utilities/race-math'
import type { RaceEntry } from '../utilities/results'
import {
	closestRaces,
	delegationWinner,
	delegations,
	entryKey,
	entryName,
	entryStep,
	matchesSearch,
	partySubregions,
	raceDetail,
	raceKind,
	raceWinner,
	readEntries,
	regionOverline,
	regionRaces,
	seatGroups,
	stepEntry,
	subregionRows,
	subregionWinner,
} from '../utilities/results'
import { contestItems, electionCrumbs, officeItems } from '../utilities/trail'
import house from './fixtures/house.json'
import senate from './fixtures/senate.json'
import { SENATE_SPECIALS } from './fixtures/specials'

const midterms = findElection('2026', 'us', 'midterms')

const senateContest = midterms && findContest(midterms, 'senate')

const houseContest = midterms && findContest(midterms, 'house')

if (midterms === undefined || senateContest === undefined || houseContest === undefined) {
	throw new Error('The registry has no 2026 midterms.')
}

const senateEntries = readEntries(
	'us',
	senateContest,
	US_READER.readNationalRace(87528, senate, []),
	SENATE_SPECIALS,
)

const houseEntries = readEntries('us', houseContest, US_READER.readNationalRace(87524, house, []))

describe('the races of a contest', () => {
	it('keeps the election type with its race on a mixed map', () => {
		const florida = senateEntries.find((entry) => entry.region.key === 'fl')
		if (florida === undefined) throw new Error('The fixture has no Florida race.')

		expect(regionOverline(senateEntries)).toBeNull()

		expect(
			regionRows(senateEntries, null).find((row) => row.id === florida.region.id)?.detail[0],
		).toEqual({ value: 'Special election' })

		expect(raceKind({ ...florida, firstRound: { day: null, candidates: [] } })).toBe(
			'Special election runoff',
		)
	})

	it('reads each region into its state and district', () => {
		const ga06 = houseEntries.find((entry) => entry.region.key === 'ga' && entry.district === '06')

		expect(ga06 && entryName(ga06)).toBe('Georgia 6th District')

		expect(senateEntries.every((entry) => entry.district === null)).toBe(true)
	})

	it('rejects a House result with a suffix after the district', () => {
		const national = US_READER.readNationalRace(
			87524,
			{
				...house,
				region_results: { 'ga-06-extra': house.region_results['ga-06'] },
			},
			[],
		)

		expect(() => readEntries('us', houseContest, national)).toThrow(
			'The race of ga-06-extra names no district.',
		)
	})

	it('finds a race by its district or a candidate, with each word of the query', () => {
		const ga06 = houseEntries.find((entry) => entry.region.key === 'ga' && entry.district === '06')

		if (ga06 === undefined) throw new Error('The fixture has no Georgia 6th District.')

		const [first] = ga06.candidates

		if (first === undefined) throw new Error('The Georgia 6th District has no candidate.')

		const race = { ...ga06, candidates: [{ ...first, name: 'Vicente González' }] }

		expect(matchesSearch(race, '')).toBe(true)

		expect(matchesSearch(race, '  6th  ')).toBe(true)

		expect(matchesSearch(race, 'GONZALEZ')).toBe(true)

		expect(matchesSearch(race, 'vicente 6th')).toBe(true)

		expect(matchesSearch(race, 'vicente 7th')).toBe(false)
	})

	it('finds a race by its postal code and by the code of its district', () => {
		const keys = (entries: typeof houseEntries, query: string) =>
			entries.filter((entry) => matchesSearch(entry, query)).map((entry) => entryKey(entry))

		expect(keys(senateEntries, 'TX')).toEqual(['senate:tx'])

		expect(keys(houseEntries, 'LA-05')).toEqual(['house:la-05'])

		expect(keys(houseEntries, 'la-5')).toEqual(['house:la-05'])

		expect(keys(houseEntries, 'AK-AL')).toEqual(['house:ak-al'])
	})

	it('finds a race by a candidate of only its first round', () => {
		const [race] = houseEntries

		const [first] = race?.candidates ?? []

		if (race === undefined || first === undefined) throw new Error('The fixture has no candidate.')

		const runoff = {
			...race,
			firstRound: { day: null, candidates: [{ ...first, name: 'Misti Cordell' }] },
		}

		expect(matchesSearch(race, 'cordell')).toBe(false)

		expect(matchesSearch(runoff, 'cordell')).toBe(true)
	})

	it('finds an at-large seat by the word district', () => {
		const [entry] = senateEntries

		if (entry === undefined) throw new Error('The fixture has no race.')

		expect(
			matchesSearch({ ...entry, district: 'al' }, `${entry.region.name} at-large district`),
		).toBe(true)
	})

	it('gives the closest races first, and never an unopposed race', () => {
		const closest = closestRaces(senateEntries, 3)

		expect(closest).toHaveLength(3)

		expect(closest.map((entry) => entry.lead)).toEqual(
			[...closest.map((entry) => entry.lead)].sort((a, b) => (a ?? 0) - (b ?? 0)),
		)
	})
})

describe('a race with no votes', () => {
	const [race] = senateEntries

	if (race === undefined) throw new Error('The fixture has no race.')

	const candidates = race.candidates.map((candidate) => ({
		...candidate,
		votes: 0,
		percent: 0,
		winner: false,
	}))

	it('is never a closest race', () => {
		const national = US_READER.readNationalRace(87528, senate, [])

		const [region] = national.regions

		if (region === undefined) throw new Error('The fixture has no region.')

		const [entry] = readEntries('us', senateContest, {
			...national,
			regions: [{ ...region, candidates }],
		})

		if (entry === undefined) throw new Error('The region gives no race.')

		expect(entry.lead).toBeNull()

		expect(closestRaces([entry], 6)).toEqual([])
	})

	it('takes no category on the Winner map until it is called', () => {
		expect(raceWinner({ ...race, candidates, called: false })).toBeNull()

		const [first, ...others] = candidates

		if (first === undefined) throw new Error('The race has no candidate.')

		const called = [{ ...first, slot: 'red' as const, winner: true }, ...others]

		expect(raceWinner({ ...race, candidates: called, called: true })).toBe('Republican')
	})
})

describe('the race of a step of the Drawer', () => {
	const results = [
		{ contest: senateContest, entries: senateEntries },
		{ contest: houseContest, entries: houseEntries },
	]

	const georgia = findRegion('us', 'ga')

	if (georgia === undefined) throw new Error('The states have no Georgia.')

	it('gives the race of a statewide office, or of a district', () => {
		const ga06 = houseEntries.find((entry) => entry.region.key === 'ga' && entry.district === '06')

		if (ga06 === undefined) throw new Error('The House has no Georgia 6th District.')

		expect(stepEntry(results, entryStep(ga06))).toBe(ga06)

		expect(
			stepEntry(results, {
				region: georgia,
				office: 'senate',
				district: null,
				view: 'overview',
				subregion: null,
			})?.region.key,
		).toBe('ga')
	})

	it('gives no race for the overview, or the delegation of a state', () => {
		expect(
			stepEntry(results, {
				region: georgia,
				office: null,
				district: null,
				view: 'overview',
				subregion: null,
			}),
		).toBeUndefined()

		expect(
			stepEntry(results, {
				region: georgia,
				office: 'house',
				district: null,
				view: 'overview',
				subregion: null,
			}),
		).toBeUndefined()
	})

	it('keeps each office in the races of a state, with only the races of the state', () => {
		const races = regionRaces(results, georgia)

		expect(races.map((office) => office.contest.slug)).toEqual(['senate', 'house'])

		expect(races.every((office) => office.entries.every((entry) => entry.region === georgia))).toBe(
			true,
		)
	})
})

describe('the seat chart', () => {
	it('puts the blue side first, the seats not called between, and the red side last', () => {
		const groups = seatGroups('us', houseContest, [
			{ party: 'Republican', name: 'Republicans', slot: 'red', seats: 161 },
			{ party: 'Democratic', name: 'Democrats', slot: 'blue', seats: 252 },
		])

		expect(groups.map((group) => [group.label, group.seats])).toEqual([
			['Democrats', 252],
			['Not called', 22],
			['Republicans', 161],
		])
	})
})

describe('the Winner map', () => {
	it('colors a statewide race by its winner, or by the lead of its leader', () => {
		const ga = senateEntries.find((entry) => entry.region.key === 'ga')

		const ak = senateEntries.find((entry) => entry.region.key === 'ak')

		expect(ga && raceWinner(ga)).toBe('Democratic')

		expect(ak && raceWinner(ak)).toBe('Democratic lead')
	})

	it('colors a county by the side of its leader, soft while it counts', () => {
		const candidate = (slot: 'blue' | 'red', votes: number) => ({
			name: slot,
			party: slot,
			slot,
			votes,
			percent: 0,
			winner: false,
			incumbent: false,
		})

		const leads = [candidate('red', 900), candidate('blue', 600)]

		expect(subregionWinner('us', { candidates: leads, counted: true })).toBe('Republican')

		expect(subregionWinner('us', { candidates: leads, counted: false })).toBe('Republican lead')

		expect(subregionWinner('us', { candidates: [candidate('blue', 0)], counted: true })).toBeNull()
	})

	it('gives a map row of a county its category and its detail, and not its candidates', () => {
		const [entry] = readEntries('us', senateContest, US_READER.readNationalRace(87528, senate, []))

		if (entry === undefined) throw new Error('The fixture has no race.')

		const subregion = { reporting: 100, counted: true, candidates: entry.candidates }

		expect(subregionRows('us', [{ ...subregion, id: '13121', name: 'Fulton' }])).toEqual([
			{ id: '13121', winner: subregionWinner('us', subregion), detail: raceDetail(subregion) },
		])
	})

	it('marks a tie of the called seats of a state as Split', () => {
		const byRegion = delegations(houseEntries)

		const montana = byRegion.get('mt')

		expect(montana && delegationWinner('us', montana)).toBe('Split')

		expect(delegationWinner('us', delegation([]))).toBeNull()
	})

	it('gives a delegation to a side with most of its seats, and a lead short of that', () => {
		const seat = (party: string, slot: 'blue' | 'red', winner: boolean) => [
			{ name: party, party, slot, votes: 1, percent: 50, winner, incumbent: false },
		]

		const won = delegation([
			seat('D', 'blue', true),
			seat('D', 'blue', true),
			seat('R', 'red', false),
		])

		expect(delegationWinner('us', won)).toBe('Democratic')

		const open = delegation([
			seat('D', 'blue', true),
			seat('R', 'red', true),
			seat('R', 'red', false),
		])

		expect(delegationWinner('us', open)).toBe('Split')

		const lead = delegation([
			seat('R', 'red', true),
			seat('D', 'blue', false),
			seat('D', 'blue', false),
		])

		expect(delegationWinner('us', lead)).toBe('Republican lead')
	})

	it('gives a delegation with no called seat the lead of the side that leads most of its seats', () => {
		const seat = (party: string, slot: 'blue' | 'red') => [
			{ name: party, party, slot, votes: 1, percent: 50, winner: false, incumbent: false },
		]

		// An at-large seat that is not called, such as Alaska.
		expect(delegationWinner('us', delegation([seat('R', 'red')]))).toBe('Republican lead')

		expect(
			delegationWinner('us', delegation([seat('D', 'blue'), seat('D', 'blue'), seat('R', 'red')])),
		).toBe('Democratic lead')

		// A tie of the leads has no category.
		expect(delegationWinner('us', delegation([seat('D', 'blue'), seat('R', 'red')]))).toBeNull()
	})

	it('keeps a row for a state with a race and no category, so the map opens it', () => {
		const leader = (party: string, slot: 'blue' | 'red') => [
			{ name: party, party, slot, votes: 1, percent: 100, winner: false, incumbent: false },
		]

		const ak = houseEntries.find((entry) => entry.region.key === 'ak')

		if (ak === undefined) throw new Error('The House fixture has no Alaska race.')

		// Two seats not called, each led by another side: a tie of the leads.
		const tied: RaceEntry[] = [
			{ ...ak, candidates: leader('D', 'blue') },
			{ ...ak, district: '02', candidates: leader('R', 'red') },
		]

		expect(regionRows(tied, delegations(tied))).toMatchObject([{ id: '02', winner: null }])
	})
})

describe('the detail of a region of a map', () => {
	const ga = senateEntries.find((entry) => entry.region.key === 'ga')

	if (ga === undefined) throw new Error('The fixture has no Georgia Senate race.')

	it('gives the two leaders with their shares, then the percent reporting', () => {
		const [first, second] = ga.candidates

		expect(raceDetail({ ...ga, reporting: 99.9 })).toEqual([
			{ value: `${first?.percent.toFixed(2)}%`, label: first?.name, color: first?.slot },
			{ value: `${second?.percent.toFixed(2)}%`, label: second?.name, color: second?.slot },
			{ value: '99.9%', label: 'reporting' },
		])
	})

	it('names no leader of a race with no votes', () => {
		const candidates = ga.candidates.map((candidate) => ({ ...candidate, votes: 0, percent: 0 }))

		expect(raceDetail({ candidates, reporting: 0 })).toEqual([{ value: '0%', label: 'reporting' }])
	})

	it('gives the seats of each party of a House delegation', () => {
		const regions = delegations(houseEntries)

		const row = regionRows(houseEntries, regions).find(({ id }) => id === '13')

		expect(row?.detail).toEqual(
			regions.get('ga')?.parties.map(({ party, seats, slot }) => ({
				value: String(seats),
				label: party,
				color: slot,
			})),
		)

		expect(row?.detail.length).toBeGreaterThan(0)
	})
})

describe('the trail and the office switch', () => {
	it('reads the trail of an election from the list of every election down to the election', () => {
		const crumbs = electionCrumbs(midterms)

		expect(crumbs.map((crumb) => crumb.label)).toEqual([
			'Elections',
			'2026',
			'United States',
			'Midterms',
		])

		expect(crumbs[0]?.href).toBe('/')
	})

	it('ends the trail of a page of a state at the state', () => {
		const georgia = findRegion('us', 'ga')

		const crumbs = electionCrumbs(midterms, georgia)

		expect(crumbs.at(-1)).toEqual({ label: 'Georgia', href: '/2026/us/midterms/georgia' })

		expect(crumbs.at(-2)).toEqual({ label: 'Midterms', href: '/2026/us/midterms' })
	})

	it('leads the switch of a state to the pages of the state, with no pick for an office it has no race of', () => {
		const georgia = findRegion('us', 'ga')

		if (georgia === undefined) throw new Error('The states have no Georgia.')

		const items = officeItems(midterms, { region: georgia, offices: new Set(['house']) })

		expect(items.map((item) => [item.href, item.disabled])).toEqual([
			['/2026/us/midterms/georgia', false],
			['/2026/us/midterms/georgia/senate', true],
			['/2026/us/midterms/georgia/house', false],
			['/2026/us/midterms/georgia/governor', true],
		])
	})

	it('leads the page switch with the overview', () => {
		expect(officeItems(midterms).map((item) => item.value)).toEqual([
			'overview',
			'senate',
			'house',
			'governor',
		])
	})

	it('keeps an office with no race in the state, disabled', () => {
		const items = contestItems(midterms, new Set(['house', 'governor']))

		expect(items.map((item) => [item.value, item.disabled])).toEqual([
			['senate', true],
			['house', false],
			['governor', false],
		])
	})
})

describe('the counties of many races', () => {
	const candidate = (party: string, slot: 'blue' | 'red', votes: number) => ({
		name: `${party} candidate`,
		party,
		slot,
		votes,
		percent: 0,
		winner: false,
		incumbent: false,
	})

	it('adds the votes of each party in a county over the races, and keeps the lowest percent reporting', () => {
		const subregions = partySubregions([
			[
				{
					id: '13121',
					name: 'Fulton',
					reporting: 99.9,
					counted: true,
					candidates: [candidate('Democratic', 'blue', 300), candidate('Republican', 'red', 100)],
				},
			],
			[
				{
					id: '13121',
					name: 'Fulton',
					reporting: 80,
					counted: false,
					candidates: [candidate('Republican', 'red', 250), candidate('Democratic', 'blue', 50)],
				},
				{
					id: '13089',
					name: 'DeKalb',
					reporting: 99.9,
					counted: true,
					candidates: [candidate('Democratic', 'blue', 90), candidate('Republican', 'red', 10)],
				},
			],
		])

		expect(subregions).toHaveLength(2)

		const [fulton, dekalb] = subregions

		expect(fulton?.reporting).toBe(80)

		expect(fulton?.counted).toBe(false)

		expect(fulton?.candidates.map((row) => [row.party, row.votes, row.percent])).toEqual([
			['Democratic', 350, 50],
			['Republican', 350, 50],
		])

		expect(dekalb?.candidates.map((row) => [row.party, row.votes])).toEqual([
			['Democratic', 90],
			['Republican', 10],
		])

		expect(subregionWinner('us', dekalb ?? { candidates: [], counted: false })).toBe('Democratic')
	})
})
