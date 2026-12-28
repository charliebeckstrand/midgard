import { matchRecords } from '@/server/catalog-matches'
import { answerCatalog, readMatchQueries } from '@/server/catalog-route'

/** What the catalog tells of each record of a file, in the order of the body (see `readMatchQueries`). */
export async function POST(request: Request) {
	const queries = readMatchQueries(await request.json().catch(() => undefined))

	return answerCatalog(() => (queries === null ? Promise.resolve(null) : matchRecords(queries)))
}
