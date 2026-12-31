import { findElection } from '@/elections/registry'
import type { ElectionParams } from '@/server/params'
import { electionResults, officeRaces } from '@/server/results'

type Context = { params: Promise<ElectionParams> }

/**
 * The races of each office of an election, for the search of a level page. That
 * search holds every election, and the races of all of them are too large for
 * a page: Messages shows no link preview for a page over 1 MB. Thus the browser
 * asks for the races of each election here on the first nonblank search query.
 */
export async function GET(request: Request, { params }: Context) {
	const { year, country, election: slug } = await params

	const election = findElection(year, country, slug)

	request.signal.throwIfAborted()

	if (election === undefined) return Response.json({ message: 'Unknown election' }, { status: 404 })

	const results = await electionResults(election)

	request.signal.throwIfAborted()

	return Response.json(officeRaces(results))
}
