import type { Paths } from 'auth'
import type { Client } from 'openapi-fetch'
import createClient from 'openapi-fetch'
import { fetchWithSecondStep } from './second-step-request'

/**
 * The typed client of the gateway in the browser.
 *
 * @remarks
 * Each request goes to a same-origin `/auth/*` or `/api/*` path, which the
 * rewrites send to the gateway (CONVENTIONS.md §6.3). When the gateway asks for
 * the second step, the dialog of the app asks the user for it, and the request
 * goes again (see {@link fetchWithSecondStep}).
 *
 * A call such as `bifrost.GET('/auth/passkeys')` resolves to `{ data, error, response }`.
 * `data` is set when the status is OK, and `error` holds the body of any other status.
 */
export const bifrost: Client<Paths> = createClient<Paths>({ fetch: fetchWithSecondStep })
