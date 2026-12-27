import { getSession } from 'auth'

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
