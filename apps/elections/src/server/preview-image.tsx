import { notFound } from 'next/navigation'
import { ImageResponse } from 'next/og'
import type { ReactElement } from 'react'
import { stateRows } from '../components/national-map'
import {
	ElectionPicture,
	NATION_MAP_WIDTH,
	OfficePicture,
	RacePicture,
	STATE_MAP_WIDTH,
	StatePicture,
} from '../components/preview-picture'
import type { Contest, Election } from '../elections/registry'
import type { UsState } from '../elections/us-states'
import { stateOfFips } from '../elections/us-states'
import { delegationSeats, scopeName } from '../utilities/preview'
import { delegation } from '../utilities/race-math'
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

/** Draws the picture of a preview as a PNG. */
function drawPicture(picture: ReactElement): ImageResponse {
	return new ImageResponse(picture, {
		...PREVIEW_SIZE,
		headers: { 'Cache-Control': `public, max-age=${MAX_AGE}` },
	})
}

/** The picture of an election: the seats of its chambers. */
export async function electionImage(election: Election): Promise<Response> {
	return drawPicture(
		<ElectionPicture election={election} results={await electionResults(election)} />,
	)
}

/** The picture of an office of an election: its seats, and the winner of each state. */
export async function officeImage(contest: Contest): Promise<Response> {
	const { national, entries } = await contestResult(contest)

	const byState = contest.depth === 'district' ? delegations(entries) : null

	const winners = stateRows(entries, byState).map(({ fips, winner }): [string, string | null] => {
		const state = byState?.get(stateOfFips(fips)?.key ?? '')

		// The Winner map calls a tie of the called seats a split, also while a seat
		// is not called. That tie can still break, so the picture shows no result.
		const open = state !== undefined && state.called < state.total

		return [fips, winner === 'Split' && open ? null : winner]
	})

	return drawPicture(
		<OfficePicture
			title={contest.plural}
			parties={national.parties}
			shapes={statePaths()}
			winners={new Map(winners)}
			mapWidth={NATION_MAP_WIDTH}
		/>,
	)
}

/** The picture of a state in an election: the result of each office. A state with no race gives a 404. */
export async function stateImage(election: Election, state: UsState): Promise<Response> {
	const all = await electionResults(election)

	const results = all.filter((result) =>
		result.entries.some((entry) => entry.state.key === state.key),
	)

	if (results.length === 0) notFound()

	return drawPicture(
		<StatePicture state={state} results={results} shapes={countyPaths(state.fips)} />,
	)
}

/**
 * The picture of an office in a state, with the leader of each county. It shows
 * the two leaders of its one race, or the seats of its districts. The counties take a
 * color only once each race is called. An office with no race in the state
 * gives a 404.
 */
export async function stateOfficeImage(contest: Contest, state: UsState): Promise<Response> {
	const result = await contestResult(contest)

	const [office] = await stateOffices([result], state)

	const [only, ...others] = office?.entries ?? []

	if (office === undefined || only === undefined) notFound()

	const called = office.entries.every((entry) => entry.called)

	const picture = {
		title: scopeName({ state, contest, district: null }) ?? state.name,
		shapes: countyPaths(state.fips),
		winners: new Map(
			office.counties.map((county) => [county.fips, called ? countyWinner(county) : null]),
		),
	}

	if (others.length === 0) return drawPicture(<RacePicture {...picture} entry={only} />)

	return drawPicture(
		<OfficePicture
			{...picture}
			parties={delegationSeats(
				delegation(office.entries.map((entry) => entry.candidates)),
				result.national.parties,
			)}
			mapWidth={STATE_MAP_WIDTH}
		/>,
	)
}
