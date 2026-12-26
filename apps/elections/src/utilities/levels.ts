import type { DateText } from 'ui/server'
import { formatDateText } from 'ui/server'
import { COUNTRIES } from '../countries'
import type { Election } from '../elections/registry'
import type { CountedOffice } from './race-math'
import { countedRaces, isCounting } from './race-math'

/**
 * The pages of a level: every election, the elections of a year, and the
 * elections of a country in a year. Each level page is the same compilation of
 * the elections of its scope, with the same views and the same filters.
 */

/** Whether the votes of an election are being counted, are still to come, or are in. */
export type ElectionStatus = 'live' | 'upcoming' | 'past'

/** An election with the status of its count, as the level pages list it. */
export type ListedElection = Election & { status: ElectionStatus }

/**
 * The status of an election from its races, so that no one sets it by hand. An
 * election with no votes, or with no races yet, is still to come. It is past
 * once the count of each race ended.
 */
export function electionStatus(offices: readonly CountedOffice[]): ElectionStatus {
	const races = countedRaces(offices)

	const voted = races.some((race) => race.candidates.some((candidate) => candidate.votes > 0))

	if (!voted) return 'upcoming'

	return isCounting(races) ? 'live' : 'past'
}

/**
 * The filters of a level page. A `null` field filters nothing. The filters
 * name only what every election has, a year and a country, so they hold for
 * the elections of each country.
 */
export type LevelFilterValue = {
	year: string | null
	country: string | null
}

/** The filter value that filters nothing. */
export const NO_FILTER: LevelFilterValue = { year: null, country: null }

/** One option of a filter of a level page. */
export type LevelFilterOption = { value: string; label: string }

/** The options of each filter of a level page. */
export type LevelFilterOptions = Record<keyof LevelFilterValue, LevelFilterOption[]>

/** The distinct options of a field of the elections, in the order that the elections give them. */
function distinct(
	elections: readonly Election[],
	options: (election: Election) => LevelFilterOption[],
): LevelFilterOption[] {
	const byValue = new Map<string, LevelFilterOption>()

	for (const election of elections) {
		for (const option of options(election)) {
			if (!byValue.has(option.value)) byValue.set(option.value, option)
		}
	}

	return [...byValue.values()]
}

/**
 * The options of each filter for the elections of a level. A filter with fewer
 * than two options narrows nothing, so the page does not show it: the page of a
 * country shows no country filter.
 */
export function levelFilterOptions(elections: readonly Election[]): LevelFilterOptions {
	return {
		year: distinct(elections, (election) => [
			{ value: String(election.year), label: String(election.year) },
		]),
		country: distinct(elections, (election) => [
			{ value: election.country, label: COUNTRIES[election.country].name },
		]),
	}
}

/** The number of the fields of a filter value that filter something. */
export function activeFilters(filter: LevelFilterValue): number {
	return Object.values(filter).filter((value) => value !== null).length
}

/** The elections that each field of a filter value lets through. */
export function filterElections(
	elections: readonly ListedElection[],
	filter: LevelFilterValue,
): ListedElection[] {
	return elections.filter(
		(election) =>
			(filter.year === null || String(election.year) === filter.year) &&
			(filter.country === null || election.country === filter.country),
	)
}

/** One group of the list view: the elections of one status. */
export type StatusGroup = { status: ElectionStatus; heading: string; elections: ListedElection[] }

const HEADINGS: Record<ElectionStatus, string> = {
	live: 'Counting',
	upcoming: 'Upcoming',
	past: 'Past',
}

/** The order of the groups of the list view. */
const STATUS_ORDER: readonly ElectionStatus[] = ['live', 'upcoming', 'past']

/**
 * The order of two elections in the list: the elections that are counted now,
 * then the elections to come, the nearest first, then the past elections, the
 * newest first.
 */
export function compareElections(a: ListedElection, b: ListedElection): number {
	if (a.status !== b.status) return STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)

	return a.status === 'upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
}

/**
 * The groups of the list view, one for each status, in the order of
 * {@link compareElections}. A group with no election is left out.
 */
export function statusGroups(elections: readonly ListedElection[]): StatusGroup[] {
	const sorted = [...elections].sort(compareElections)

	return STATUS_ORDER.map((status) => ({
		status,
		heading: HEADINGS[status],
		elections: sorted.filter((election) => election.status === status),
	})).filter((group) => group.elections.length > 0)
}

/** The text of each election day, by its ISO date, such as `2026-11-03` ({@link electionDays}). */
export type ElectionDays = Readonly<Record<string, DateText>>

/** The format of an election day. A day is a date, so it reads in UTC: each zone shows the same day. */
export const ELECTION_DAY_FORMAT = {
	dateStyle: 'long',
	timeZone: 'UTC',
} as const satisfies Intl.DateTimeFormatOptions

/** The instant of an election day that {@link ELECTION_DAY_FORMAT} reads: noon in UTC. */
export function electionDayInstant(date: string): string {
	return `${date}T12:00:00Z`
}

/**
 * Writes the text of the day of each election on the server, such as
 * `November 3, 2026`. Thus the first paint shows each day, and the browser
 * does not write the text again (see `formatDateText`).
 */
export function electionDays(elections: readonly Election[]): ElectionDays {
	return Object.fromEntries(
		elections.flatMap(({ date }) => {
			const text = formatDateText(electionDayInstant(date), ELECTION_DAY_FORMAT)

			return text === null ? [] : [[date, text]]
		}),
	)
}

/**
 * The day that the calendar view opens on: the day of the first election that
 * is counted now, else of the nearest election to come, else of the newest
 * past election. `null` for no election.
 */
export function openingDay(elections: readonly ListedElection[]): string | null {
	const [first] = statusGroups(elections)

	return first?.elections[0]?.date ?? null
}

/**
 * The day that the calendar view picks when the reader moves to a month: the
 * first election day of the month, or `null` for a month with no election.
 *
 * @param month - A day of the month, as an ISO date.
 */
export function monthDay(elections: readonly ListedElection[], month: string): string | null {
	// The year and the month of an ISO date, such as `2026-10`.
	const prefix = month.slice(0, 7)

	const days = elections.map((election) => election.date).filter((day) => day.startsWith(prefix))

	return days.sort()[0] ?? null
}
