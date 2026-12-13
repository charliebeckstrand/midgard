// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameBoard } from '../components/game-board'
import { GameSettingsProvider } from '../components/game-settings'
import { NumbersMenu } from '../components/numbers-menu/numbers-menu'
import { RunResetProvider } from '../components/run-reset'

const push = vi.fn()

const address = vi.hoisted(() => ({ pathname: '/charlie' }))

vi.mock('next/navigation', () => ({
	usePathname: () => address.pathname,
	useRouter: () => ({ push, prefetch: vi.fn() }),
}))

vi.mock('../api/stats-api', () => ({ readStats: vi.fn(), recordResult: vi.fn() }))

vi.mock('../api/leaderboard-api', () => ({ readBoard: vi.fn() }))

/** Renders the menu and the board of the seed `charlie` in one provider, as the page does. */
function renderPage(vsCpu = false) {
	writeCookie('numbers-auto-draw', 'on')

	address.pathname = vsCpu ? '/vs/charlie' : '/charlie'

	window.history.replaceState(null, '', address.pathname)

	return render(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<GameSettingsProvider
					settings={{ autoDraw: true, showScore: true, placementOrder: true, difficulty: 'normal' }}
				>
					<RunResetProvider>
						<NumbersMenu route={vsCpu ? 'vsCpu' : 'solo'} />

						<GameBoard seed="charlie" vsCpu={vsCpu} />
					</RunResetProvider>
				</GameSettingsProvider>
			</UIProvider>
		</QueryClientProvider>,
	)
}

/** Opens the menu and clicks the item `name`. */
async function pick(name: string) {
	fireEvent.click(screen.getByRole('button', { name: 'Menu' }))

	fireEvent.click(await screen.findByRole('menuitem', { name }))
}

beforeEach(() => push.mockClear())

afterEach(cleanup)

describe('RunResetProvider', () => {
	it('makes the item of the mode of the page a Reset, which asks to confirm while the run has a placed number', async () => {
		renderPage()

		fireEvent.click(screen.getByRole('button', { name: 'Slot 10' }))

		await pick('Standard')

		const dialog = await screen.findByRole('alertdialog')

		expect(push).not.toHaveBeenCalled()

		fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

		await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

		expect(window.location.pathname).toBe('/charlie')

		expect(screen.getByRole('button', { name: /^Slot 10, / })).toBeInTheDocument()
	})

	it('starts the next run in place when the run has no placed number', async () => {
		renderPage(true)

		await pick('Vs CPU')

		expect(screen.queryByRole('alertdialog')).toBeNull()

		expect(push).not.toHaveBeenCalled()

		expect(window.location.pathname).toMatch(/^\/vs\/[a-z0-9]{6}$/)
	})

	it('goes to a new seed from the item of the other mode, with no question', async () => {
		renderPage()

		fireEvent.click(screen.getByRole('button', { name: 'Slot 10' }))

		await pick('Vs CPU')

		expect(screen.queryByRole('alertdialog')).toBeNull()

		expect(push.mock.calls[0]?.[0]).toMatch(/^\/vs\/[a-z0-9]{6}$/)
	})
})
