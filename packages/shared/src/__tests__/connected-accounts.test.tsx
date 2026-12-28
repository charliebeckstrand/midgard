// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { SignInProvider } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { unlinkIdentity } from '../account/account-api'
import { useIdentities } from '../account/account-queries'
import { ConnectedAccounts } from '../account/connected-accounts'
import { ensureRecentSignIn, ensureSecondStep } from '../auth'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

vi.mock('../account/account-api', () => ({ unlinkIdentity: vi.fn() }))

vi.mock('../auth', async (original) => ({
	...(await original<typeof import('../auth')>()),
	ensureRecentSignIn: vi.fn(),
	ensureSecondStep: vi.fn(),
}))

const connectMessage = 'Disconnect your other account of that provider first.'

/** The accounts of `connected`, as the server page seeds them. */
function seed(connected: SignInProvider[]) {
	return {
		data: connected.map((provider) => ({
			provider,
			email: `me@${provider}.test`,
			created_at: '2026-11-01T00:00:00.000Z',
		})),
		readAt: Date.now(),
	}
}

/** The card, with the accounts of the query, as the account page gives them. */
function Card({
	providers,
	connected,
}: {
	providers: SignInProvider[]
	connected: SignInProvider[]
}) {
	const { data: identities } = useIdentities(seed(connected))

	return (
		<ConnectedAccounts
			providers={providers}
			identities={identities}
			connectError="provider_linked"
		/>
	)
}

/** Renders the card with the accounts of `connected`, after a connect that the gateway refused. */
function renderCard(
	providers: SignInProvider[] = ['github'],
	connected: SignInProvider[] = ['github'],
) {
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<Card providers={providers} connected={connected} />
			</UIProvider>
		</QueryClientProvider>,
	)
}

/** Disconnects the GitHub account, and confirms it. */
async function disconnect() {
	const button = screen.getByRole('button', { name: 'Disconnect GitHub' })

	expect(button).toHaveAttribute('data-variant', 'flush')

	fireEvent.click(button)

	const dialog = await screen.findByRole('alertdialog')

	fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }))
}

describe('ConnectedAccounts', () => {
	it('clears the message of a refused connect when the user disconnects the account', async () => {
		vi.mocked(unlinkIdentity).mockResolvedValue(undefined)

		renderCard()

		expect(screen.getByText(connectMessage)).toBeInTheDocument()

		await disconnect()

		expect(await screen.findByText('Not connected')).toBeInTheDocument()

		expect(screen.queryByText(connectMessage)).not.toBeInTheDocument()
	})

	it('shows the error of a refused disconnect in place of the message of the connect', async () => {
		vi.mocked(unlinkIdentity).mockRejectedValue(new Error('This is your last way to sign in.'))

		renderCard()

		await disconnect()

		expect(await screen.findByText('This is your last way to sign in.')).toBeInTheDocument()

		await waitFor(() => expect(screen.queryByText(connectMessage)).not.toBeInTheDocument())
	})

	it('lets the user disconnect an account in an app that connects none', () => {
		renderCard([])

		expect(screen.getByRole('button', { name: 'Disconnect GitHub' })).toBeInTheDocument()

		expect(screen.queryByText(/^Sign in with one of these/)).not.toBeInTheDocument()
	})

	it('keeps the focus on the control that takes the place of "Disconnect"', async () => {
		vi.mocked(unlinkIdentity).mockResolvedValue(undefined)

		renderCard()

		screen.getByRole('button', { name: 'Disconnect GitHub' }).focus()

		await disconnect()

		expect(await screen.findByRole('button', { name: 'Connect GitHub' })).toHaveFocus()
	})

	it('moves the focus to the next account in an app that connects none', async () => {
		let end = () => {}

		vi.mocked(unlinkIdentity).mockReturnValue(
			new Promise((resolve) => {
				end = () => resolve(undefined)
			}),
		)

		renderCard([], ['github', 'google'])

		const github = screen.getByRole('button', { name: 'Disconnect GitHub' })

		github.focus()

		await disconnect()

		await waitFor(() => expect(github).toHaveAttribute('aria-busy', 'true'))

		// A disabled button would drop the focus.
		expect(github).toBeEnabled()

		await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

		await act(async () => end())

		await waitFor(() => expect(github).not.toBeInTheDocument())

		expect(screen.getByRole('button', { name: 'Disconnect Google' })).toHaveFocus()
	})

	it('comes back to the security tab after a connect', async () => {
		vi.mocked(ensureSecondStep).mockResolvedValue(true)

		vi.mocked(ensureRecentSignIn).mockResolvedValue(true)

		const assign = vi.fn()

		vi.stubGlobal('location', { assign })

		renderCard(['github', 'google'])

		const connect = screen.getByRole('button', { name: 'Connect Google' })

		expect(connect).toHaveAttribute('data-variant', 'flush')

		fireEvent.click(connect)

		await waitFor(() => expect(assign).toHaveBeenCalledOnce())

		const start = new URL(assign.mock.calls[0]?.[0], 'http://localhost')

		expect(start.searchParams.get('return_to')).toBe('/account?tab=security')
	})

	it.each([
		['the second step', false, true],
		['the recent sign-in', true, false],
	])('stays on the page without %s', async (_, step, recent) => {
		vi.mocked(ensureSecondStep).mockResolvedValue(step)

		vi.mocked(ensureRecentSignIn).mockResolvedValue(recent)

		const assign = vi.fn()

		vi.stubGlobal('location', { assign })

		renderCard(['github', 'google'])

		fireEvent.click(screen.getByRole('button', { name: 'Connect Google' }))

		// The handler runs to its end in microtasks.
		await act(async () => {})

		expect(assign).not.toHaveBeenCalled()
	})
})
