import type { Priority } from './request-queue'
import { createRequestQueue } from './request-queue'

/** The API of MusicBrainz. It needs no key. */
const MUSICBRAINZ = 'https://musicbrainz.org/ws/2'

/** The name of the app and its address, which MusicBrainz asks each client to send. */
const USER_AGENT = 'Vinyl/1.0 ( https://vinyl.ivoryimage.dev )'

/** The most releases that MusicBrainz gives in one answer. */
export const SEARCH_LIMIT = 100

/** The time that a request can take, with its body. A search of 100 releases is large, and the reader sees no news of a request until it ends. */
const TIMEOUT_MS = 10_000

/** How many times a request to a busy MusicBrainz starts. The browser goes on after that, because it can tell the reader. */
const TRIES = 3

/** MusicBrainz takes one request each second from one address. */
const nextTurn = createRequestQueue(1100)

/**
 * Asks MusicBrainz for one resource, and gives `null` for one that does not exist.
 * MusicBrainz answers `503` when it is busy, also to a client that keeps to
 * its limit, so the request then waits for another turn.
 */
export async function askMusicBrainz(
	resource: string,
	search: string[][],
	priority: Priority = 'reader',
): Promise<Response | null> {
	const url = `${MUSICBRAINZ}/${resource}?${new URLSearchParams(search)}`

	for (let attempt = 1; ; attempt += 1) {
		await nextTurn(priority)

		const response = await fetch(url, {
			headers: { 'user-agent': USER_AGENT },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})

		if (response.ok) return response

		if (response.status === 404) return null

		if (response.status !== 503 || attempt === TRIES) {
			throw new Error(`MusicBrainz answered ${response.status}.`)
		}
	}
}

/** The answer of {@link askMusicBrainz} as JSON. A list in `search` gives its name once for each value. */
export async function readMusicBrainz(
	resource: string,
	search: Record<string, string | string[]>,
	priority?: Priority,
): Promise<unknown> {
	const pairs = Object.entries(search).flatMap(([name, value]) =>
		[value].flat().map((one) => [name, one]),
	)

	const response = await askMusicBrainz(resource, [['fmt', 'json'], ...pairs], priority)

	return response === null ? null : response.json()
}
