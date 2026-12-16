// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { Board } from '../api/leaderboard-api'
import { readBoard } from '../api/leaderboard-api'
import { GameSettingsProvider } from '../components/game-settings'
import { LeaderboardDialog } from '../components/leaderboard-dialog'
import type { GameSettings } from '../utilities/settings'

vi.mock('../api/leaderboard-api', () => ({
	readBoard: vi.fn(),
}))

/** The settings of the request, as the page gives them. The browser reads each from its cookie. */
const SETTINGS: GameSettings = {
	autoDraw: true,
	showScore: true,
	placementOrder: true,
	difficulty: 'normal',
}

/** A user, verified or not, with the name of their account. */
const makeUser = (verified: boolean, name: string | null = 'Grace') =>
	({ id: 'user-1', name, is_verified: verified }) as User

/** A board of `players` players with `entries`. */
const board = (players: number, entries: Board['entries']): Board => ({ players, entries })

/** Renders the open dialog with the providers of the app. */
function renderDialog(user?: User) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

	return render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<GameSettingsProvider settings={SETTINGS}>
					<LeaderboardDialog open onOpenChange={() => {}} user={user} />
				</GameSettingsProvider>
			</UIProvider>
		</QueryClientProvider>,
	)
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] })

	vi.setSystemTime(new Date(2026, 10, 16, 12))
})

afterEach(() => {
	cleanup()

	vi.useRealTimers()

	vi.resetAllMocks()
})

describe('LeaderboardDialog', () => {
	it('shows the board of today, with equal scores sharing a rank and the reader marked', async () => {
		vi.mocked(readBoard).mockResolvedValue(
			board(3, [
				{ rank: 1, name: 'Ada', score: 15, you: false },
				{ rank: 2, name: null, score: 12, you: false },
				{ rank: 2, name: 'Grace', score: 12, you: true },
			]),
		)

		renderDialog(makeUser(true))

		await screen.findByText('Ada')

		const rows = screen.getAllByRole('row')

		expect(readBoard).toHaveBeenCalledWith('20261116', 'solo')

		expect(rows.slice(1).map((row) => row.textContent)).toEqual([
			'1Ada15 / 20',
			'2Anonymous12 / 20',
			'2GraceYou12 / 20',
		])

		expect(rows[3]?.getAttribute('aria-current')).toBe('true')

		expect(screen.getByText('3 players')).toBeInTheDocument()
	})

	it('reads the board of an earlier day, and goes no later than today', async () => {
		vi.mocked(readBoard).mockResolvedValue(board(0, []))

		renderDialog(makeUser(true))

		const later = screen.getByRole('button', { name: 'Later day' })

		expect(later.hasAttribute('disabled')).toBe(true)

		expect(await screen.findByText('No one is on this board yet.')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Earlier day' }))

		await waitFor(() => expect(readBoard).toHaveBeenCalledWith('20261115', 'solo'))

		expect(screen.queryByText('Today')).toBeNull()
	})

	it('reads the boards of the day, in the order of the menu, and shows the board of each tab', async () => {
		vi.mocked(readBoard).mockImplementation(async (_date, name) =>
			board(1, [{ rank: 1, name: `Top ${name}`, score: 12, you: false }]),
		)

		renderDialog(makeUser(true))

		await screen.findByText('Top solo')

		const boards = screen.getByRole('tablist', { name: 'Board' })

		expect(
			within(boards)
				.getAllByRole('tab')
				.map((tab) => tab.textContent),
		).toEqual(['Standard', 'Vs CPU'])

		expect(screen.getByRole('tab', { name: 'Standard' }).getAttribute('aria-selected')).toBe('true')

		for (const name of ['solo', 'normal'] as const) {
			expect(readBoard).toHaveBeenCalledWith('20261116', name)
		}

		fireEvent.click(screen.getByRole('tab', { name: 'Vs CPU' }))

		expect(await screen.findByText('Top normal')).toBeInTheDocument()
	})

	it('opens Vs CPU on the level of the reader, and shows the board of each level', async () => {
		writeCookie('numbers-difficulty', 'hard')

		onTestFinished(() => writeCookie('numbers-difficulty', 'normal'))

		vi.mocked(readBoard).mockImplementation(async (_date, name) =>
			board(1, [{ rank: 1, name: `Top ${name}`, score: 12, you: false }]),
		)

		renderDialog(makeUser(true))

		await waitFor(() => expect(readBoard).toHaveBeenCalledWith('20261116', 'hard'))

		fireEvent.click(screen.getByRole('tab', { name: 'Vs CPU' }))

		const levels = screen.getByRole('tablist', { name: 'CPU difficulty' })

		expect(
			within(levels)
				.getAllByRole('tab')
				.map((tab) => tab.textContent),
		).toEqual(['Easy', 'Normal', 'Hard'])

		expect(within(levels).getByRole('tab', { name: 'Hard' }).getAttribute('aria-selected')).toBe(
			'true',
		)

		expect(await screen.findByText('Top hard')).toBeInTheDocument()

		expect(readBoard).not.toHaveBeenCalledWith('20261116', 'easy')

		fireEvent.click(within(levels).getByRole('tab', { name: 'Easy' }))

		expect(await screen.findByText('Top easy')).toBeInTheDocument()
	})

	it('keeps the rows of the last day, dimmed, until the rows of the new day arrive', async () => {
		// The answers for the earlier day, by board, held until the test lets them arrive.
		const arrive = new Map<string, (value: Board) => void>()

		vi.mocked(readBoard).mockImplementation((date, name) =>
			date === '20261116'
				? Promise.resolve(board(1, [{ rank: 1, name: 'Ada', score: 15, you: false }]))
				: new Promise((resolve) => {
						arrive.set(name, resolve)
					}),
		)

		renderDialog(makeUser(true))

		await screen.findByText('Ada')

		fireEvent.click(screen.getByRole('button', { name: 'Earlier day' }))

		const table = await screen.findByRole('table')

		await waitFor(() => expect(table.closest('[aria-busy="true"]')).toBeTruthy())

		// The table rests in view, so the dim takes effect at once, with no opacity transition.
		expect(table).toHaveClass('opacity-50')

		expect(table.className).not.toMatch(/(^|[\s:])transition(-opacity|-all)?(?=\s|$)/)

		expect(within(table).getByText('Ada')).toBeInTheDocument()

		arrive.get('solo')?.(board(1, [{ rank: 1, name: 'Grace', score: 9, you: false }]))

		expect(await within(table).findByText('Grace')).toBeInTheDocument()

		expect(table.closest('[aria-busy="true"]')).toBeNull()
	})

	it('tells a verified reader with no account name that they show as anonymous', async () => {
		vi.mocked(readBoard).mockResolvedValue(board(0, []))

		const { unmount } = renderDialog(makeUser(true, null))

		expect(
			await screen.findByText(/no name, so the leaderboard shows you as Anonymous/),
		).toBeInTheDocument()

		unmount()

		renderDialog(makeUser(true))

		await screen.findByText('No one is on this board yet.')

		expect(screen.queryByText(/shows you as Anonymous/)).toBeNull()
	})

	it('shows the board to a reader with no verified email, and asks for the verification', async () => {
		vi.mocked(readBoard).mockResolvedValue(
			board(1, [{ rank: 1, name: 'Ada', score: 15, you: false }]),
		)

		renderDialog(makeUser(false))

		const table = await screen.findByRole('table')

		expect(await within(table).findByText('Ada')).toBeInTheDocument()

		expect(
			screen.getByText(/Verify your email to participate in the leaderboard/),
		).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Send link' })).toBeInTheDocument()
	})

	it('shows the board to a reader with no session, and asks them to sign in', async () => {
		vi.mocked(readBoard).mockResolvedValue(
			board(1, [{ rank: 1, name: 'Ada', score: 15, you: false }]),
		)

		renderDialog()

		const table = await screen.findByRole('table')

		expect(await within(table).findByText('Ada')).toBeInTheDocument()

		expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login')

		expect(screen.getByText(/to participate in the leaderboard\./)).toBeInTheDocument()
	})

	it('reads the boards again for a reader who signs in, so the board shows their row', async () => {
		vi.mocked(readBoard).mockImplementation(async () =>
			board(11, [{ rank: 1, name: 'Ada', score: 15, you: false }]),
		)

		// A sign-in is a soft navigation, so the query cache of the page stays. Its
		// stale time is the one of the app, so a cached board answers at once.
		const client = new QueryClient({
			defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
		})

		const dialog = (user?: User) => (
			<QueryClientProvider client={client}>
				<UIProvider>
					<GameSettingsProvider settings={SETTINGS}>
						<LeaderboardDialog open onOpenChange={() => {}} user={user} />
					</GameSettingsProvider>
				</UIProvider>
			</QueryClientProvider>
		)

		const view = render(dialog())

		await screen.findByText('Ada')

		const reads = vi.mocked(readBoard).mock.calls.length

		// The answer of a signed-in reader holds their own row, below the top 10.
		vi.mocked(readBoard).mockImplementation(async () =>
			board(11, [
				{ rank: 1, name: 'Ada', score: 15, you: false },
				{ rank: 11, name: 'Grace', score: 3, you: true },
			]),
		)

		view.rerender(dialog(makeUser(true)))

		expect(await screen.findByText('You')).toBeInTheDocument()

		expect(vi.mocked(readBoard).mock.calls.length).toBeGreaterThan(reads)
	})
})
