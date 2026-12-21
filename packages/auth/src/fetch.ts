import { cookies, headers } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'
import type { Client } from 'openapi-fetch'
import createClient from 'openapi-fetch'
import { BIFROST_URL, appSigningKey } from './env'
import type { components, paths } from './openapi'
import { signRequest } from './sign-request'

/**
 * The routes of the gateway, with their parameters, bodies, and responses.
 *
 * @remarks
 * `openapi.d.ts` holds the types, and `pnpm --filter auth openapi` generates
 * them from the spec that the gateway commits.
 */
export type Paths = paths

/** A named schema of the gateway, such as `Schema<'Passkey'>`. */
export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name]

/**
 * A typed client of the gateway for the paths type `P`, which {@link createGatewayClient} makes.
 *
 * @remarks
 * An app names its client with this type, because an app does not depend on
 * `openapi-fetch`.
 */
export type GatewayClient<P extends {}> = Client<P>

// The path of `BIFROST_URL`, such as `/gateway`, or empty. The gateway serves the
// path after it, so the signature leaves it out.
const gatewayPath = new URL(BIFROST_URL).pathname.replace(/\/$/, '')

/**
 * Makes a typed client of the gateway on the server. It forwards the session cookies and the browser address of the request.
 *
 * @remarks
 * For Server Components and route handlers only, because `cookies()` and
 * `headers()` read the incoming request. The session travels in the `cookie`
 * header, so callers never hold a token or name the gateway origin
 * (CONVENTIONS.md §6.2). The address of the browser travels in `x-client-ip`,
 * and the client signs each request (see `signRequest`), so the gateway
 * rate-limits and bans by browser, not the app, and knows that an app sent it.
 *
 * A request has no `cache` option. With Cache Components, a fetch without a
 * `cache` option does not go into a cache, and it is dynamic. Do not give the
 * `Request` an `init` such as `{ cache: 'no-store' }`. Next merges that `init`
 * into the `Request`, and then it does not hold the fetch for the dynamic stage
 * of the render. The read then ends in the runtime stage, where the `Date.now()`
 * of the fetch is a prerender error.
 *
 * `P` is the paths type of a spec that the gateway serves. {@link bifrost} is
 * one. An app makes its own for a service that the gateway forwards to, such as
 * Mimir.
 *
 * A call such as `client.GET('/auth/session')` resolves to `{ data, error, response }`.
 * `data` is set when the status is OK, and `error` holds the body of any other status.
 */
export function createGatewayClient<P extends {}>(): GatewayClient<P> {
	return createClient<P>({
		baseUrl: BIFROST_URL,
		async fetch(request) {
			const [cookieStore, incoming] = await Promise.all([cookies(), headers()])

			request.headers.set('cookie', cookieStore.toString())

			const { pathname, search } = new URL(request.url)

			const path = `${pathname.slice(gatewayPath.length)}${search}`

			await signRequest(
				request.headers,
				incoming,
				{ method: request.method, path },
				appSigningKey(),
			)

			return fetch(request)
		},
	})
}

/** The typed client of the gateway on the server (see {@link createGatewayClient}). */
export const bifrost = createGatewayClient<Paths>()

/**
 * A typed client of the gateway on the server that sends no cookies.
 *
 * @internal
 * @remarks
 * For the public reads of the gateway, such as the sign-in providers. It reads
 * no request data, so a `"use cache"` function can call it. It does not sign a
 * request, because `next build` calls it with no key. The gateway answers its
 * two reads, `GET /auth/oauth/providers` and `GET /auth/register/options`, with
 * no signature.
 */
export const publicBifrost = createClient<Paths>({
	baseUrl: BIFROST_URL,
	// The client reads the global `fetch` at each call, not when it is made.
	fetch: (request) => fetch(request),
})

/**
 * A gateway read that failed: a status the caller does not expect, or no answer.
 *
 * @remarks
 * {@link requireGateway} throws it. A page lets it reach the error page of the
 * app, and a route handler answers `503`.
 */
export class GatewayError extends Error {
	constructor(path: string, options?: ErrorOptions) {
		super(`auth: GET ${path} failed`, options)

		this.name = 'GatewayError'
	}
}

/** Options for {@link requireGateway}. */
type RequireGatewayOptions = {
	/** The failed statuses that mean that the data does not exist, such as `401` or `404`. */
	absent?: number[]
}

/**
 * Resolves to the `data` of one gateway read, or `undefined` for a status in
 * `absent`. Any other failure throws a {@link GatewayError}.
 *
 * @remarks
 * Use it where an empty answer would say something false, such as "no second
 * factor" or "no users". Use {@link readGateway} where a failure can fall back
 * to a default. The control-flow errors of Next, such as the dynamic-usage
 * signal of a prerender, propagate.
 *
 * @param path - The gateway path, for the error.
 * @param read - The read, such as `() => bifrost.GET('/auth/mfa')`.
 * @param options - The failed statuses that mean that the data does not exist.
 * @returns The `data` of an OK status, or `undefined` for a status in `absent`.
 */
export async function requireGateway<Data>(
	path: string,
	read: () => Promise<{ data?: Data; response: Response }>,
	{ absent = [] }: RequireGatewayOptions = {},
): Promise<Data | undefined> {
	let answer: { data?: Data; response: Response }

	try {
		answer = await read()
	} catch (error) {
		unstable_rethrow(error)

		throw new GatewayError(path, { cause: error })
	}

	if (answer.data) return answer.data

	if (absent.includes(answer.response.status)) return undefined

	throw new GatewayError(path, { cause: `status ${answer.response.status}` })
}

/**
 * Resolves to the `data` of one gateway read, or `undefined` when the gateway
 * refuses or does not answer.
 *
 * @internal
 * @remarks
 * Each failure goes to the log. The control-flow errors of Next, such as the
 * dynamic-usage signal of a prerender, propagate.
 *
 * @param path - The gateway path, for the log.
 * @param read - The read, such as `() => bifrost.GET('/auth/session')`.
 * @returns The `data` of an OK status, or `undefined` on a failure.
 */
export async function readGateway<Data>(
	path: string,
	read: () => Promise<{ data?: Data; response: Response }>,
): Promise<Data | undefined> {
	try {
		const { data, response } = await read()

		if (data) return data

		console.error(`auth: GET ${path} failed (${response.status})`)
	} catch (error) {
		// A prerender reads the request, and Next throws to mark the route dynamic. Let it through.
		unstable_rethrow(error)

		console.error(`auth: GET ${path} threw`, error)
	}

	return undefined
}
