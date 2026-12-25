import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	ensureRecentSignIn,
	ensureSecondStep,
	fetchWithSecondStep,
	secondFactorMethods,
	setSecondStepDialog,
} from '../auth/second-step-request'

const factors = { enabled: true, email: false, passkeys: 1, totp: false, recovery_codes: 0 }

// The routes of a session that did not pass the second step, for a user with `factors`.
const unpassed = {
	'/auth/session': () => Response.json({ two_step: false }),
	'/auth/mfa': () => Response.json(factors),
}

// Stubs the gateway: each path answers with the given status and body.
function stubGateway(routes: Record<string, () => Response>) {
	const fetch = vi.fn(
		async (request: Request) =>
			routes[new URL(request.url).pathname]?.() ?? new Response(null, { status: 404 }),
	)

	vi.stubGlobal('fetch', fetch)

	return fetch
}

const stepRequired = () => Response.json({ code: 'second_step_required' }, { status: 403 })

afterEach(() => {
	setSecondStepDialog(undefined)
})

describe('secondFactorMethods', () => {
	it.each([
		[{ enabled: false, email: false, passkeys: 0, totp: false, recovery_codes: 4 }, []],
		[{ enabled: true, email: true, passkeys: 0, totp: false, recovery_codes: 0 }, ['email']],
		[
			{ enabled: true, email: true, passkeys: 1, totp: false, recovery_codes: 3 },
			['email', 'passkey', 'recovery_code'],
		],
		[{ enabled: true, email: false, passkeys: 2, totp: false, recovery_codes: 0 }, ['passkey']],
		[
			{ enabled: true, email: false, passkeys: 1, totp: true, recovery_codes: 3 },
			['passkey', 'totp', 'recovery_code'],
		],
	])('offers %o as %o', (input, methods) => {
		expect(secondFactorMethods(input)).toEqual(methods)
	})
})

describe('ensureSecondStep', () => {
	it('passes a session that passed the second step, without the dialog', async () => {
		stubGateway({ '/auth/session': () => Response.json({ two_step: true }) })

		const open = vi.fn()

		setSecondStepDialog(open)

		await expect(ensureSecondStep()).resolves.toBe(true)

		expect(open).not.toHaveBeenCalled()
	})

	it('passes a user without a second factor, without the dialog', async () => {
		stubGateway({
			'/auth/session': () => Response.json({ two_step: false }),
			'/auth/mfa': () =>
				Response.json({
					enabled: false,
					email: false,
					passkeys: 0,
					totp: false,
					recovery_codes: 0,
				}),
		})

		const open = vi.fn()

		setSecondStepDialog(open)

		await expect(ensureSecondStep()).resolves.toBe(true)

		expect(open).not.toHaveBeenCalled()
	})

	it('opens the dialog one time for calls at the same time', async () => {
		stubGateway(unpassed)

		const open = vi.fn(async () => true)

		setSecondStepDialog(open)

		await expect(Promise.all([ensureSecondStep(), ensureSecondStep()])).resolves.toEqual([
			true,
			true,
		])

		expect(open).toHaveBeenCalledExactlyOnceWith({ kind: 'second-step', methods: ['passkey'] })
	})

	it('fails without a mounted dialog', async () => {
		stubGateway(unpassed)

		await expect(ensureSecondStep()).resolves.toBe(false)
	})
})

describe('fetchWithSecondStep', () => {
	it('sends the request again after the second step', async () => {
		let tries = 0

		const fetch = stubGateway({
			...unpassed,
			'/auth/passkeys': () =>
				++tries === 1 ? stepRequired() : new Response(null, { status: 204 }),
		})

		setSecondStepDialog(async () => true)

		const response = await fetchWithSecondStep(new Request('/auth/passkeys', { method: 'DELETE' }))

		expect(response.status).toBe(204)

		const [request] = fetch.mock.lastCall ?? []

		expect(request?.method).toBe('DELETE')

		expect(request?.url).toBe('http://localhost/auth/passkeys')
	})

	it('returns the first response when the user closes the dialog', async () => {
		stubGateway({
			...unpassed,
			'/auth/passkeys': stepRequired,
		})

		setSecondStepDialog(async () => false)

		const response = await fetchWithSecondStep(new Request('/auth/passkeys', { method: 'DELETE' }))

		expect(response.status).toBe(403)

		expect(await response.json()).toEqual({ code: 'second_step_required' })
	})

	it('returns the first response when the check fails', async () => {
		stubGateway({
			...unpassed,
			'/auth/passkeys': stepRequired,
		})

		// As when the chunk of the dialog does not load.
		setSecondStepDialog(async () => {
			throw new Error('Failed to load the chunk')
		})

		const response = await fetchWithSecondStep(new Request('/auth/passkeys', { method: 'DELETE' }))

		expect(response.status).toBe(403)
	})

	it('returns another 403 as it is', async () => {
		const fetch = stubGateway({
			'/auth/passkeys': () => Response.json({ message: 'Sign in again' }, { status: 403 }),
		})

		const response = await fetchWithSecondStep(new Request('/auth/passkeys', { method: 'DELETE' }))

		expect(response.status).toBe(403)

		expect(fetch).toHaveBeenCalledTimes(1)
	})
})

const signInAgain = () => Response.json({ code: 'sign_in_again' }, { status: 403 })

// The routes that say how the user can confirm a sign-in.
const account = {
	'/auth/account': () => Response.json({ user: { email: 'a@example.com' }, has_password: true }),
	'/auth/mfa': () => Response.json(factors),
}

describe('a change that needs a recent sign-in', () => {
	it('asks for the password or a passkey, and sends the request again', async () => {
		const answers = [signInAgain(), new Response(null, { status: 204 })]

		stubGateway({ ...account, '/auth/passkeys': () => answers.shift() as Response })

		const open = vi.fn(async () => true)

		setSecondStepDialog(open)

		const response = await fetchWithSecondStep(new Request('http://localhost/auth/passkeys'))

		expect(response.status).toBe(204)

		expect(open).toHaveBeenCalledExactlyOnceWith({
			kind: 'sign-in',
			email: 'a@example.com',
			password: true,
			passkey: true,
		})
	})

	it('asks for the second step and then for the sign-in, each one time', async () => {
		const answers = [stepRequired(), signInAgain(), signInAgain()]

		stubGateway({
			...unpassed,
			...account,
			'/auth/passkeys': () => answers.shift() as Response,
		})

		const open = vi.fn(async () => true)

		setSecondStepDialog(open)

		const response = await fetchWithSecondStep(new Request('http://localhost/auth/passkeys'))

		expect(response.status).toBe(403)

		expect(open.mock.calls).toMatchObject([[{ kind: 'second-step' }], [{ kind: 'sign-in' }]])
	})
})

describe('ensureRecentSignIn', () => {
	// The clock of the gateway, which is a year ahead of the clock of the device.
	const now = Date.now() + 365 * 86_400_000

	const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString()

	it.each([
		['a sign-in', { created_at: minutesAgo(2), confirmed_at: null }, 0],
		['a confirmation', { created_at: minutesAgo(90), confirmed_at: minutesAgo(2) }, 0],
		['an old confirmation', { created_at: minutesAgo(90), confirmed_at: minutesAgo(12) }, 1],
		['an old sign-in', { created_at: minutesAgo(12), confirmed_at: null }, 1],
	])('counts from %s, by the clock of the gateway', async (_, session, asks) => {
		stubGateway({
			...account,
			'/auth/session': () =>
				Response.json(session, { headers: { date: new Date(now).toUTCString() } }),
		})

		const open = vi.fn(async () => true)

		setSecondStepDialog(open)

		await expect(ensureRecentSignIn()).resolves.toBe(true)

		expect(open).toHaveBeenCalledTimes(asks)
	})

	it('resolves to false with no session', async () => {
		stubGateway({})

		await expect(ensureRecentSignIn()).resolves.toBe(false)
	})
})
