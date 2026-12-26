import { notFound } from 'next/navigation'
import { ImageResponse } from 'next/og'
import { stateRows } from '../components/national-map'
import type { PreviewPictureProps } from '../components/preview-picture'
import { PreviewPicture } from '../components/preview-picture'
import type { Contest, Election } from '../elections/registry'
import type { UsState } from '../elections/us-states'
import { stateOfFips } from '../elections/us-states'
import { countyWinner, delegations } from '../utilities/results'
import { PREVIEW_SIZE } from './preview'
import { contestResult, electionResults } from './results'
import { countyPaths, statePaths } from './shape-paths'
import { stateOffices } from './state'

/**
 * The time that a cache keeps a picture, in seconds. A called result changes
 * seldom, and a new call reaches the picture after this time.
 */
const MAX_AGE = 300

/** Draws the map of a preview as a PNG. */
function drawMap(map: PreviewPictureProps): ImageResponse {
	return new ImageResponse(<PreviewPicture {...map} />, {
		...PREVIEW_SIZE,
		headers: { 'Cache-Control': `public, max-age=${MAX_AGE}` },
	})
}

/**
 * The picture of an election: the map of the office with a race in each
 * district, such as the House, because it has a result for each state. An
 * election with no such office takes its first office.
 */
export async function electionImage(election: Election): Promise<Response> {
	const contest =
		election.contests.find(({ depth }) => depth === 'district') ?? election.contests[0]

	if (contest === undefined) notFound()

	return officeImage(contest)
}

/** The picture of an office of an election: the winner of each state. */
export async function officeImage(contest: Contest): Promise<Response> {
	const { entries } = await contestResult(contest)

	const byState = contest.depth === 'district' ? delegations(entries) : null

	const winners = stateRows(entries, byState).map(({ fips, winner }): [string, string | null] => {
		const state = byState?.get(stateOfFips(fips)?.key ?? '')

		// The Winner map calls a tie of the called seats a split, also while a seat
		// is not called. That tie can still break, so the picture shows no result.
		const open = state !== undefined && state.called < state.total

		return [fips, winner === 'Split' && open ? null : winner]
	})

	return drawMap({ shapes: statePaths(), winners: new Map(winners) })
}

/**
 * The picture of a state in an election: its counties in one gray, because its
 * offices have different results. A state with no race gives a 404.
 */
export async function stateImage(election: Election, state: UsState): Promise<Response> {
	const results = await electionResults(election)

	const raced = results.some((result) =>
		result.entries.some((entry) => entry.state.key === state.key),
	)

	if (!raced) notFound()

	const shapes = countyPaths(state.fips)

	return drawMap({ shapes, winners: new Map([...shapes.paths.keys()].map((fips) => [fips, null])) })
}

/**
 * The picture of an office in a state: the leader of each county. The counties
 * take a color only once each race is called. An office with no race in the
 * state gives a 404.
 */
export async function stateOfficeImage(contest: Contest, state: UsState): Promise<Response> {
	const [office] = await stateOffices([await contestResult(contest)], state)

	if (office === undefined) notFound()

	const called = office.entries.every((entry) => entry.called)

	return drawMap({
		shapes: countyPaths(state.fips),
		winners: new Map(
			office.counties.map((county) => [county.fips, called ? countyWinner(county) : null]),
		),
	})
}
