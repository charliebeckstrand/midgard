import { unwrap } from 'shared/auth'

/** The text for an answer with no message, such as that of a proxy before the app. */
const UNKNOWN = 'Something went wrong. Try again soon.'

async function toResult<T>(answer: Promise<Response>) {
	const response = await answer

	const body = response.status === 204 ? undefined : await response.json().catch(() => undefined)

	if (!response.ok) return { error: { message: body?.message ?? UNKNOWN }, response }

	return { data: body as T, response }
}

/** The JSON that a route handler of the app gives. An answer that is no success is a `RequestError`. */
export function readAnswer<T>(path: string, init?: RequestInit): Promise<T> {
	return unwrap(toResult<T>(fetch(path, init)))
}

/** Sends `body` to a route handler that changes the collection. */
export function sendChange<T = void>(
	method: 'POST' | 'PUT' | 'DELETE',
	path: string,
	body: Record<string, unknown> = {},
): Promise<T> {
	return readAnswer(`/api/collection/${path}`, {
		method,
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	})
}
