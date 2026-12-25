// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { getSignInProviders } from 'auth'
import type { ReactElement } from 'react'
import { act } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { AccountFrame } from '../account/account-frame'
import { AccountPage } from '../account/account-page'
import { ensureSecondStep } from '../auth'

const answers: Record<string, unknown> = {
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

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

/** Renders the page with its data, in the providers of an app. */
async function renderPage(page: ReactElement) {
	// A read that a test did not seed must not go out.
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } },
	})

	// `Account` is an async component, which the client render waits for.
	await act(async () => {
		render(
			<QueryClientProvider client={client}>
				<UIProvider>{page}</UIProvider>
			</QueryClientProvider>,
		)
	})
}

describe('AccountPage', () => {
	it('offers no new GitHub or Google account by default', async () => {
		await renderPage(<AccountPage searchParams={Promise.resolve({})} />)

		// The loading state has no such heading, so the data is on the page.
		expect(await screen.findByRole('heading', { name: 'Download your data' })).toBeInTheDocument()

		expect(screen.queryByText('Connected accounts')).not.toBeInTheDocument()

		expect(getSignInProviders).not.toHaveBeenCalled()
	})

	it('offers the providers of the gateway with connect', async () => {
		await renderPage(<AccountPage searchParams={Promise.resolve({})} connect />)

		expect(await screen.findByRole('button', { name: 'Connect' })).toBeInTheDocument()
	})

	it.each([
		[false, ['Two-step sign-in', 'Recent activity', 'Your data']],
		[true, ['Two-step sign-in', 'Connected accounts', 'Recent activity', 'Your data']],
	])(
		'shows its cards in a busy region while the data loads, with connect %s',
		async (connect, titles) => {
			const controller = new AbortController()

			const stream = await renderToReadableStream(
				<AccountPage searchParams={new Promise(() => {})} connect={connect} />,
				{ signal: controller.signal, onError: () => {} },
			)

			// The abort ends the stream, and each boundary that still waits keeps its fallback.
			controller.abort()

			document.body.innerHTML = await new Response(stream).text()

			const headings = document.querySelectorAll('[aria-busy="true"] h2')

			expect([...headings].map((heading) => heading.textContent)).toEqual(titles)
		},
	)
})

describe('AccountFrame', () => {
	it('links back to the app', async () => {
		await renderPage(<AccountFrame app="Places">{null}</AccountFrame>)

		expect(screen.getByRole('link', { name: 'Places' })).toHaveAttribute('href', '/')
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

		await renderPage(<AccountFrame app="Places">{null}</AccountFrame>)

		void ensureSecondStep()

		expect(await screen.findByRole('dialog')).toBeInTheDocument()
	})
})
