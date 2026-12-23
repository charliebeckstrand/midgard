/**
 * The error of a request that the gateway answered with a status that is not
 * OK. `status` holds that status.
 *
 * @remarks
 * The query client of `AppProviders` reads `status`: a `401` means that the
 * session ended, so the page goes to `/login`.
 */
export class RequestError extends Error {
	readonly status: number

	constructor(message: string, status: number) {
		super(message)

		this.name = 'RequestError'

		this.status = status
	}
}

/** Shown when the answer has no message, such as the error page of a proxy in an outage. */
const SERVER_PROBLEM = 'The server had a problem. Try again soon.'

/** Shown when no answer comes, such as with no connection. */
const NO_ANSWER = 'The server did not answer. Check your connection and try again.'

// `fetch` rejects with a `TypeError` whose words come from the browser, such as
// "Failed to fetch". The error stays a `TypeError`, so a caller can still know it.
// An abort is no `TypeError`, and it passes.
function nameNoAnswer(error: unknown): never {
	throw error instanceof TypeError ? new TypeError(NO_ANSWER, { cause: error }) : error
}

/**
 * Resolves to the `data` of an OK result, and throws a {@link RequestError}
 * for any other status.
 *
 * @remarks
 * A query or a mutation reads a thrown error as a failure. The error holds the
 * message of the gateway, such as "Sign in again to change how you sign in", so
 * that the page can show it. An answer with no message, and a request with no
 * answer, get plain words, never an address or the words of the browser. The
 * clients of the gateway and of Mimir both resolve through this function.
 */
export async function unwrap<Data>(
	result: Promise<{ data?: Data; error?: { message?: string } | string; response: Response }>,
): Promise<Data> {
	const { data, error, response } = await result.catch(nameNoAnswer)

	if (!response.ok) {
		const message = typeof error === 'object' ? error?.message : undefined

		throw new RequestError(message || SERVER_PROBLEM, response.status)
	}

	// An OK status without a body, such as a `204`, has no `data`.
	return data as Data
}
