import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import type { Contest, Election } from '../elections/registry'
import { ELECTIONS } from '../elections/registry'
import type { NationalRace } from '../types'
import type { ListedElection } from '../utilities/levels'
import { compareElections, electionStatus } from '../utilities/levels'
import { winningCandidate } from '../utilities/race-math'
import type { CallList, OfficeRaces, RaceCall, RaceEntry } from '../utilities/results'
import { readEntries } from '../utilities/results'
import { optionalRead } from './civic'
import { raceDetails } from './race-details'
import { nationalRace, race, specialElectionIds } from './races'

/** The results of one contest: its national race and the race of each region. */
export type ContestResult = {
	contest: Contest
	national: NationalRace
	entries: RaceEntry[]
}

/** The national race of a contest: the declared result that the repository holds, or a read of civicAPI. */
function readContest(country: CountryCode, contest: Contest): Promise<NationalRace> {
	if (contest.declared === undefined)
		return nationalRace(
			contest.aggregate,
			country,
			contest.electionType,
			contest.runoffs,
			contest.runoff,
		)

	const declared = COUNTRY_SERVERS[country].declared[contest.declared]

	if (declared === undefined)
		throw new Error(`The country ${country} has no declared result ${contest.declared}.`)

	return Promise.resolve(declared)
}

/** The results of one contest of an election. */
export async function contestResult(
	country: CountryCode,
	contest: Contest,
	specials?: Promise<ReadonlySet<number>>,
): Promise<ContestResult> {
	const [national, ids] = await Promise.all([readContest(country, contest), specials])

	return { contest, national, entries: readEntries(country, contest, national, ids) }
}

/** The views share one search across all offices. The search runs with the counts. */
export function electionResults(election: Election): Promise<ContestResult[]> {
	return readResults(
		election,
		election.country === 'us' ? specialElectionIds(election.date) : undefined,
	)
}

/** The results in registry order. A race id must identify one office, including in the drawer cache. */
async function readResults(
	election: Election,
	specials?: Promise<ReadonlySet<number>>,
): Promise<ContestResult[]> {
	const results = await Promise.all(
		election.contests.map((contest) => contestResult(election.country, contest, specials)),
	)
	const ids = new Set<number>()

	function checkId(id: number) {
		if (ids.has(id)) throw new Error(`Race ${id} belongs to more than one office.`)

		ids.add(id)
	}

	for (const { contest, entries } of results) {
		if (contest.declared !== undefined) continue

		for (const { raceId, firstRound } of entries) {
			checkId(raceId)

			if (firstRound?.raceId !== undefined && firstRound.raceId !== raceId)
				checkId(firstRound.raceId)
		}
	}

	return results
}

/** The races of each office, without the national race, which the browser does not read. */
export function officeRaces(results: readonly ContestResult[]): OfficeRaces[] {
	return results.map(({ contest, entries }) => ({ contest, entries }))
}

/** The entry that gives a civicAPI race its place in this election. Declared results have no civicAPI id. */
export async function findRaceEntry(
	election: Election,
	id: number,
): Promise<RaceEntry | undefined> {
	for (const { contest, entries } of await readResults(election)) {
		if (contest.declared !== undefined) continue

		const entry = entries.find((entry) => entry.raceId === id)

		if (entry !== undefined) return entry
	}

	return undefined
}

/**
 * The newest calls of the region-wide races, newest first. The national races
 * mark a winner but give no call time, so each called race is read for it. A
 * race without `called_at` is left out: its last update moves with each count,
 * so it does not tell when the race was called. The list is incomplete when
 * any called race lacks a time or could not be read.
 *
 * @param results - The results of the contests of the election.
 * @param count - The most calls to give.
 * @param signal - Stops new reads when the browser leaves the overview.
 */
export async function latestCalls(
	results: readonly ContestResult[],
	count: number,
	signal?: AbortSignal,
): Promise<CallList> {
	const called = results
		.filter((result) => result.contest.depth === 'region')
		.flatMap((result) => result.entries)
		.filter((entry) => entry.called)

	const calls = await raceDetails(
		called,
		async (entry): Promise<RaceCall | null> => {
			const read = await optionalRead(race(entry))

			if (read === null) return null

			const winner = winningCandidate(read.candidates)

			if (winner === undefined || read.calledAt === null) return null

			return {
				entry: read.special ? { ...entry, special: true } : entry,
				winner,
				at: read.calledAt.at,
			}
		},
		{ signal },
	)

	const timed = calls.filter((call) => call !== null)

	timed.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

	return { calls: timed.slice(0, count), incomplete: timed.length < called.length }
}

/** The elections of a level page. A missing count leaves the election on the list and calendar. */
export async function listedElections(
	elections: readonly Election[] = ELECTIONS,
): Promise<ListedElection[]> {
	const listed = await Promise.all(
		elections.map(async (election): Promise<ListedElection> => {
			const results = await optionalRead(readResults(election))

			return { ...election, status: results === null ? 'unavailable' : electionStatus(results) }
		}),
	)

	return listed.sort(compareElections)
}
