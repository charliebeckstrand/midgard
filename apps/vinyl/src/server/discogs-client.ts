import { APP_ORIGIN } from '../utilities/app-origin'
import type { Credential } from './account'
import { inProcess } from './in-process'
import type { Priority, RequestWindow } from './request-window'
import { createRequestWindow } from './request-window'

export const DISCOGS = 'https://api.discogs.com'

/** The name of the app and its address, which Discogs asks each client to send. */
export const USER_AGENT = `Vinyl/1.0 +${APP_ORIGIN}`

/** The time that a request can take, with its body, in milliseconds. Discogs answers in less than a second, so a longer wait is an outage. */
export const TIMEOUT_MS = 10_000

/** How many times a request that Discogs refuses for its limit starts. The window below holds the limit, so more tries mean that another client uses it up. */
const TRIES = 3

/** The time that Discogs counts requests in, in milliseconds. */
const MINUTE = 60_000

/** The requests of a minute that an edit of many records leaves free. A reader can then open the page and some records while it runs. */
const READER_TURNS = 10

/** The queue of each pool of requests. */
const windows = inProcess('windows', () => new Map<string, RequestWindow>())

/** The queue of a credential. Discogs takes 60 requests in a minute with each one. The rest is for another client with the same credential, such as a local server. */
function windowFor({ pool }: Credential): RequestWindow {
	const held = windows.get(pool)

	if (held) return held

	// Anyone can send a token to the sign-in, so the queues that nobody uses must go.
	for (const [name, one] of windows) {
		if (one.isIdle()) windows.delete(name)
	}

	const made = createRequestWindow(50, MINUTE, READER_TURNS)

	windows.set(pool, made)

	return made
}

/** The requests of a minute that the reads ahead of a reader leave free: half of them. */
const FREE_TURNS = 25

/** Whether Discogs can answer a read that no reader asked for yet, and still have room for the readers. */
export function canReadAhead(credential: Credential): boolean {
	return windowFor(credential).hasTurns(FREE_TURNS)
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
	credential: Credential,
	path: string,
	{ method = 'GET', search, body, priority = 'reader', signal }: DiscogsRequest = {},
): Promise<unknown> {
	const url = `${DISCOGS}/${path}${search ? `?${new URLSearchParams(search)}` : ''}`

	for (let attempt = 1; ; attempt += 1) {
		await windowFor(credential).nextTurn(priority, signal)

		// OAuth signs each request apart, also one that it repeats.
		const authorization = credential.authorize()

		const response = await fetch(url, {
			method,
			headers: {
				'user-agent': USER_AGENT,
				...(authorization && { authorization }),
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
