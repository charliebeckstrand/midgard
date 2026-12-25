import { foldText } from 'ui/core'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import type { UsState } from '../elections/us-states'
import type { PartySlot } from '../types'
import type { DrawerStep } from './elections-url'
import { drawerHref } from './elections-url'
import type { ListedElection } from './levels'
import type { OfficeRaces, RaceEntry } from './results'
import {
	candidateNames,
	entryKey,
	entryName,
	entryStep,
	matchesWords,
	placeTexts,
	searchWords,
} from './results'

/**
 * The search of an election, in the header of each of its pages. A row is a
 * state or a race, and a pick opens the Drawer on it.
 *
 * The search of every election, in the header of each level page,
 * holds the rows of each election too, and a row of each election. A pick
 * opens the page of the election, with the Drawer on the state or the race.
 */

/** One row of the search: a state or a race, and the step of the Drawer that it opens. */
export type SearchRow = {
	/** A key that is unique in the search, such as `state:ga` or `house:ga-06`. */
	key: string
	/** The name of the state or the race, such as `Georgia` or `Georgia 6th District`. */
	label: string
	/**
	 * The offices of a state, or the candidates of a race: the two leaders, and
	 * each other candidate that the query finds (`raceDescription`).
	 */
	description: string
	/** The color of the leader of a race, or `null` for a state. */
	slot: PartySlot | null
	/** The races that the preview of the row shows: each office of a state, or one race. */
	races: readonly OfficeRaces[]
	step: DrawerStep
}

/** One group of the search: a heading, and the rows under it. */
export type SearchGroup = {
	heading: string
	/** The rows that show, at most {@link SEARCH_LIMIT}. */
	rows: SearchRow[]
	/** The count of the rows that match, which includes the rows that do not show. */
	total: number
}

/** The most rows of a group that show for a query. */
export const SEARCH_LIMIT = 8

/** The states with a race of any office, each with the labels of its offices. */
function stateOffices(races: readonly OfficeRaces[]): { state: UsState; offices: string[] }[] {
	const byKey = new Map<string, { state: UsState; offices: string[] }>()

	for (const { contest, entries } of races) {
		for (const { state } of entries) {
			const held = byKey.get(state.key) ?? { state, offices: [] }

			if (!held.offices.includes(contest.label)) held.offices.push(contest.label)

			byKey.set(state.key, held)
		}
	}

	return [...byKey.values()]
}

/**
 * The matches of a group in the order of their rows. A state whose postal code
 * is a word of the query comes first, so `in` lists Indiana before Illinois. Then
 * the order is by the name of the state. The races of one state keep their
 * order, which is by district.
 */
function sortMatches<T extends { state: UsState }>(matches: readonly T[], query: string): T[] {
	const words = searchWords(query)

	const rank = ({ state }: T) => (words.includes(state.key) ? 0 : 1)

	return matches.toSorted((a, b) => rank(a) - rank(b) || a.state.name.localeCompare(b.state.name))
}

/** The most leaders of a race that its row names. */
const LEADERS = 2

/**
 * The description of the row of a race: the names of its two leaders, then the
 * name of each other candidate that a word of the query needs, in the order of
 * the votes.
 *
 * A word needs a candidate when the office, the name and the codes of the
 * race, and the two leaders do not hold it. Then the match of the race is on a
 * candidate that the row does not name, so the row names that candidate too.
 * Thus `fox` names a third candidate `Fox-Spencer`, but `georgia` adds no name
 * to a race of Georgia, because the name of the race holds it.
 */
function raceDescription(entry: RaceEntry, query: string): string {
	const names = candidateNames(entry)

	const leaders = names.slice(0, LEADERS)

	const shown = foldText([entry.contest.label, ...placeTexts(entry), ...leaders].join(' '))

	const words = searchWords(query).filter((word) => !shown.includes(word))

	const found = names
		.slice(LEADERS)
		.filter((name) => words.some((word) => foldText(name).includes(word)))

	return [...leaders, ...found].join(', ')
}

/**
 * The groups of the search for a query: the states, then the races of each
 * office in the order of the registry. A group with no match is left out.
 *
 * A state matches by its name or its postal code. A race matches as in the
 * search of the Drawer (`matchesSearch`), and by its office too, so
 * `georgia senate` finds the race.
 * An empty query gives no group, so the search opens on the search field
 * alone. A query gives at most {@link SEARCH_LIMIT} rows of each group, in the
 * order of `sortMatches`, and the count of all the matches of the group.
 */
export function searchGroups(races: readonly OfficeRaces[], query: string): SearchGroup[] {
	if (query.trim() === '') return []

	const states = sortMatches(
		stateOffices(races).filter(({ state }) => matchesWords([state.name, state.key], query)),
		query,
	)

	const stateRows: SearchRow[] = states.slice(0, SEARCH_LIMIT).map(({ state, offices }) => ({
		key: `state:${state.key}`,
		label: state.name,
		description: offices.join(', '),
		slot: null,
		races: races
			.map(({ contest, entries }) => ({
				contest,
				entries: entries.filter((entry) => entry.state.key === state.key),
			}))
			.filter(({ entries }) => entries.length > 0),
		step: { region: state, office: null, district: null, view: 'overview', county: null },
	}))

	const groups: SearchGroup[] = [{ heading: 'States', rows: stateRows, total: states.length }]

	for (const { contest, entries } of races) {
		const matches = sortMatches(
			entries.filter((entry) =>
				matchesWords([contest.label, ...placeTexts(entry), ...candidateNames(entry)], query),
			),
			query,
		)

		const rows = matches.slice(0, SEARCH_LIMIT).map((entry) => ({
			key: entryKey(entry),
			label: entryName(entry),
			description: raceDescription(entry, query),
			slot: entry.candidates[0]?.slot ?? null,
			races: [{ contest, entries: [entry] }],
			step: entryStep(entry),
		}))

		groups.push({ heading: contest.label, rows, total: matches.length })
	}

	return groups.filter((group) => group.rows.length > 0)
}

/** The races of each office of one election, for the search of every election. */
export type ElectionRaces = {
	election: ListedElection
	/** The races of each office. A race of an election to come has candidates with no votes. */
	races: readonly OfficeRaces[]
}

/** One row of the search of every election: an election, a state, or a race, and the address of its page. */
export type LinkRow = Omit<SearchRow, 'step'> & { href: string }

/** One group of the search of every election. */
export type LinkGroup = Omit<SearchGroup, 'rows'> & { rows: LinkRow[] }

/**
 * The groups of the search of every election for a query: the elections, then
 * the groups of the search of each election (`searchGroups`). A group with no
 * match is left out.
 *
 * An election matches by its year, its name, and its country. An empty query
 * gives only the elections, so the search opens on the list of the elections.
 * The heading of each group of an election names the election, such as
 * `Senate, 2026 Midterms`, because a pick leaves the list for the page of
 * that election.
 */
export function electionsSearchGroups(
	elections: readonly ElectionRaces[],
	query: string,
): LinkGroup[] {
	const rows: LinkRow[] = elections
		.filter(({ election }) =>
			matchesWords([String(election.year), election.name, election.countryName], query),
		)
		.map(({ election }) => ({
			key: `election:${electionPath(election)}`,
			label: electionName(election),
			description: election.countryName,
			slot: null,
			races: [],
			href: electionPath(election),
		}))

	const groups: LinkGroup[] = [{ heading: 'Elections', rows, total: rows.length }]

	// An empty query gives no group of an election (`searchGroups`).
	for (const { election, races } of elections) {
		for (const group of searchGroups(races, query)) {
			groups.push({
				heading: `${group.heading}, ${electionName(election)}`,
				total: group.total,
				rows: group.rows.map(({ step, ...row }) => ({
					...row,
					href: drawerHref(electionPath(election), step),
				})),
			})
		}
	}

	return groups.filter((group) => group.rows.length > 0)
}

/** The name of an election with its year, such as `2026 Midterms`. */
function electionName(election: Election): string {
	return `${election.year} ${election.name}`
}
