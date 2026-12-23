import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { unlinkIdentity } from '../../app/(signed-in)/account/account-api'
import { ConnectedAccounts } from '../../app/(signed-in)/account/connected-accounts'

vi.mock('../../app/(signed-in)/account/account-api', () => ({ unlinkIdentity: vi.fn() }))

const connectMessage = 'Disconnect your other account of that provider first.'

/** Renders the card with one GitHub account, after a connect that the gateway refused. */
function renderCard() {
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<ConnectedAccounts
					providers={['github']}
					identities={{
						data: [
							{
								provider: 'github',
								email: 'me@github.test',
								created_at: '2026-11-01T00:00:00.000Z',
							},
						],
						readAt: Date.now(),
					}}
					connectError="provider_linked"
				/>
			</UIProvider>
		</QueryClientProvider>,
	)
}

/** Disconnects the GitHub account, and confirms it. */
async function disconnect() {
	fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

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
})
