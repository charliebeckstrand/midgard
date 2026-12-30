import { findRegion } from '@/elections/regions'
import { findElection } from '@/elections/registry'
import type { ElectionParams } from '@/server/params'
import { electionResults } from '@/server/results'
import { subregionResults } from '@/server/subregion-results'
import { readResult, resultHeaders } from '@/utilities/result-read'

type Context = { params: Promise<ElectionParams & { region: string; subregion: string }> }

/**
 * The results of an election in one subregion, such as each race of a county,
 * for its overview in the Drawer. The national results do not give them, so the
 * browser asks for them here when the Drawer opens on the subregion.
 */
export async function GET(request: Request, { params }: Context) {
	const { year, country, election: slug, region: key, subregion } = await params

	const election = findElection(year, country, slug)

	const region = election && findRegion(election.country, key)

	const read = await readResult(async () =>
		election === undefined || region === undefined
			? null
			: subregionResults(() => electionResults(election), region, subregion, request.signal),
	)

	const headers = resultHeaders(read)

	return read.data === null
		? Response.json({ message: 'Unknown region' }, { status: 404, headers })
		: Response.json(read.data, { headers })
}
