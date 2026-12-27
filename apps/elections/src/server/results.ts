import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import type { Contest, Election } from '../elections/registry'
import { ELECTIONS } from '../elections/registry'
import type { NationalRace } from '../types'
import type { ListedElection } from '../utilities/levels'
import { compareElections, electionStatus } from '../utilities/levels'
import { winningCandidate } from '../utilities/race-math'
import type { OfficeRaces, RaceCall, RaceEntry } from '../utilities/results'
import { readEntries } from '../utilities/results'
import { nationalRace, race } from './races'

/** The results of one contest: its national race and the race of each region. */
export type ContestResult = {
	contest: Contest
	national: NationalRace
	entries: RaceEntry[]
}

/** The national race of a contest: the declared result that the repository holds, or a read of civicAPI. */
function readContest(country: CountryCode, contest: Contest): Promise<NationalRace> {
	if (contest.declared === undefined)
		return nationalRace(contest.aggregate, contest.runoffs, contest.runoff)

	const declared = COUNTRY_SERVERS[country].declared[contest.declared]

	if (declared === undefined)
		throw new Error(`The country ${country} has no declared result ${contest.declared}.`)

	return Promise.resolve(declared)
}

/** The results of one contest of an election. */
export async function contestResult(
	country: CountryCode,
	contest: Contest,
): Promise<ContestResult> {
	const national = await readContest(country, contest)

	return { contest, national, entries: readEntries(country, contest, national) }
}

/** The results of every contest of an election, in the order of the registry. */
export function electionResults(election: Election): Promise<ContestResult[]> {
	return Promise.all(election.contests.map((contest) => contestResult(election.country, contest)))
}

/** The races of each office, without the national race, which the browser does not read. */
export function officeRaces(results: readonly ContestResult[]): OfficeRaces[] {
	return results.map(({ contest, entries }) => ({ contest, entries }))
}

/**
 * Whether a race id is a race of an election in civicAPI. The route of a race
 * asks it, so the route reads no race that the app does not show. The id of a
 * declared race names no race of civicAPI.
 */
export async function isKnownRace(election: Election, id: number): Promise<boolean> {
	const results = await electionResults(election)

	return results.some(
		({ contest, entries }) =>
			contest.declared === undefined && entries.some((entry) => entry.raceId === id),
	)
}

/**
 * The newest calls of the region-wide races, newest first. The national races
 * mark a winner but give no call time, so each called race is read for it. A
 * race without `called_at` is left out: its last update moves with each count,
 * so it does not tell when the race was called.
 *
 * @param results - The results of the contests of the election.
 * @param count - The most calls to give.
 */
export async function latestCalls(
	results: readonly ContestResult[],
	count: number,
): Promise<RaceCall[]> {
	const called = results
		.filter((result) => result.contest.depth === 'region')
		.flatMap((result) => result.entries)
		.filter((entry) => entry.called)

	const calls = await Promise.all(
		called.map(async (entry): Promise<RaceCall | null> => {
			const read = await race(entry.raceId)

			const winner = winningCandidate(read.candidates)

			if (winner === undefined || read.calledAt === null) return null

			return { entry, winner, at: read.calledAt.at }
		}),
	)

	return calls
		.filter((call): call is RaceCall => call !== null)
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
		.slice(0, count)
}

/** Every election of the registry with its status, in the order of the list, for the level pages. */
export async function listedElections(): Promise<ListedElection[]> {
	const listed = await Promise.all(
		ELECTIONS.map(async (election) => ({
			...election,
			status: electionStatus(await electionResults(election)),
		})),
	)

	return listed.sort(compareElections)
}
