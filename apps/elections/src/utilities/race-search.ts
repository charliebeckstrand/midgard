import { COUNTRIES } from '../countries'
import type { CountryCode } from '../countries/types'
import type { Region, SubregionShape } from '../elections/regions'
import type { Election } from '../elections/registry'
import { electionPath, soleContest } from '../elections/registry'
import type { DrawerStep } from './elections-url'
import { drawerHref, drawerStep } from './elections-url'
import type { OfficeRaces, RaceEntry } from './results'
import {
	candidateNames,
	entryKey,
	entryName,
	entryStep,
	foldPlace,
	foldWords,
	matchesWords,
	placeTexts,
	searchWords,
} from './results'
import { pageTitle } from './trail'

/**
 * The search of an election, in the header of each of its pages. A row is a
 * region, a subregion, or a race, and a pick opens the Drawer on it.
 *
 * The search of every election, in the header of each level page,
 * holds the rows of each election too, and a row of each election. A pick
 * opens the page of the election, with the Drawer on the place or the race.
 */

/** One row of the search: a region, a subregion, or a race, and the step of the Drawer that it opens. */
export type SearchRow = {
	/** A key that is unique in the search, such as `state:ga`, `county:13121`, or `house:ga-06`. */
	key: string
	/** The name of the place or the race, such as `Georgia` or `Georgia 6th District`. */
	label: string
	/**
	 * The offices of a region, the region of a subregion, or the candidates of a race: the two leaders, and
	 * each other candidate that the query finds (`raceDescription`).
	 */
	description: string
	/** The region of a row that is a region, or `null` for each other row. */
	region: Region | null
	/** The subregion of a row that is a subregion, or `null` for each other row. */
	subregion: SubregionShape | null
	/** The race of the row, or `null` for each other row. */
	race: RaceEntry | null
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

/** What a search of an election looks in. */
export type SearchScope = {
	/** The country of the election, and its offices. */
	election: Pick<Election, 'country' | 'contests'>
	races: readonly OfficeRaces[]
	/** The subregions of the country, or none until the browser reads them. */
	subregions: readonly SubregionShape[]
}

/** The regions with a race of any office, each with the labels of its offices. */
function regionOffices(races: readonly OfficeRaces[]): { region: Region; offices: string[] }[] {
	const byKey = new Map<string, { region: Region; offices: string[] }>()

	for (const { contest, entries } of races) {
		for (const { region } of entries) {
			const held = byKey.get(region.key) ?? { region, offices: [] }

			if (!held.offices.includes(contest.label)) held.offices.push(contest.label)

			byKey.set(region.key, held)
		}
	}

	return [...byKey.values()]
}

/**
 * The matches of a group in the order of their rows. A region whose key is a
 * word of the query comes first, so `in` lists Indiana before Illinois. Then
 * the order is by the name of the region. The races of one region keep their
 * order, which is by district.
 */
function sortMatches<T extends { region: Region }>(matches: readonly T[], query: string): T[] {
	const words = searchWords(query)

	const rank = ({ region }: T) => (words.includes(region.key) ? 0 : 1)

	return matches.toSorted((a, b) => rank(a) - rank(b) || a.region.name.localeCompare(b.region.name))
}

/** Keep the folded name only as long as the browser holds the shape. */
const foldedNames = new WeakMap<SubregionShape, { name: string; folded: string }>()

function subregionName(subregion: SubregionShape): string {
	const held = foldedNames.get(subregion)

	if (held?.name === subregion.name) return held.folded

	const folded = foldPlace(subregion.name)

	foldedNames.set(subregion, { name: subregion.name, folded })

	return folded
}

/**
 * The words of a query that are in a name, each in a part of its own. The
 * longest word takes its part first. So `franklin in` finds `franklin` and not
 * `in` in the name Franklin, and `in` then names only the region.
 */
function nameWords(name: string, longestFirst: readonly string[]): ReadonlySet<string> {
	const own = new Set<string>()

	let rest = name

	for (const word of longestFirst) {
		if (!rest.includes(word)) continue

		own.add(word)

		// The space keeps the parts on each side of the word apart.
		rest = rest.replace(word, ' ')
	}

	return own
}

/**
 * How well the name of a subregion matches the words of a query: `0` for the
 * whole name, `1` for its start, and `2` for another part. `null` for no match.
 *
 * Each word must be in the name of the subregion, start a word of the name of
 * its region, or be the key of its region or the name of its level. So
 * `washington or` finds Washington in Oregon, and not in Georgia. One word at
 * least must be in the name of the subregion, so `georgia` does not list each
 * subregion of Georgia.
 */
function nameRank(
	name: string,
	{ words, longestFirst }: { words: readonly string[]; longestFirst: readonly string[] },
	place: readonly string[],
): number | null {
	if (!words.some((word) => name.includes(word))) return null

	const own = nameWords(name, longestFirst)

	const known = (word: string) => own.has(word) || place.some((text) => text.startsWith(word))

	if (!words.every(known)) return null

	const text = words.filter((word) => own.has(word)).join('')

	if (name === text) return 0

	return name.startsWith(text) ? 1 : 2
}

/**
 * The subregions that match a query, best first: the subregions of a region
 * whose key is a word of the query, then by the match of the name
 * (`nameRank`), then by name, then by region. A subregion shows only when its
 * region has a race.
 */
function subregionMatches(
	{ election, subregions }: SearchScope,
	regions: readonly { region: Region }[],
	query: readonly string[],
): { subregion: SubregionShape; region: Region }[] {
	if (subregions.length === 0 || regions.length === 0) return []

	const { subregion: level } = COUNTRIES[election.country]

	const words = query.map(foldPlace).filter(Boolean)

	if (words.length === 0) return []

	// Match the longest words first, but rank the name in the order of the query.
	const terms = { words, longestFirst: words.toSorted((a, b) => b.length - a.length) }

	const places = new Map<string, { region: Region; words: string[] }>()

	for (const { region } of regions) {
		const place = [...searchWords(region.name), region.key]

		if (level !== null) place.push(level.slug)

		places.set(region.key, { region, words: place })
	}

	const matches: { subregion: SubregionShape; region: Region; rank: number }[] = []

	for (const subregion of subregions) {
		const place = places.get(subregion.parent)

		if (place === undefined) continue

		const rank = nameRank(subregionName(subregion), terms, place.words)

		if (rank !== null) matches.push({ subregion, region: place.region, rank })
	}

	const keyRank = ({ region }: { region: Region }) => (words.includes(region.key) ? 0 : 1)

	return matches.sort(
		(a, b) =>
			keyRank(a) - keyRank(b) ||
			a.rank - b.rank ||
			a.subregion.name.localeCompare(b.subregion.name) ||
			a.region.name.localeCompare(b.region.name),
	)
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

	const shown = foldWords([entry.contest.label, ...placeTexts(entry), ...leaders].join(' '))

	const words = searchWords(query).filter((word) => !shown.includes(word))

	const found = names
		.slice(LEADERS)
		.filter((name) => words.some((word) => foldWords(name).includes(word)))

	return [...leaders, ...found].join(', ')
}

/**
 * The groups of the search for a query: the regions, the subregions, then the
 * races of each office in the order of the registry. A group with no match is
 * left out. In an election with one race in each region (`soleContest`), the
 * race is the region, so the regions have no group.
 *
 * A region matches by its name or its key, such as a postal code. A subregion
 * matches by its name, and its region narrows it (`subregionMatches`). A race matches as in the
 * search of the Drawer (`matchesSearch`), and by its office too, so
 * `georgia senate` finds the race.
 * An empty query gives no group, so the search opens on the search field
 * alone. A query gives at most {@link SEARCH_LIMIT} rows of each group, in the
 * order of `sortMatches`, and the count of all the matches of the group.
 */
export function searchGroups(scope: SearchScope, query: string): SearchGroup[] {
	const words = searchWords(query)

	if (words.length === 0) return []

	const { election, races } = scope

	const levels = COUNTRIES[election.country]

	const sole = soleContest(election) !== undefined

	const officesByRegion = regionOffices(races)

	const regions = sortMatches(
		(sole ? [] : officesByRegion).filter(({ region }) =>
			matchesWords([region.name, region.key], query),
		),
		query,
	)

	const regionRows: SearchRow[] = regions.slice(0, SEARCH_LIMIT).map(({ region, offices }) => ({
		key: `${levels.region.slug}:${region.key}`,
		label: region.name,
		description: offices.join(', '),
		region,
		subregion: null,
		race: null,
		step: drawerStep(region),
	}))

	const subregions = subregionMatches(scope, officesByRegion, words)

	const subregionLevel = levels.subregion

	const subregionRows: SearchRow[] = subregions
		.slice(0, SEARCH_LIMIT)
		.map(({ subregion, region }) => ({
			key: `${subregionLevel?.slug}:${subregion.id}`,
			label: subregion.name,
			description: region.name,
			region: null,
			subregion,
			race: null,
			step: drawerStep(region, { subregion: subregion.id }),
		}))

	const groups: SearchGroup[] = [
		{ heading: levels.region.plural, rows: regionRows, total: regions.length },
		{ heading: subregionLevel?.plural ?? '', rows: subregionRows, total: subregions.length },
	]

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
			region: null,
			subregion: null,
			race: entry,
			step: entryStep(entry),
		}))

		groups.push({ heading: contest.label, rows, total: matches.length })
	}

	return groups.filter((group) => group.rows.length > 0)
}

/** The races of each office of one election, for the search of every election. */
export type ElectionRaces = {
	election: Election
	/** The races of each office. A race of an election to come has candidates with no votes. */
	races: readonly OfficeRaces[]
}

/** One row of the search of every election: an election, a place, or a race, and the address of its page. */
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
 * `Senate, 2026 Midterms, United States`, because a pick leaves the list for the page of
 * that election.
 *
 * @param subregions - The subregions of each country, by its code.
 */
export function electionsSearchGroups(
	elections: readonly ElectionRaces[],
	subregions: ReadonlyMap<CountryCode, readonly SubregionShape[]>,
	query: string,
): LinkGroup[] {
	const rows: LinkRow[] = elections
		.filter(({ election }) =>
			matchesWords([String(election.year), election.name, COUNTRIES[election.country].name], query),
		)
		.map(({ election }) => ({
			key: `election:${electionPath(election)}`,
			label: electionName(election),
			description: COUNTRIES[election.country].name,
			region: null,
			subregion: null,
			race: null,
			href: electionPath(election),
		}))

	const groups: LinkGroup[] = [{ heading: 'Elections', rows, total: rows.length }]

	// An empty query gives no group of an election (`searchGroups`).
	for (const { election, races } of elections) {
		const scope = { election, races, subregions: subregions.get(election.country) ?? [] }

		for (const group of searchGroups(scope, query)) {
			groups.push({
				heading: `${group.heading}, ${pageTitle(election)}`,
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
