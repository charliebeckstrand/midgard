import { notFound } from 'next/navigation'
import type { Region } from '../elections/regions'
import { findRegionBySlug, hasRegionPages } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'

/** The params of a route of an election. */
export type ElectionParams = { year: string; country: string; election: string }

/** The election that the params of a route name. A route that names none is not found. */
export async function readElection(params: Promise<ElectionParams>): Promise<Election> {
	const { year, country, election } = await params

	const found = findElection(year, country, election)

	if (found === undefined) notFound()

	return found
}

/** The params of a route under an election: an office, or a region. */
export type SectionParams = ElectionParams & { section: string }

/** The page that a section segment names: an office of the election, or a region. */
export type Section =
	| { election: Election; kind: 'office'; contest: Contest }
	| { election: Election; kind: 'region'; region: Region }

/**
 * The election and the section of the params of a route, such as the Senate in
 * `/2026/us/midterms/senate` or Georgia in `/2026/us/midterms/georgia`. A
 * segment that names no office and no region with a page is not found.
 */
export async function readSection(params: Promise<SectionParams>): Promise<Section> {
	const [election, { section }] = await Promise.all([readElection(params), params])

	const contest = findContest(election, section)

	if (contest !== undefined) return { election, kind: 'office', contest }

	const region = findRegionBySlug(election.country, section)

	if (region === undefined || !hasRegionPages(election.country)) notFound()

	return { election, kind: 'region', region }
}

/** The params of a route of an office in a region. */
export type RegionOfficeParams = SectionParams & { office: string }

/**
 * The election, the region, and the office of the params of a route. A section
 * that is no region, or an office that the election does not have, is not
 * found.
 */
export async function readRegionOffice(
	params: Promise<RegionOfficeParams>,
): Promise<{ election: Election; region: Region; contest: Contest }> {
	const [section, { office }] = await Promise.all([readSection(params), params])

	if (section.kind !== 'region') notFound()

	const contest = findContest(section.election, office)

	if (contest === undefined) notFound()

	return { election: section.election, region: section.region, contest }
}
