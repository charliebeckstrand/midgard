import { getSession } from 'auth'
import type { NextRequest } from 'next/server'
import type { MatchQuery } from '../types'
import { MATCH_LIMIT } from '../utilities/catalog-query'
import { isId } from '../utilities/is-id'
import { getRecordTracks } from './catalog'
import { readSharedItem } from './collection'

function refuse(status: number, message: string): Response {
	return Response.json({ message }, { status })
}

/**
 * The answer with what `read` gives. A read that gives `null` is a `404`, and a
 * read that fails is a `503`, which the browser tries again.
 */
async function answer(read: () => Promise<unknown>): Promise<Response> {
	try {
		const data = await read()

		return data === null ? refuse(404, 'No such record.') : Response.json(data)
	} catch (error) {
		console.error(error)

		return refuse(503, 'MusicBrainz is busy.')
	}
}

/**
 * The answer of a route handler that reads the catalog. Only a signed-in user
 * gets one, so the app is no open proxy to MusicBrainz.
 */
export async function answerCatalog(read: () => Promise<unknown>): Promise<Response> {
	// The read of the session is not in `answer`, because the build stops there with
	// a rejection that Next must get.
	if ((await getSession()) === undefined) return refuse(401, 'Sign in to search.')

	return answer(read)
}

/** As {@link answerCatalog}, for a path that ends in the id of a release or an album. */
export async function answerCatalogItem(
	params: Promise<{ id: string }>,
	read: (id: string) => Promise<unknown>,
): Promise<Response> {
	const { id } = await params

	return answerCatalog(() => (isId(id) ? read(id) : Promise.resolve(null)))
}

/**
 * The answer with the tracks of a record of the user, which the query names by
 * its pressing (`release`), its album (`album`), or the two. With `background`,
 * no reader waits for the answer, so each other request goes first.
 */
export async function answerRecordTracks(request: NextRequest): Promise<Response> {
	const query = request.nextUrl.searchParams

	const releaseId = query.get('release') ?? undefined

	const releaseGroupId = query.get('album') ?? undefined

	const known = [releaseId, releaseGroupId].every((id) => id === undefined || isId(id))

	const priority = query.has('background') ? 'background' : 'reader'

	return answerCatalog(async () =>
		known ? getRecordTracks({ releaseId, releaseGroupId }, priority) : null,
	)
}

/**
 * The answer with the tracks of one record of a shared collection. Anyone gets
 * one. The collection names the release, and not the reader, so the path does
 * not open the rest of the catalog.
 */
export async function answerSharedTracks(
	params: Promise<{ id: string; recordId: string }>,
): Promise<Response> {
	const { id, recordId } = await params

	const record = await readSharedItem(id, recordId)

	return answer(async () => (record ? getRecordTracks(record) : null))
}

/** One record of a file, or `undefined` for a value that is not one. An id that is not in the form of MusicBrainz or Discogs is left out. */
function readMatchQuery(value: unknown): MatchQuery | undefined {
	const { title, artist, releaseId, discogsId } = Object(value) as Record<string, unknown>

	if (typeof title !== 'string' || typeof artist !== 'string') return undefined

	return {
		title,
		artist,
		releaseId: typeof releaseId === 'string' && isId(releaseId) ? releaseId : undefined,
		discogsId: Number.isSafeInteger(discogsId) ? Number(discogsId) : undefined,
	}
}

/** The records of a file that the browser sends, or `null` for a body that is not a list of up to {@link MATCH_LIMIT} of them. */
export function readMatchQueries(body: unknown): MatchQuery[] | null {
	if (!Array.isArray(body) || body.length > MATCH_LIMIT) return null

	const queries = body.flatMap((value) => readMatchQuery(value) ?? [])

	return queries.length === body.length ? queries : null
}
