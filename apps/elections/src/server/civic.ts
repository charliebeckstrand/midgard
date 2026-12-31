/** A failed read of civicAPI, raised after the cache returns the failure. */
export class CivicUnavailable extends Error {
	readonly name = 'CivicUnavailable'
}

/** An optional read can omit an unavailable race. Invalid data and other errors still throw. */
export async function optionalRead<T>(read: Promise<T>): Promise<T | null> {
	try {
		return await read
	} catch (error) {
		if (error instanceof CivicUnavailable) return null

		throw error
	}
}

/** The API of civicAPI. It is free, needs no key, and asks for attribution. */
const CIVIC_API = 'https://civicapi.org/api/v2'

/** The client that the requests name, so the operator of civicAPI can tell who reads it. */
const USER_AGENT = 'midgard-elections (+https://github.com/charliebeckstrand/midgard)'

/**
 * The time that a read of civicAPI can take, with its body. A prerender gives a
 * cache fill 54 s (90% of the 60 s `staticPageGenerationTimeout`), so a late
 * answer must fail before that limit, or the build fails.
 */
const CIVIC_TIMEOUT = 15_000

/** A read of civicAPI: the answer, or the message of a failure. A failure is no answer, a late answer, an answer that is not OK, or a body that breaks off. */
export type CivicRead = { ok: true; raw: unknown } | { ok: false; message: string }

/**
 * Reads one race of civicAPI, `race/{id}`. The server of the app is the only
 * reader of civicAPI. A failure is a value, so that the cache of the race can
 * give it a short life (`src/server/races.ts`).
 */
export function fetchRace(id: number): Promise<CivicRead> {
	return fetchCivic(String(id), `race ${id}`)
}

/** One search for all US offices. Ask for the maximum number of matches. */
export function fetchSpecialElections(date: string): Promise<CivicRead> {
	const params = new URLSearchParams({
		startDate: date,
		endDate: date,
		query: 'Special',
		country: 'US',
		limit: '50000',
	})

	return fetchCivic(`search?${params}`, `special elections on ${date}`)
}

/** Search all offices together. A runoff can be in the next calendar year. */
export function fetchRunoffs(
	country: string,
	startDate: string,
	endDate: string,
): Promise<CivicRead> {
	const params = new URLSearchParams({
		startDate,
		endDate,
		query: 'Runoff',
		country: country.toUpperCase(),
		limit: '50000',
	})

	return fetchCivic(`search?${params}`, `runoffs in ${country} from ${startDate}`)
}

async function fetchCivic(path: string, subject: string): Promise<CivicRead> {
	let response: Response

	// The signal also stops the read of the body.
	try {
		response = await fetch(`${CIVIC_API}/race/${path}`, {
			headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
			signal: AbortSignal.timeout(CIVIC_TIMEOUT),
		})
	} catch (error) {
		return { ok: false, message: `civicAPI did not answer for ${subject} (${readCause(error)}).` }
	}

	if (!response.ok) {
		// Stop the body without a wait. A failure to cancel must not hide the HTTP status.
		void response.body?.cancel().catch(() => undefined)

		return { ok: false, message: `civicAPI answered ${response.status} for ${subject}.` }
	}

	let body: string

	// A body that breaks off is no answer. A whole body that is not JSON throws.
	try {
		body = await response.text()
	} catch (error) {
		return {
			ok: false,
			message: `civicAPI broke off the answer for ${subject} (${readCause(error)}).`,
		}
	}

	try {
		return { ok: true, raw: JSON.parse(body) }
	} catch (cause) {
		throw new SyntaxError(`civicAPI returned invalid JSON for ${subject}.`, { cause })
	}
}

/**
 * Gives the cause of a failed read as text. A network failure of `fetch` is a
 * `TypeError` "fetch failed" that holds the real cause, such as `ECONNREFUSED`.
 * When the host has more than one address and each one fails, the cause is an
 * `AggregateError` with no message, so the text lists the error of each address.
 */
function readCause(error: unknown): string {
	const cause = error instanceof Error && error.cause !== undefined ? error.cause : error

	return cause instanceof AggregateError ? cause.errors.map(String).join(', ') : String(cause)
}
