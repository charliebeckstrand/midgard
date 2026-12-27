// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { requireSession } from 'auth'
import { renderToReadableStream } from 'react-dom/server'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { AccountFrame } from '../account/account-frame'
import type { AccountPageProps } from '../account/account-page'
import { AccountPage } from '../account/account-page'
import { bifrost, ensureSecondStep } from '../auth'

const answers: Record<string, unknown> = {
	'/auth/account': { has_password: true },
	'/auth/passkeys': { data: [] },
	'/auth/mfa': { enabled: false, email: false, passkeys: 0, totp: false, recovery_codes: 0 },
	'/auth/oauth/identities': { identities: [] },
	'/auth/activity': { data: [] },
}

vi.mock('auth', () => ({
	bifrost: { GET: vi.fn() },
	getSignInProviders: vi.fn(async () => ['github']),
	requireGateway: vi.fn(async (path: string) => answers[path]),
	requireSession: vi.fn(async () => ({
		user: { id: '1', email: 'a@example.com', is_verified: true, roles: ['user'] },
	})),
}))

const query = vi.hoisted(() => ({ search: '' }))

vi.mock('next/navigation', () => ({
	useRouter: () => ({ refresh: vi.fn() }),
	useSearchParams: () => new URLSearchParams(query.search),
}))

/** Puts the page into the document with the markup that the server sends, in the providers of an app. */
async function loadPage(params: Awaited<AccountPageProps['searchParams']> = {}, connect?: boolean) {
	query.search = `${new URLSearchParams(params as Record<string, string>)}`

	const stream = await renderToReadableStream(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<AccountPage searchParams={Promise.resolve(params)} connect={connect} />
			</UIProvider>
		</QueryClientProvider>,
	)

	// The data then replaces the loading state in the markup, with no script to move it.
	await stream.allReady

	document.body.innerHTML = await new Response(stream).text()
}

describe('AccountPage', () => {
	it('offers no new GitHub or Google account by default', async () => {
		await loadPage({ tab: 'security' })

		expect(screen.getByRole('heading', { name: 'Passkeys' })).toBeInTheDocument()

		expect(screen.queryByText('Connected accounts')).not.toBeInTheDocument()
	})

	it('offers the providers of the gateway with connect', async () => {
		await loadPage({ tab: 'security' }, true)

		expect(screen.getByRole('button', { name: /^Connect / })).toBeInTheDocument()
	})

	it.each([
		[{}, 'Profile', '/account'],
		[{ tab: 'other' }, 'Profile', '/account'],
		[{ tab: 'security' }, 'Security', '/account?tab=security'],
		[{ error: 'oauth_failed' }, 'Security', '/account?tab=security'],
	])('opens for %o on the tab %s, and a sign-in comes back to it', async (params, tab, path) => {
		await loadPage(params)

		expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(tab)

		expect(requireSession).toHaveBeenLastCalledWith(path)
	})

	it.each([
		[true, new Date(2026, 9, 6, 12, 40).toISOString(), 'Change your password'],
		[true, null, 'Change your password'],
		[false, null, 'Add a password'],
	])(
		'with a password: %s, changed at %s, the password card offers "%s"',
		async (has, at, action) => {
			answers['/auth/account'] = { has_password: has, password_changed_at: at }

			await loadPage({ tab: 'security' })

			expect(screen.getByRole('button', { name: action })).toBeInTheDocument()

			expect(screen.queryAllByText(/^Last changed/).map((line) => line.textContent)).toEqual(
				at ? ['Last changed Oct 6, 2026'] : [],
			)
		},
	)

	it('shows the cards of the profile tab in a busy region while the data loads', async () => {
		const controller = new AbortController()

		const stream = await renderToReadableStream(
			<AccountPage searchParams={new Promise(() => {})} />,
			{ signal: controller.signal, onError: () => {} },
		)

		// The abort ends the stream, and each boundary that still waits keeps its fallback.
		controller.abort()

		document.body.innerHTML = await new Response(stream).text()

		const headings = document.querySelectorAll('[aria-busy="true"] h2')

		expect([...headings].map((heading) => heading.textContent)).toEqual([
			'Your details',
			'Your data',
		])
	})
})

describe('AccountFrame', () => {
	const renderFrame = () =>
		render(
			<UIProvider>
				<AccountFrame app="Places">{null}</AccountFrame>
			</UIProvider>,
		)

	it('links back to the app', () => {
		renderFrame()

		const link = screen.getByRole('link', { name: 'Places' })

		expect(link).toHaveAttribute('href', '/')

		// The label starts at the edge of the content below it.
		expect(link).toHaveAttribute('data-variant', 'flush')

		// It has the text color of the page, and keeps the space above it.
		expect(link).toHaveClass('text-inherit', 'mt-0')
	})

	it('mounts the dialog that asks for the second step', async () => {
		const answer: Record<string, unknown> = {
			'/auth/session': { two_step: false },
			'/auth/mfa': { ...(answers['/auth/mfa'] as object), enabled: true, email: true },
		}

		vi.stubGlobal(
			'fetch',
			vi.fn(async (request: Request) => Response.json(answer[new URL(request.url).pathname] ?? {})),
		)

		renderFrame()

		void ensureSecondStep()

		expect(await screen.findByRole('dialog')).toBeInTheDocument()
	})

	it('asks for the password when a change needs a recent sign-in', async () => {
		const answer: Record<string, () => Response> = {
			'/auth/account': () =>
				Response.json({ user: { email: 'a@example.com' }, has_password: true }),
			'/auth/mfa': () => Response.json(answers['/auth/mfa']),
			'/auth/sessions': () => Response.json({ code: 'sign_in_again' }, { status: 403 }),
		}

		vi.stubGlobal(
			'fetch',
			vi.fn(async (request: Request) => answer[new URL(request.url).pathname]?.()),
		)

		renderFrame()

		void bifrost.DELETE('/auth/sessions')

		const dialog = await screen.findByRole('dialog', { name: 'Confirm that it is you' })

		expect(within(dialog).getByLabelText('Password')).toBeInTheDocument()
	})
})
