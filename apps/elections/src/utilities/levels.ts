import type { DateText } from 'ui/server'
import { formatDateText } from 'ui/server'
import type { Election } from '../elections/registry'
import type { CountedOffice } from './race-math'
import { countedRaces, isCounting } from './race-math'

/**
 * The pages of a level: every election, the elections of a year, and the
 * elections of a country in a year. Each level page is the same compilation of
 * the elections of its scope, with the same views.
 */

/** Whether the votes of an election are being counted, are still to come, or are in. */
export type ElectionStatus = 'live' | 'upcoming' | 'past'

/** An election with the status of its count, as the level pages list it. */
export type ListedElection = Election & { status: ElectionStatus | 'unavailable' }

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

/** One group of the list view: the elections of one status. */
export type StatusGroup = {
	status: ListedElection['status']
	heading: string
	elections: ListedElection[]
}

const HEADINGS: Record<ListedElection['status'], string> = {
	live: 'Counting',
	upcoming: 'Upcoming',
	past: 'Past',
	unavailable: 'Results unavailable',
}

/** The order of the groups of the list view. */
const STATUS_ORDER: readonly ListedElection['status'][] = [
	'live',
	'upcoming',
	'past',
	'unavailable',
]

/**
 * The order of two elections in the list: the elections that are counted now,
 * then the elections to come, the nearest first, then the past elections, the
 * newest first. Elections with no results available come last.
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
 * past election. If no results are available, the newest election opens.
 * `null` for no election.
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
