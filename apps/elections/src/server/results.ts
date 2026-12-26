import type { Contest, Election } from '../elections/registry'
import { ELECTIONS } from '../elections/registry'
import type { NationalRace } from '../types'
import { compareElections, electionStatus } from '../utilities/levels'
import { winningCandidate } from '../utilities/race-math'
import type { ElectionRaces } from '../utilities/race-search'
import type { OfficeRaces, RaceCall, RaceEntry } from '../utilities/results'
import { readEntries } from '../utilities/results'
import { nationalRace, race } from './races'

/** The results of one contest: its national race and the race of each region. */
export type ContestResult = {
	contest: Contest
	national: NationalRace
	entries: RaceEntry[]
}

/** The results of one contest of an election. */
export async function contestResult(country: string, contest: Contest): Promise<ContestResult> {
	const national = await nationalRace(contest.aggregate, contest.runoffs, contest.runoff)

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
 * Whether a race id is a race of an election of the registry.
 * The route of a race asks it, so the route reads no race that the app does not show.
 * An election that does not read hides no race of another election. It throws
 * only for a race that no other election has, because the answer is not known.
 */
export async function isKnownRace(id: number): Promise<boolean> {
	const reads = await Promise.allSettled(ELECTIONS.map(electionResults))

	const results = reads.flatMap((read) => (read.status === 'fulfilled' ? read.value : []))

	if (results.some((result) => result.entries.some((entry) => entry.raceId === id))) return true

	const failed = reads.find((read) => read.status === 'rejected')

	if (failed !== undefined) throw failed.reason

	return false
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

/**
 * Every election of the registry with its status and the races of each office,
 * in the order of the list. The level pages list and search it.
 */
export async function listedElections(): Promise<ElectionRaces[]> {
	const listed = await Promise.all(
		ELECTIONS.map(async (election): Promise<ElectionRaces> => {
			const results = await electionResults(election)

			return {
				election: { ...election, status: electionStatus(results) },
				races: officeRaces(results),
			}
		}),
	)

	return listed.sort((a, b) => compareElections(a.election, b.election))
}
