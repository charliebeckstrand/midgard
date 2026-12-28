import { getSession } from 'auth'
import type { MatchQuery } from '../types'
import { MATCH_LIMIT } from '../utilities/catalog-query'

/** The id of a release or an album in MusicBrainz. */
const ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/

function refuse(status: number, message: string): Response {
	return Response.json({ message }, { status })
}

/**
 * The answer of a route handler that reads the catalog. Only a signed-in user
 * gets one, so the app is no open proxy to MusicBrainz. A read that gives
 * `null` is a `404`, and a read that fails is a `503`, which the browser tries
 * again.
 */
export async function answerCatalog(read: () => Promise<unknown>): Promise<Response> {
	// The read of the session is outside the `try`, because the build stops there with
	// a rejection that Next must get.
	if ((await getSession()) === undefined) return refuse(401, 'Sign in to search.')

	try {
		const data = await read()

		return data === null ? refuse(404, 'No such record.') : Response.json(data)
	} catch (error) {
		console.error(error)

		return refuse(503, 'MusicBrainz is busy.')
	}
}

/** As {@link answerCatalog}, for a path that ends in the id of a release or an album. */
export async function answerCatalogItem(
	params: Promise<{ id: string }>,
	read: (id: string) => Promise<unknown>,
): Promise<Response> {
	const { id } = await params

	return answerCatalog(() => (ID.test(id) ? read(id) : Promise.resolve(null)))
}

/** One record of a file, or `undefined` for a value that is not one. An id that is not in the form of MusicBrainz or Discogs is left out. */
function readMatchQuery(value: unknown): MatchQuery | undefined {
	const { title, artist, releaseId, discogsId } = Object(value) as Record<string, unknown>

	if (typeof title !== 'string' || typeof artist !== 'string') return undefined

	return {
		title,
		artist,
		releaseId: typeof releaseId === 'string' && ID.test(releaseId) ? releaseId : undefined,
		discogsId: Number.isSafeInteger(discogsId) ? Number(discogsId) : undefined,
	}
}

/** The records of a file that the browser sends, or `null` for a body that is not a list of up to {@link MATCH_LIMIT} of them. */
export function readMatchQueries(body: unknown): MatchQuery[] | null {
	if (!Array.isArray(body) || body.length > MATCH_LIMIT) return null

	const queries = body.flatMap((value) => readMatchQuery(value) ?? [])

	return queries.length === body.length ? queries : null
}
