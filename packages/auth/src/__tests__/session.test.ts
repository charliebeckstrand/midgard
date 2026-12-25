import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BIFROST_URL } from '../env'
import { GatewayError } from '../fetch'
import { getFactors, getPendingSession, getSession, requireAdmin, requireSession } from '../session'
import { stubGateway } from './helpers/stub-gateway'

const { cookies, headers } = vi.hoisted(() => ({ cookies: vi.fn(), headers: vi.fn() }))

vi.mock('next/headers', () => ({ cookies, headers }))

const user = {
	id: 'u1',
	email: 'ada@example.com',
	is_active: true,
	is_verified: true,
	roles: ['user'],
	created_at: '2026-01-01T00:00:00Z',
	updated_at: '2026-01-01T00:00:00Z',
}

const session = {
	id: 's1',
	created_at: '2026-09-26T00:00:00Z',
	expires_at: '2026-10-26T00:00:00Z',
	two_step: false,
	pending: false,
	user,
}

// Stubs the cookie store of the request with a `cookie` header, such as `a=1; b=2`.
function cookieStore(header: string) {
	const names = header ? header.split('; ').map((pair) => pair.split('=')[0]) : []

	return { has: (name: string) => names.includes(name), toString: () => header }
}

// Next marks a redirect with the digest `NEXT_REDIRECT;<type>;<url>;<status>`.
async function readRedirect(call: Promise<unknown>): Promise<string | undefined> {
	const error = await call.catch((thrown: unknown) => thrown)

	const digest = (error as { digest?: string } | undefined)?.digest

	return digest?.startsWith('NEXT_REDIRECT') ? digest.split(';')[2] : undefined
}

beforeEach(() => {
	cookies.mockResolvedValue(cookieStore('__Host-session=abc'))

	headers.mockResolvedValue(new Headers())
})

describe('getSession', () => {
	it('returns the session with its user', async () => {
		const fetch = stubGateway(200, session)

		await expect(getSession()).resolves.toEqual(session)

		const [request] = fetch.mock.calls[0] ?? []

		expect(request?.url).toBe(`${BIFROST_URL}/auth/session`)

		expect(request?.headers.get('cookie')).toBe('__Host-session=abc')
	})

	// Next does not hold a `Request` with an `init` for the dynamic stage, so the
	// read ends in the runtime stage, and its `Date.now()` is a prerender error.
	it('sends the request without an init', async () => {
		const fetch = stubGateway(200, session)

		await getSession()

		expect(fetch.mock.calls[0]).toHaveLength(1)
	})

	// A guest page reads the session on each request. Without the cookie, the
	// gateway can only answer `401`, so the read does not go to it.
	it('returns undefined without the session cookie, and does not ask the gateway', async () => {
		cookies.mockResolvedValue(cookieStore('theme=dark'))

		const fetch = stubGateway(401)

		await expect(getSession()).resolves.toBeUndefined()

		expect(fetch).not.toHaveBeenCalled()
	})

	it('returns undefined for a 401, and does not log it', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		stubGateway(401)

		await expect(getSession()).resolves.toBeUndefined()

		expect(error).not.toHaveBeenCalled()
	})

	// An outage must not look like a signed-out user, whom the pages send to `/login`.
	it('throws a GatewayError for a failed status', async () => {
		stubGateway(500)

		await expect(getSession()).rejects.toBeInstanceOf(GatewayError)
	})

	it('throws a GatewayError for a thrown request', async () => {
		const cause = new Error('connection refused')

		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cause))

		await expect(getSession()).rejects.toMatchObject({ name: 'GatewayError', cause })
	})

	it('lets the dynamic-usage signal of a prerender through', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		const signal = Object.assign(new Error('Dynamic server usage'), {
			digest: 'DYNAMIC_SERVER_USAGE',
		})

		cookies.mockRejectedValue(signal)

		await expect(getSession()).rejects.toBe(signal)

		expect(error).not.toHaveBeenCalled()
	})
})

describe('a session that waits for its second step', () => {
	const waiting = { ...session, pending: true }

	it('is not the current session, and shows as the pending one', async () => {
		stubGateway(200, waiting)

		await expect(getSession()).resolves.toBeUndefined()

		await expect(getPendingSession()).resolves.toEqual(waiting)
	})

	it('goes to /login from a page of a signed-in user', async () => {
		stubGateway(200, waiting)

		expect(await readRedirect(requireSession())).toBe('/login')
	})

	it('gives the factors for the second step', async () => {
		const factors = { enabled: true, email: true, passkeys: 0, totp: false, recovery_codes: 0 }

		stubGateway(200, factors)

		await expect(getFactors()).resolves.toEqual(factors)
	})
})

describe('getPendingSession', () => {
	it('gives nothing for a session that does not wait', async () => {
		stubGateway(200, session)

		await expect(getPendingSession()).resolves.toBeUndefined()
	})
})

describe('requireSession', () => {
	it('returns the session of a user', async () => {
		stubGateway(200, session)

		await expect(requireSession()).resolves.toEqual(session)
	})

	it('redirects to /login without a session', async () => {
		stubGateway(401)

		expect(await readRedirect(requireSession())).toBe('/login')
	})

	it('names the page to open after the sign-in', async () => {
		stubGateway(401)

		expect(await readRedirect(requireSession('/account?tab=security'))).toBe(
			'/login?next=%2Faccount%3Ftab%3Dsecurity',
		)
	})
})

describe('requireAdmin', () => {
	it('returns the session of an admin that passed the second step', async () => {
		const admin = { ...session, two_step: true, user: { ...user, roles: ['user', 'admin'] } }

		stubGateway(200, admin)

		await expect(requireAdmin()).resolves.toEqual(admin)
	})

	it('redirects to /login without a session', async () => {
		stubGateway(401)

		expect(await readRedirect(requireAdmin())).toBe('/login')
	})

	it('redirects the session of a user to /account', async () => {
		stubGateway(200, session)

		expect(await readRedirect(requireAdmin())).toBe('/account')
	})

	it('redirects an admin session without the second step to /login', async () => {
		stubGateway(200, { ...session, user: { ...user, roles: ['user', 'admin'] } })

		expect(await readRedirect(requireAdmin())).toBe('/login')
	})
})
