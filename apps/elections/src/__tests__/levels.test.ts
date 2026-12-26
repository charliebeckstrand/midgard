import { describe, expect, it } from 'vitest'
import { findContest, findElection } from '../elections/registry'
import { US_READER } from '../server/readers/us'
import type { ListedElection } from '../utilities/levels'
import {
	NO_FILTER,
	activeFilters,
	electionDays,
	electionStatus,
	filterElections,
	levelFilterOptions,
	monthDay,
	openingDay,
	statusGroups,
} from '../utilities/levels'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

const registered = findElection('2026', 'us', 'midterms')

const contest = registered && findContest(registered, 'senate')

if (registered === undefined || contest === undefined)
	throw new Error('The registry has no 2026 midterms.')

const midterms: ListedElection = { ...registered, status: 'live' }

const election = (patch: Partial<ListedElection>): ListedElection => ({ ...midterms, ...patch })

const general2028 = election({
	year: 2028,
	slug: 'general',
	name: 'General',
	date: '2028-11-07',
	status: 'upcoming',
	contests: [],
})

const locals = election({
	country: 'gb',
	countryName: 'United Kingdom',
	slug: 'locals',
	name: 'Locals',
	date: '2026-11-26',
	status: 'upcoming',
	contests: [],
})

const general2024 = election({
	year: 2024,
	slug: 'general',
	name: 'General',
	date: '2024-11-05',
	status: 'past',
})

const general2020 = election({ ...general2024, year: 2020, date: '2020-11-03' })

const all = [general2020, general2028, midterms, general2024, locals]

describe('the level pages', () => {
	it('groups the elections: counted now, then the nearest to come, then the newest past', () => {
		expect(
			statusGroups(all).map((group) => [group.heading, group.elections.map((entry) => entry.date)]),
		).toEqual([
			['Counting', ['2026-11-03']],
			['Upcoming', ['2026-11-26', '2028-11-07']],
			['Past', ['2024-11-05', '2020-11-03']],
		])

		expect(statusGroups([locals]).map((group) => group.heading)).toEqual(['Upcoming'])
	})

	it('gives the year and the country filter their distinct options, so a filter of one option can hide', () => {
		const options = levelFilterOptions(all)

		expect(options.year.map((option) => option.value)).toEqual(['2020', '2028', '2026', '2024'])

		expect(options.country).toEqual([
			{ value: 'us', label: 'United States' },
			{ value: 'gb', label: 'United Kingdom' },
		])

		expect(levelFilterOptions([midterms]).country).toHaveLength(1)
	})

	it('lets through only the elections that match each set field', () => {
		expect(filterElections(all, NO_FILTER)).toHaveLength(all.length)

		expect(filterElections(all, { year: null, country: 'gb' })).toEqual([locals])

		expect(filterElections(all, { year: '2026', country: 'us' })).toEqual([midterms])

		expect(filterElections(all, { year: '2028', country: 'gb' })).toEqual([])

		expect(activeFilters({ year: '2026', country: null })).toBe(1)
	})

	it('opens the calendar on the first election of the list', () => {
		expect(openingDay(all)).toBe('2026-11-03')

		expect(openingDay([general2024, general2020])).toBe('2024-11-05')

		expect(openingDay([])).toBeNull()
	})

	it('picks the first election day of a month, and no day in a month with no election', () => {
		expect(monthDay(all, '2026-11-01')).toBe('2026-11-03')

		expect(monthDay([locals, midterms], '2026-11-01')).toBe('2026-11-03')

		expect(monthDay(all, '2024-11-01')).toBe('2024-11-05')

		expect(monthDay(all, '2026-10-01')).toBeNull()
	})

	it('gives an election the status of its count', () => {
		const [first] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

		const [leader] = first?.candidates ?? []

		if (first === undefined || leader === undefined) throw new Error('The fixture has no race.')

		const race = (reporting: number, votes: number, winner: boolean) => ({
			...first,
			reporting,
			candidates: [{ ...leader, votes, winner }],
			called: winner,
		})

		const status = (...entries: ReturnType<typeof race>[]) =>
			electionStatus([{ national: { whole: null }, entries }])

		expect(electionStatus([])).toBe('upcoming')

		expect(status(race(0, 0, false))).toBe('upcoming')

		expect(status(race(99.9, 900, true), race(0, 0, false))).toBe('live')

		expect(status(race(99.9, 900, true), race(99.9, 900, false))).toBe('live')

		// civicAPI ends a count at 99.9, and never at 100.
		expect(status(race(99.9, 900, true), race(99.9, 800, true))).toBe('past')
	})

	it('writes the text of each election day on the server, by its ISO date', () => {
		expect(electionDays([midterms, general2024])).toEqual({
			'2026-11-03': { at: '2026-11-03T12:00:00.000Z', locale: 'en', text: 'November 3, 2026' },
			'2024-11-05': { at: '2024-11-05T12:00:00.000Z', locale: 'en', text: 'November 5, 2024' },
		})
	})
})
