import { describe, expect, it, vi } from 'vitest'
import { US_READER } from '../countries/us/reader'
import type { Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { applyRunoffs } from '../server/runoffs'
import { subregionNames } from '../server/subregion-names'
import { subregions } from '../server/subregions'
import type { ElectionRaces } from '../utilities/race-search'
import { SEARCH_LIMIT, electionsSearchGroups, searchGroups } from '../utilities/race-search'
import type { OfficeRaces } from '../utilities/results'
import * as results from '../utilities/results'
import { entryKey, matchesSearch, readEntries } from '../utilities/results'
import governors from './fixtures/governors.json'
import house from './fixtures/house.json'
import runoff from './fixtures/la-05-runoff.json'
import senate from './fixtures/senate.json'

const midterms = findElection('2026', 'us', 'midterms')

if (midterms === undefined) throw new Error('The registry has no 2026 midterms.')

const election: Election = midterms

const contest = (slug: string) => {
	const found = findContest(election, slug)

	if (found === undefined) throw new Error(`The 2026 midterms have no ${slug} office.`)

	return found
}

/** The House, with the runoff of the Louisiana 5th District. */
const houseRace = applyRunoffs(
	US_READER.readNationalRace(87524, house, []),
	new Map([['la-05', US_READER.readRace(192000, runoff, '22', subregionNames('us'))]]),
)

const races: OfficeRaces[] = [
	{
		contest: contest('senate'),
		entries: readEntries('us', contest('senate'), US_READER.readNationalRace(87528, senate, [])),
	},
	{
		contest: contest('house'),
		entries: readEntries('us', contest('house'), houseRace),
	},
	{
		contest: contest('governor'),
		entries: readEntries(
			'us',
			contest('governor'),
			US_READER.readNationalRace(87535, governors, []),
		),
	},
]

/** The groups of the election for a query, with no subregions. */
const search = (query: string) => searchGroups({ election, races, subregions: [] }, query)

const headings = (query: string) => search(query).map((group) => group.heading)

describe('the search of an election', () => {
	it('lists nothing for an empty query', () => {
		expect(search('')).toEqual([])

		expect(search('  ')).toEqual([])
	})

	it('finds a state, then its races of each office, with at most the limit of each', () => {
		const groups = search('georgia')

		expect(groups.map((group) => group.heading)).toEqual(['States', 'Senate', 'House', 'Governor'])

		expect(groups[0]?.rows).toEqual([
			expect.objectContaining({
				label: 'Georgia',
				description: 'Senate, House, Governor',
				step: expect.objectContaining({ region: expect.objectContaining({ key: 'ga' }) }),
			}),
		])

		expect(groups[2]?.rows).toHaveLength(SEARCH_LIMIT)

		expect(groups[2]?.rows[0]?.label).toBe('Georgia 1st District')
	})

	it('lists the states that match, by name, with at most the limit', () => {
		const names = search('a')[0]?.rows.map((row) => row.label) ?? []

		expect(names).toHaveLength(SEARCH_LIMIT)

		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
	})

	it('finds a state by its postal code, with its races of each office', () => {
		const groups = search('TX')

		expect(groups.map((group) => [group.heading, group.rows[0]?.key])).toEqual([
			['States', 'state:tx'],
			['Senate', 'senate:tx'],
			['Governor', 'governor:tx'],
		])
	})

	it('finds a district by its code, with or without the leading zero', () => {
		for (const query of ['LA-05', 'la-5']) {
			const groups = search(query)

			expect(groups.map((group) => group.rows.map((row) => row.key))).toEqual([['house:la-05']])

			expect(groups[0]?.rows[0]?.description.split(', ')).toHaveLength(2)
		}
	})

	it('names no other candidate when a postal code of the race holds the word', () => {
		// The Senate race of Rhode Island has a fourth candidate `Write-in`, which holds `ri`.
		const row = search('RI')
			.flatMap((group) => group.rows)
			.find((found) => found.key === 'senate:ri')

		expect(row?.description.split(', ')).toHaveLength(2)
	})

	it('lists the state of a postal code before each other match', () => {
		const groups = search('or')

		expect(groups.find((group) => group.heading === 'States')?.rows[0]?.label).toBe('Oregon')

		expect(groups.find((group) => group.heading === 'Senate')?.rows[0]?.key).toBe('senate:or')
	})

	it('lists the races by the name of the state, then by district', () => {
		const rows = (heading: string) =>
			search(heading)
				.find((group) => group.heading === heading)
				?.rows.map((row) => row.key)
				.slice(0, 3)

		expect(rows('Senate')).toEqual(['senate:al', 'senate:ak', 'senate:ar'])

		expect(rows('House')).toEqual(['house:ak-al', 'house:ga-01', 'house:ga-02'])
	})

	it('counts each match of a group, also the matches that do not show', () => {
		const groups = search('georgia')

		expect(groups.map((group) => [group.heading, group.rows.length, group.total])).toEqual([
			['States', 1, 1],
			['Senate', 1, 1],
			['House', SEARCH_LIMIT, 14],
			['Governor', 1, 1],
		])
	})

	it('finds a race by its office and its district, and opens the Drawer on it', () => {
		const [house] = search('georgia house 6th')

		expect(house?.heading).toBe('House')

		expect(house?.rows).toHaveLength(1)

		expect(house?.rows[0]).toMatchObject({
			key: 'house:ga-06',
			label: 'Georgia 6th District',
			step: { region: { key: 'ga' }, office: 'house', district: '06', subregion: null },
		})
	})

	it('finds a race by a candidate, and names its two leaders', () => {
		const [race] = search('georgia senate')[0]?.rows ?? []

		const leader = race?.description.split(', ')[0]

		if (race === undefined || leader === undefined) throw new Error('No Georgia Senate race.')

		expect(race.description.split(', ').length).toBeLessThanOrEqual(2)

		const groups = search(leader.toUpperCase())

		expect(
			groups.find((group) => group.heading === 'Senate')?.rows.map((row) => row.key),
		).toContain('senate:ga')
	})

	it('names a candidate after the two leaders when the query finds that candidate', () => {
		const entry = races
			.flatMap((office) => office.entries)
			.find((race) => {
				const surname = race.candidates[2]?.name.split(' ').at(-1)?.toLowerCase()

				return (
					surname !== undefined &&
					race.candidates
						.slice(0, 2)
						.every((leader) => !leader.name.toLowerCase().includes(surname))
				)
			})

		const [first, second, third] = entry?.candidates ?? []

		if (entry === undefined || first === undefined || second === undefined || third === undefined) {
			throw new Error('No race has a third candidate.')
		}

		const surname = third.name.split(' ').at(-1) ?? ''

		const row = search(`${entry.region.name} ${surname}`)
			.flatMap((group) => group.rows)
			.find((found) => found.key === entryKey(entry))

		expect(row?.description).toBe(`${first.name}, ${second.name}, ${third.name}`)
	})

	it('finds a race by a candidate of only its first round, and names that candidate once', () => {
		const [house] = search('cordell')

		expect(house?.rows.map((row) => [row.key, row.description])).toEqual([
			['house:la-05', 'Gabe Firment, Patricia "Pat" Moore, Misti Cordell'],
		])
	})

	it('names no other candidate when the race or its leaders hold each word', () => {
		const rows = search('a').flatMap((group) => group.rows)

		for (const row of rows.filter((found) => found.race !== null)) {
			expect(row.description.split(', ').length).toBeLessThanOrEqual(2)
		}
	})

	it('ignores the marks of a query and of a name', () => {
		const senate = (query: string) =>
			search(query)
				.find((group) => group.heading === 'Senate')
				?.rows.map((row) => row.key)

		expect(senate('georgia, senate')).toEqual(senate('georgia senate'))

		const race = races.flatMap(({ entries }) => entries)[0]

		if (race === undefined) throw new Error('The fixtures have no race.')

		const named = {
			...race,
			candidates: race.candidates.map((candidate) => ({ ...candidate, name: "Ann O'Connor" })),
		}

		expect(matchesSearch(named, 'o’connor')).toBe(true)

		expect(search('.')).toEqual([])
	})

	it.each([
		{
			title: 'names a candidate after the two leaders',
			names: ['Ada Low', 'Bo Reed', "Ann O'Connor"],
			description: "Ada Low, Bo Reed, Ann O'Connor",
		},
		{
			title: 'names only the leaders when one of them matches',
			names: ["Ann O'Connor", 'Bo Reed', "Jim O'Connor"],
			description: "Ann O'Connor, Bo Reed",
		},
	])('$title, for a query and a name with marks', ({ names, description }) => {
		const { contest: office, entries } = races[0] ?? {}

		const [race] = entries ?? []

		const [first] = race?.candidates ?? []

		if (office === undefined || race === undefined || first === undefined)
			throw new Error('The fixtures have no race.')

		const candidates = names.map((name) => ({ ...first, name }))

		const [group] = searchGroups(
			{
				election,
				races: [{ contest: office, entries: [{ ...race, candidates }] }],
				subregions: [],
			},
			'o’connor',
		)

		expect(group?.rows[0]?.description).toBe(description)
	})

	it('leaves out a group with no match', () => {
		expect(headings('qqqq')).toEqual([])
	})
})

describe('the subregions in the search of an election', () => {
	const scope = { election, races, subregions: subregions('us') }

	const counties = (query: string) =>
		searchGroups(scope, query).find((group) => group.heading === 'Counties')

	/** The first rows of the counties, each with its state. */
	const names = (query: string) =>
		counties(query)?.rows.map((row) => `${row.label}, ${row.description}`) ?? []

	it('finds a county by its name, after the states, and opens its overview', () => {
		expect(searchGroups(scope, 'iowa').map((group) => group.heading)).toEqual([
			'States',
			'Counties',
			'Senate',
			'Governor',
		])

		expect(counties('fulton ga')?.rows).toEqual([
			expect.objectContaining({
				key: 'county:13121',
				label: 'Fulton',
				description: 'Georgia',
				subregion: expect.objectContaining({ id: '13121', parent: 'ga' }),
				step: expect.objectContaining({ office: null, subregion: '13121' }),
			}),
		])
	})

	it.each([
		['the postal code of its state', 'washington or', ['Washington, Oregon']],
		['a postal code that its name also holds', 'calhoun al', ['Calhoun, Alabama']],
		['the name of its state', 'washington oregon', ['Washington, Oregon']],
		['the word for its level', 'miami-dade county', ['Miami-Dade, Florida']],
		['its name with no space', 'lasalle il', ['LaSalle, Illinois']],
		['its name with a space', 'la salle il', ['LaSalle, Illinois']],
		['its name with no period', 'st lawrence', ['St. Lawrence, New York']],
	])('finds a county by %s', (_what, query, expected) => {
		expect(names(query)).toEqual(expected)
	})

	it('reads the words of a state once and reuses the county names across queries', () => {
		const words = vi.spyOn(results, 'searchWords')
		const fold = vi.spyOn(results, 'foldPlace')

		const local = scope.subregions
			.filter(({ parent }) => parent === 'ga')
			.map((row) => ({ ...row }))

		searchGroups({ election, races, subregions: local }, 'ful')

		expect(words.mock.calls.filter(([name]) => name === 'Georgia')).toHaveLength(1)

		fold.mockClear()

		const groups = searchGroups({ election, races, subregions: local }, 'fulton ga')

		expect(groups[0]?.rows[0]?.label).toBe('Fulton')

		expect(fold.mock.calls.map(([name]) => name)).toEqual(['fulton', 'ga'])
	})

	it('uses the current name of a county when its id stays the same', () => {
		const county = { id: '13121', name: 'Fulton', parent: 'ga', path: '' }
		const local = { election, races, subregions: [county] }

		expect(searchGroups(local, 'fulton')[0]?.rows[0]?.subregion).toBe(county)

		county.name = 'New Fulton'

		expect(searchGroups(local, 'new fulton')[0]?.rows[0]?.subregion).toBe(county)
	})

	it('lists no county for the name of its state alone', () => {
		expect(counties('georgia')).toBeUndefined()

		// A county of the name of another state still matches.
		expect(names('delaware')).toContain('Delaware, Ohio')
	})

	it('lists a whole name before its start, and its start before another part', () => {
		const all = names('lake')

		expect(all[0]).toBe('Lake, California')

		expect(names('clay').every((name) => name.startsWith('Clay,'))).toBe(true)

		expect(counties('clay')?.total).toBeGreaterThan(SEARCH_LIMIT)
	})

	it('lists the counties of the state of a postal code before a better match of the name', () => {
		// Orange starts with the word, and Morrow only holds it.
		expect(names('or')[0]).toMatch(/, Oregon$/)
	})

	it('tells a city from the county of its name', () => {
		expect(names('baltimore')).toEqual(['Baltimore, Maryland', 'Baltimore City, Maryland'])
	})

	it('lists a county only where its state has a race', () => {
		const [senate] = races

		if (senate === undefined) throw new Error('The election has no Senate.')

		const only = {
			...scope,
			races: [{ ...senate, entries: senate.entries.filter(({ region }) => region.key === 'ga') }],
		}

		expect(
			searchGroups(only, 'washington')
				.find((group) => group.heading === 'Counties')
				?.rows.map((row) => row.description),
		).toEqual(['Georgia'])
	})

	it('leads from the search of every election to the overview of the county', () => {
		if (midterms === undefined) throw new Error('The registry has no 2026 midterms.')

		const [group] = electionsSearchGroups(
			[{ election: midterms, races }],
			new Map([['us', scope.subregions]]),
			'fulton ga',
		)

		expect(group).toMatchObject({
			heading: 'Counties, 2026 Midterms, United States',
			rows: [{ href: '/2026/us/midterms?region=ga&county=13121' }],
		})
	})
})

describe('the search of every election', () => {
	if (midterms === undefined) throw new Error('The registry has no 2026 midterms.')

	const upcoming: Election = {
		...midterms,
		year: 2028,
		slug: 'general',
		name: 'General',
		date: '2028-11-07',
	}

	const elections: ElectionRaces[] = [
		{ election: midterms, races },
		{ election: upcoming, races: [] },
	]

	it('lists only the elections for an empty query, each to its overview', () => {
		const groups = electionsSearchGroups(elections, new Map(), '')

		expect(groups).toEqual([
			{
				heading: 'Elections',
				rows: [
					expect.objectContaining({ label: '2026 Midterms', href: '/2026/us/midterms' }),
					expect.objectContaining({ label: '2028 General', href: '/2028/us/general' }),
				],
				total: 2,
			},
		])
	})

	it('finds an election by its year, its name, or its country', () => {
		const labels = (query: string) =>
			electionsSearchGroups(elections, new Map(), query)
				.find((group) => group.heading === 'Elections')
				?.rows.map((row) => row.label)

		expect(labels('2028')).toEqual(['2028 General'])

		expect(labels('midterms')).toEqual(['2026 Midterms'])

		expect(labels('united states')).toEqual(['2026 Midterms', '2028 General'])
	})

	it('names the election in the heading of each group of races, and leads to its Drawer', () => {
		const groups = electionsSearchGroups(elections, new Map(), 'georgia house 6th')

		expect(groups.map((group) => group.heading)).toEqual(['House, 2026 Midterms, United States'])

		expect(groups[0]?.rows[0]).toMatchObject({
			label: 'Georgia 6th District',
			href: '/2026/us/midterms?region=ga&office=house&district=06',
		})
	})

	it('gives the same matches as the search of the election', () => {
		const one = search('georgia')

		const every = electionsSearchGroups(elections, new Map(), 'georgia')

		expect(every.map((group) => group.heading)).toEqual(
			one.map((group) => `${group.heading}, 2026 Midterms, United States`),
		)

		expect(every.map((group) => group.total)).toEqual(one.map((group) => group.total))

		expect(every.map((group) => group.rows.map((row) => row.key))).toEqual(
			one.map((group) => group.rows.map((row) => row.key)),
		)
	})
})
