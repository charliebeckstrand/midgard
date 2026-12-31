import { findElection } from '@/elections/registry'
import type { ElectionParams } from '@/server/params'
import { race } from '@/server/races'
import { isKnownRace } from '@/server/results'
import { readResult, resultHeaders } from '@/utilities/result-read'

type Context = { params: Promise<ElectionParams & { id: string }> }

/**
 * One race of an election with its subregions, for the Drawer. The national
 * results give each race but not its subregions, so the browser asks for them
 * here when the Drawer opens on a race. The race reader caches each race.
 */
export async function GET(request: Request, { params }: Context) {
	const { year, country, election: slug, id } = await params

	const election = findElection(year, country, slug)

	const raceId = Number(id)

	request.signal.throwIfAborted()

	if (
		election === undefined ||
		!/^\d+$/.test(id) ||
		!Number.isSafeInteger(raceId) ||
		raceId < 1 ||
		!(await isKnownRace(election, raceId))
	) {
		return Response.json({ message: 'Unknown race' }, { status: 404 })
	}

	request.signal.throwIfAborted()

	const read = await readResult(() => race(raceId))

	request.signal.throwIfAborted()

	return Response.json(read.data, { headers: resultHeaders(read) })
}
