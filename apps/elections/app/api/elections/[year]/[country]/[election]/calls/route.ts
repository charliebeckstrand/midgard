import { COUNTRIES } from '@/countries'
import { findElection } from '@/elections/registry'
import type { ElectionParams } from '@/server/params'
import { electionResults, latestCalls } from '@/server/results'
import { electionStatus } from '@/utilities/levels'

type Context = { params: Promise<ElectionParams> }

/** Only the visible overview of a live election needs the newest calls. */
export async function GET(request: Request, { params }: Context) {
	const { year, country, election: slug } = await params

	const election = findElection(year, country, slug)

	if (election === undefined || !COUNTRIES[election.country].times)
		return Response.json({ message: 'Unknown election or no call times' }, { status: 404 })

	request.signal.throwIfAborted()

	const results = await electionResults(election)

	// The count can end between the page and its request for calls.
	if (electionStatus(results) !== 'live') return Response.json(null)

	return Response.json(await latestCalls(results, 5, request.signal))
}
