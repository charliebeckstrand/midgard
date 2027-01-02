import { discogsToken } from 'shared/env'
import { inProcess } from './in-process'
import type { Priority } from './request-window'
import { createRequestWindow } from './request-window'

const DISCOGS = 'https://api.discogs.com'

/** The name of the app and its address, which Discogs asks each client to send. */
const USER_AGENT = 'Vinyl/1.0 +https://vinyl.ivoryimage.dev'

/** The time that a request can take, with its body, in milliseconds. Discogs answers in less than a second, so a longer wait is an outage. */
const TIMEOUT_MS = 10_000

/** How many times a request that Discogs refuses for its limit starts. The window below holds the limit, so more tries mean that another client uses it up. */
const TRIES = 3

/** The time that Discogs counts requests in, in milliseconds. */
const MINUTE = 60_000

/** The requests of a minute that an edit of many records leaves free. A reader can then open the page and some records while it runs. */
const READER_TURNS = 10

/** Discogs takes 60 requests in a minute with a token. The rest is for another client with the same token, such as a local server. */
const { nextTurn, hasTurns } = inProcess('window', () =>
	createRequestWindow(50, MINUTE, READER_TURNS),
)

/** The requests of a minute that the reads ahead of a reader leave free: half of them. */
const FREE_TURNS = 25

/** Whether Discogs can answer a read that no reader asked for yet, and still have room for the readers. */
export function canReadAhead(): boolean {
	return hasTurns(FREE_TURNS)
}

/** One request to Discogs. */
export type DiscogsRequest = {
	method?: 'GET' | 'POST' | 'DELETE'
	search?: Record<string, string>
	body?: Record<string, unknown>
	/** `reader` by default. */
	priority?: Priority
	/** Stops a search while it waits for a turn or for the answer. */
	signal?: AbortSignal
}

/** An answer of Discogs that is not a success. */
export class DiscogsError extends Error {
	readonly status: number

	constructor(status: number) {
		super(`Discogs answered ${status}.`)

		this.name = 'DiscogsError'

		this.status = status
	}
}

/** Each attempt has its own time limit, which starts after the wait for a turn. */
function attemptSignal(signal?: AbortSignal): AbortSignal {
	signal?.throwIfAborted()

	const timeout = AbortSignal.timeout(TIMEOUT_MS)

	return signal ? AbortSignal.any([signal, timeout]) : timeout
}

/**
 * Asks Discogs for one resource, and gives its JSON. It gives `null` for an
 * answer with no content, and for a resource to read that does not exist. A write
 * to such a resource is an error, also a removal: a copy that is not in the
 * folder of its path can still be in another one.
 *
 * Discogs answers `429` over its limit and does nothing then, so the request
 * waits for another turn, also when it writes.
 */
export async function askDiscogs(
	path: string,
	{ method = 'GET', search, body, priority = 'reader', signal }: DiscogsRequest = {},
): Promise<unknown> {
	const token = discogsToken()

	const url = `${DISCOGS}/${path}${search ? `?${new URLSearchParams(search)}` : ''}`

	for (let attempt = 1; ; attempt += 1) {
		await nextTurn(priority, signal)

		const response = await fetch(url, {
			method,
			headers: {
				'user-agent': USER_AGENT,
				...(token && { authorization: `Discogs token=${token}` }),
				...(body && { 'content-type': 'application/json' }),
			},
			body: body && JSON.stringify(body),
			signal: attemptSignal(signal),
		})

		if (response.status === 204 || (response.status === 404 && method === 'GET')) return null

		if (response.ok) return response.json()

		if (response.status !== 429 || attempt === TRIES) throw new DiscogsError(response.status)
	}
}
