import { notFound } from 'next/navigation'
import { ImageResponse } from 'next/og'
import { regionRows } from '../components/national-map'
import type { PreviewPictureProps } from '../components/preview-picture'
import { PreviewPicture } from '../components/preview-picture'
import { SPLIT } from '../elections/parties'
import type { Region } from '../elections/regions'
import { findRegionById } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { delegations, subregionWinner } from '../utilities/results'
import { PREVIEW_SIZE } from './preview'
import { officeSubregions, regionOffices } from './region'
import { contestResult, electionResults } from './results'
import { countryPaths, subregionPaths } from './shape-paths'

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

	return officeImage(election, contest)
}

/** The picture of an office of an election: the winner of each region. */
export async function officeImage(election: Election, contest: Contest): Promise<Response> {
	const { entries } = await contestResult(election.country, contest)

	const byRegion = contest.depth === 'district' ? delegations(entries) : null

	const winners = regionRows(entries, byRegion).map(({ id, winner }): [string, string | null] => {
		const seats = byRegion?.get(findRegionById(election.country, id)?.key ?? '')

		// The Winner map calls a tie of the called seats a split, also while a seat
		// is not called. That tie can still break, so the picture shows no result.
		const open = seats !== undefined && seats.called < seats.total

		return [id, winner === SPLIT && open ? null : winner]
	})

	return drawMap({
		country: election.country,
		shapes: countryPaths(election.country),
		winners: new Map(winners),
	})
}

/**
 * The picture of a region in an election: its subregions in one gray, because
 * its offices have different results. A region with no race gives a 404.
 */
export async function regionImage(election: Election, region: Region): Promise<Response> {
	const results = await electionResults(election)

	const raced = results.some((result) =>
		result.entries.some((entry) => entry.region.key === region.key),
	)

	if (!raced) notFound()

	return grayRegion(region)
}

/** A gray preview needs the outlines alone, even for a state with many districts. */
function grayRegion(region: Region): ImageResponse {
	const shapes = subregionPaths(region)

	return drawMap({
		country: region.country,
		shapes,
		winners: new Map([...shapes.paths.keys()].map((id) => [id, null])),
	})
}

/**
 * The picture of an office in a region: the leader of each subregion. The
 * subregions take a color only once each race is called. An office with no race
 * in the region gives a 404.
 */
export async function regionOfficeImage(
	election: Election,
	contest: Contest,
	region: Region,
): Promise<Response> {
	const [office] = regionOffices([await contestResult(election.country, contest)], region)

	if (office === undefined) notFound()

	const called = office.entries.every((entry) => entry.called)

	if (!called) return grayRegion(region)

	const subregions = await officeSubregions(office)

	return drawMap({
		country: election.country,
		shapes: subregionPaths(region),
		winners: new Map(
			subregions.map((subregion) => [subregion.id, subregionWinner(region.country, subregion)]),
		),
	})
}
