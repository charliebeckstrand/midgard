import { findRegion, hasRegionPages } from '@/elections/regions'
import { findContest, findElection } from '@/elections/registry'
import type { ElectionParams } from '@/server/params'
import { officeSubregions, regionOffices } from '@/server/region'
import { contestResult } from '@/server/results'
import { subregionRows } from '@/utilities/results'

type Context = { params: Promise<ElectionParams & { region: string; office: string }> }

/** The county rows of one office. Only race ids from the national result can reach civicAPI. */
export async function GET(request: Request, { params }: Context) {
	const { year, country, election: slug, region: key, office } = await params

	const election = findElection(year, country, slug)
	const region = election && findRegion(election.country, key)
	const contest = election && findContest(election, office)

	if (
		region === undefined ||
		!hasRegionPages(region.country) ||
		contest === undefined ||
		contest.declared !== undefined
	)
		return Response.json({ message: 'Unknown office or region' }, { status: 404 })

	request.signal.throwIfAborted()

	const [own] = regionOffices([await contestResult(region.country, contest)], region)

	if (own === undefined) return Response.json({ message: 'No race in region' }, { status: 404 })

	return Response.json(subregionRows(region.country, await officeSubregions(own, request.signal)))
}
