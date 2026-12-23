import { startAuthentication } from '@simplewebauthn/browser'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { Session } from 'auth'
import { getSession, requireGateway } from 'auth'
import type { ReactElement } from 'react'
import { StrictMode } from 'react'
import { LoginPage } from 'shared/auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Login from '../../app/login/page'

vi.mock('auth', () => ({
	bifrost: { GET: vi.fn() },
	getSession: vi.fn(),
	getSignInProviders: vi.fn(async () => ['github']),
	requireGateway: vi.fn(),
}))

const router = vi.hoisted(() => ({ refresh: vi.fn() }))

vi.mock('next/navigation', () => ({
	redirect: (url: string) => {
		throw new Error(`NEXT_REDIRECT ${url}`)
	},
	useRouter: () => router,
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@simplewebauthn/browser', () => ({ startAuthentication: vi.fn() }))

/** Opens the sign-in at `address`, with a spy for the full page load that leaves it. */
function visit(address: string) {
	const replace = vi.fn()

	vi.stubGlobal('location', Object.assign(new URL(address, window.location.origin), { replace }))

	return replace
}

function submitPassword() {
	fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
	fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } })
	fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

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

	const noFactor = { enabled: false, passkeys: 0, totp: false, recovery_codes: 0 }

	// Each row gives the roles, the second step, the factors that the gateway reads, and the target.
	it.for<[string, string[], boolean, typeof noFactor | undefined, string]>([
		['sends a user that is not an admin to /account', ['user'], false, undefined, '/account'],
		['sends an admin that passed the second step to /', ['admin'], true, undefined, '/'],
		['sends an admin without a second factor to /account', ['admin'], false, noFactor, '/account'],
	])('%s', async ([, roles, two_step, factors, target]) => {
		vi.mocked(getSession).mockResolvedValue(session(roles, two_step))

		if (factors) vi.mocked(requireGateway).mockResolvedValue(factors)

		expect(await readRedirect()).toBe(target)
	})

	it('asks an admin without the second step for it', async () => {
		vi.mocked(getSession).mockResolvedValue(session(['admin'], false))
		vi.mocked(requireGateway).mockResolvedValue({
			enabled: true,
			passkeys: 1,
			totp: false,
			recovery_codes: 8,
		})

		const page = (await Login()) as ReactElement<Record<string, unknown>>

		expect(page.props).toEqual({ secondStep: true, methods: ['passkey', 'recovery_code'] })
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

	it('starts the passkey check one time and goes to / after the proof', async () => {
		const replace = visit('/login')

		vi.mocked(startAuthentication).mockResolvedValue({ id: 'p' } as never)

		await act(async () => {
			render(
				<StrictMode>
					<LoginPage secondStep methods={['passkey', 'recovery_code']} />
				</StrictMode>,
			)
		})

		expect(screen.getByText('Confirm that it is you')).toBeInTheDocument()

		// The form of the second step is a chunk of its own, so it can show after the heading.
		await vi.waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/'))

		expect(startAuthentication).toHaveBeenCalledTimes(1)
	})

	it('goes to the page that needed the sign-in after the proof', async () => {
		const replace = visit('/login?next=%2Fusers%3Fpage%3D2')

		vi.mocked(startAuthentication).mockResolvedValue({ id: 'p' } as never)

		await act(async () => {
			render(<LoginPage secondStep methods={['passkey']} />)
		})

		await vi.waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/users?page=2'))
	})

	it('keeps the passkey button when the browser refuses the check', async () => {
		const replace = visit('/login')

		vi.mocked(startAuthentication).mockRejectedValue(new Error('NotAllowedError'))

		await act(async () => {
			render(<LoginPage secondStep methods={['passkey']} />)
		})

		expect(
			await screen.findByText('The passkey check did not complete. Try again.'),
		).toBeInTheDocument()

		expect(startAuthentication).toHaveBeenCalledTimes(1)

		expect(screen.getByRole('button', { name: 'Use a passkey' })).toBeInTheDocument()

		expect(replace).not.toHaveBeenCalled()
	})

	it('refreshes the page after a password sign-in', async () => {
		const replace = visit('/login')

		render(<LoginPage secondStep />)

		submitPassword()

		// The page loads the form of the second step, and then lets the server page select it.
		await vi.waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))

		expect(replace).not.toHaveBeenCalled()
	})
})

describe('LoginPage with no second step', () => {
	beforeEach(() => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({})),
		)
	})

	it('goes to the page that needed the sign-in after a password', async () => {
		const replace = visit('/login?next=%2Fweek%2F3')

		render(<LoginPage />)

		submitPassword()

		await vi.waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/week/3'))
	})

	it('goes to the page that needed the sign-in after a passkey', async () => {
		const replace = visit('/login?next=%2Fweek%2F3')

		vi.mocked(startAuthentication).mockResolvedValue({ id: 'p' } as never)

		render(<LoginPage />)

		fireEvent.click(screen.getByRole('button', { name: 'Sign in with a passkey' }))

		await vi.waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/week/3'))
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
		const replace = visit('/login')

		stubGateway(401, 'Invalid email or password.')

		render(<LoginPage />)

		fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
		fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
		fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

		const alert = await screen.findByRole('alert')

		expect(alert.textContent).toContain('Invalid email or password.')

		expect(replace).not.toHaveBeenCalled()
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
