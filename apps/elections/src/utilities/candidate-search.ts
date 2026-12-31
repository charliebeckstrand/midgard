import type { Election } from '../elections/registry'
import { soleContest } from '../elections/registry'
import type { OfficeRaces, RaceEntry } from './results'
import { candidateNames, entryKey, entryName } from './results'

/** One row of the search of the candidates of an election. */
export type CandidateRow = {
	/** A key that is unique in the search, such as `senate:ga:Jon Ossoff`. */
	key: string
	name: string
	/** The race of the candidate, such as `Georgia Senate`, or `President` for the whole country. */
	race: string
	/** The race that a pick opens. For the whole country, it is the part of one region. */
	entry: RaceEntry
}

/** The rows of the candidates of one race, with each candidate of only its first round. */
function raceRows(entry: RaceEntry, sole: boolean): CandidateRow[] {
	const { contest } = entry

	const whole = contest.depth === 'country'

	const place = whole ? contest.slug : entryKey(entry)

	const names = [whole ? '' : entryName(entry), sole ? '' : contest.label]

	return candidateNames(entry).map((name) => ({
		key: `${place}:${name}`,
		name,
		race: names.filter(Boolean).join(' '),
		entry,
	}))
}

/**
 * The candidates of each race of an election, with each candidate of only a
 * first round (`candidateNames`). Each region holds a part of a race for the
 * whole country, with the same candidates, so each of them has one row. In an
 * election with one race in each region (`soleContest`), the name of a race
 * leaves out the office.
 */
export function candidateRows(
	election: Pick<Election, 'contests'>,
	races: readonly OfficeRaces[],
): CandidateRow[] {
	const sole = soleContest(election) !== undefined

	const rows = races.flatMap(({ entries }) => entries.flatMap((entry) => raceRows(entry, sole)))

	return [...new Map(rows.map((row) => [row.key, row])).values()]
}
