import { startAuthentication } from '@simplewebauthn/browser'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { Session } from 'auth'
import { getSession, requireGateway } from 'auth'
import type { ReactElement } from 'react'
import { LoginPage } from 'shared/auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Login from '../../app/login/page'

vi.mock('auth', () => ({
	bifrost: { GET: vi.fn() },
	getSession: vi.fn(),
	getSignInProviders: vi.fn(async () => ['github']),
	requireGateway: vi.fn(),
}))

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }))

vi.mock('next/navigation', () => ({
	redirect: (url: string) => {
		throw new Error(`NEXT_REDIRECT ${url}`)
	},
	useRouter: () => router,
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@simplewebauthn/browser', () => ({ startAuthentication: vi.fn() }))

/** A session of a user with the given roles, with or without the second step. */
function session(roles: string[], two_step: boolean): Session {
	return {
		user: {
			id: '550e8400-e29b-41d4-a716-446655440000',
			email: 'admin@example.com',
			name: null,
			is_active: true,
			is_verified: true,
			roles,
			created_at: '2026-01-01T00:00:00.000Z',
			updated_at: '2026-01-01T00:00:00.000Z',
		},
		two_step,
	} as Session
}

/** The redirect target of the page, or `undefined` when it renders. */
async function readRedirect(): Promise<string | undefined> {
	try {
		await Login()

		return undefined
	} catch (error) {
		return (error as Error).message.replace('NEXT_REDIRECT ', '')
	}
}

describe('Login', () => {
	it('shows the sign-in without links to register or reset a password', async () => {
		vi.mocked(getSession).mockResolvedValue(undefined)

		const page = (await Login()) as ReactElement<Record<string, unknown>>

		expect(page.props).toEqual({
			providers: ['github'],
			registration: false,
			passwordReset: false,
			secondStep: true,
		})

		render(page)

		expect(screen.queryByText('Forgot password?')).toBeNull()

		expect(screen.queryByText(/Don't have an account/)).toBeNull()
	})

	// Each row gives the roles, the second step, and the target.
	it.for<[string, string[], boolean, string]>([
		['sends a user that is not an admin to /account', ['user'], false, '/account'],
		['sends an admin that passed the second step to /', ['admin'], true, '/'],
	])('%s', async ([, roles, two_step, target]) => {
		vi.mocked(getSession).mockResolvedValue(session(roles, two_step))

		expect(await readRedirect()).toBe(target)
	})

	it('asks an admin without the second step for it', async () => {
		vi.mocked(getSession).mockResolvedValue(session(['admin'], false))
		vi.mocked(requireGateway).mockResolvedValue({
			enabled: true,
			email: true,
			passkeys: 1,
			totp: false,
			recovery_codes: 8,
		})

		const page = (await Login()) as ReactElement<Record<string, unknown>>

		expect(page.props).toEqual({
			secondStep: true,
			methods: ['email', 'passkey', 'recovery_code'],
			email: 'admin@example.com',
		})
	})
})

describe('LoginPage with the second step', () => {
	beforeEach(() => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (request: Request) =>
				new URL(request.url).pathname === '/auth/session/verify/options'
					? Response.json({ challenge: 'c' })
					: Response.json({ two_step: true }),
			),
		)
	})

	/** Renders the second step of an admin that also has a passkey. */
	const renderStep = () =>
		act(async () => {
			render(<LoginPage secondStep methods={['email', 'passkey']} email="admin@example.com" />)
		})

	it('asks for the emailed code, starts no passkey check, and goes to / after the proof', async () => {
		await renderStep()

		// The form of the second step is a chunk of its own, so it can show later.
		const code = await screen.findByLabelText('Code from your email')

		expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument()

		expect(startAuthentication).not.toHaveBeenCalled()

		fireEvent.change(code, { target: { value: '123456' } })
		fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

		await vi.waitFor(() => expect(router.push).toHaveBeenCalledExactlyOnceWith('/'))
	})

	it('goes to / after a passkey in place of the code', async () => {
		vi.mocked(startAuthentication).mockResolvedValue({ id: 'p' } as never)

		await renderStep()

		fireEvent.click(await screen.findByRole('button', { name: 'Use a passkey' }))

		await vi.waitFor(() => expect(router.push).toHaveBeenCalledExactlyOnceWith('/'))
	})

	it('keeps the passkey button when the browser refuses the check', async () => {
		vi.mocked(startAuthentication).mockRejectedValue(new Error('NotAllowedError'))

		await renderStep()

		fireEvent.click(await screen.findByRole('button', { name: 'Use a passkey' }))

		expect(
			await screen.findByText('The passkey check did not complete. Try again.'),
		).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Use a passkey' })).toBeInTheDocument()

		expect(router.push).not.toHaveBeenCalled()
	})

	it('refreshes the page after a password sign-in', async () => {
		render(<LoginPage secondStep />)

		fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
		fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } })
		fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

		// The page loads the form of the second step, and then lets the server page select it.
		await vi.waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))

		expect(router.push).not.toHaveBeenCalled()
	})
})

describe('LoginPage failures', () => {
	/** Answers each request with `status` and the gateway error `message`. */
	function stubGateway(status: number, message: string) {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message }, { status })),
		)
	}

	it('shows the message of a refused password sign-in as the issue of the whole form', async () => {
		stubGateway(401, 'Invalid email or password.')

		render(<LoginPage />)

		fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
		fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
		fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

		const alert = await screen.findByRole('alert')

		expect(alert.textContent).toContain('Invalid email or password.')

		expect(router.push).not.toHaveBeenCalled()
	})

	it('shows a refused passkey sign-in in the same alert', async () => {
		stubGateway(400, 'No challenge.')

		render(<LoginPage />)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Sign in with a passkey' }))
		})

		const alert = await screen.findByRole('alert')

		expect(alert.textContent).toContain('Passkey sign-in did not complete. Try again.')
	})
})
