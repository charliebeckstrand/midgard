// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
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

/** Puts the page into the document with the markup that the server sends, in the providers of an app. */
async function loadPage(connect?: boolean) {
	const stream = await renderToReadableStream(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<AccountPage searchParams={Promise.resolve({})} connect={connect} />
			</UIProvider>
		</QueryClientProvider>,
	)

	// The data then replaces the loading state in the markup, with no script to move it.
	await stream.allReady

	document.body.innerHTML = await new Response(stream).text()
}

describe('AccountPage', () => {
	it('offers no new GitHub or Google account by default', async () => {
		await loadPage()

		expect(screen.getByRole('heading', { name: 'Download your data' })).toBeInTheDocument()

		expect(screen.queryByText('Connected accounts')).not.toBeInTheDocument()
	})

	it('offers the providers of the gateway with connect', async () => {
		await loadPage(true)

		expect(screen.getByRole('button', { name: 'Connect' })).toBeInTheDocument()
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
	const renderFrame = () =>
		render(
			<UIProvider>
				<AccountFrame app="Places">{null}</AccountFrame>
			</UIProvider>,
		)

	it('links back to the app', () => {
		renderFrame()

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

		renderFrame()

		void ensureSecondStep()

		expect(await screen.findByRole('dialog')).toBeInTheDocument()
	})
})
