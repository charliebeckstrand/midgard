// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { User } from 'auth'
import { Activity, StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { readCookie, writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { recordResult } from '../api/stats-api'
import { GameBoard } from '../components/game-board'
import { GameSettingsProvider } from '../components/game-settings'
import type { Game } from '../utilities/game'
import { SLOTS, createGame, drawNumber, placeNumber, playCpu } from '../utilities/game'
import type { SavedRun } from '../utilities/saved-run'
import { formatSavedRun, parseSavedRun, savedRunCookie } from '../utilities/saved-run'

const address = vi.hoisted(() => ({ pathname: '/charlie' }))

vi.mock('next/navigation', () => ({ usePathname: () => address.pathname }))

vi.mock('../api/stats-api', () => ({ readStats: vi.fn(), recordResult: vi.fn() }))

const COOKIE = savedRunCookie('charlie', false)

/** A run with its first number in slot 10, and its second number drawn. */
const run: SavedRun = {
	game: drawNumber(placeNumber(drawNumber(createGame('charlie')), 9)),
	difficulty: 'hard',
}

/** Goes to `pathname`, as Next does: the address changes, and `usePathname` gives it. */
function go(pathname: string) {
	address.pathname = pathname

	window.history.replaceState(null, '', pathname)
}

/** The page of `seed`, which Cache Components holds while `held` is on. */
function page({
	seed = 'charlie',
	saved,
	vsCpu = false,
	held = false,
}: {
	seed?: string
	saved?: SavedRun
	vsCpu?: boolean
	held?: boolean
}) {
	return (
		<StrictMode>
			<QueryClientProvider client={new QueryClient()}>
				<UIProvider>
					<GameSettingsProvider
						settings={{
							autoDraw: true,
							showScore: true,
							placementOrder: true,
							difficulty: 'normal',
						}}
					>
						<Activity mode={held ? 'hidden' : 'visible'}>
							<GameBoard
								seed={seed}
								saved={saved}
								vsCpu={vsCpu}
								user={{ id: 'user-1', is_verified: true } as User}
							/>
						</Activity>
					</GameSettingsProvider>
				</UIProvider>
			</QueryClientProvider>
		</StrictMode>
	)
}

/** Loads the page: the server renders it, and the browser hydrates it. */
function load(options: Parameters<typeof page>[0]) {
	const container = document.body.appendChild(document.createElement('div'))

	container.innerHTML = renderToString(page(options))

	return render(page(options), { container, hydrate: true })
}

/** The slot 10 with the first number of the run, or `null`. */
const placed = () => screen.queryByRole('button', { name: /^Slot 10, / })

beforeEach(() => {
	// jsdom has no `scrollIntoView`, and the bust mark scrolls into view.
	Element.prototype.scrollIntoView = vi.fn()

	writeCookie('numbers-auto-draw', 'on')

	go('/charlie')
})

afterEach(() => {
	cleanup()

	document.body.replaceChildren()

	writeCookie(COOKIE, '', 0)

	vi.clearAllMocks()
})

describe('GameBoard reload', () => {
	it('holds the run in its cookie after a placement', () => {
		load({})

		expect(readCookie(COOKIE)).toBeUndefined()

		fireEvent.click(screen.getByRole('button', { name: 'Slot 10' }))

		expect(parseSavedRun('charlie', readCookie(COOKIE))).toEqual({
			game: run.game,
			difficulty: 'normal',
		})
	})

	it('restores the run in the server render, and keeps it after the hydration', () => {
		expect(renderToString(page({ saved: run }))).toMatch(/Slot 10, /)

		load({ saved: run })

		expect(placed()).toBeInTheDocument()

		expect(readCookie(COOKIE)).toBe(formatSavedRun(run))
	})

	it('restores the level that the run holds, not the setting', () => {
		go('/vs/charlie')

		load({ saved: run, vsCpu: true })

		expect(screen.getByText('CPU (Hard)')).toBeInTheDocument()
	})

	it('does not count a restored ended run again', () => {
		const bust: Game = playCpu('charlie', SLOTS, 'hard')

		load({ saved: { game: bust, difficulty: 'normal' } })

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		expect(recordResult).not.toHaveBeenCalled()
	})

	it('counts a restored run that waited for a draw when its next number has no slot', async () => {
		// A seed whose second number is smaller than its first, so the first number
		// in the lowest slot leaves the second no slot.
		const seed = ['a', 'b', 'c', 'd', 'e', 'f'].find((name) => {
			const [first = 0, second = 0] = createGame(name).deck

			return second < first
		})

		go(`/${seed}`)

		const game = placeNumber(drawNumber(createGame(seed ?? '')), 0)

		load({ seed, saved: { game, difficulty: 'normal' } })

		await waitFor(() =>
			expect(vi.mocked(recordResult).mock.calls[0]?.[0]).toMatchObject({ seed, score: 1 }),
		)
	})

	it('does not scroll to the mark of a restored bust, so the first paint stays in place', () => {
		load({ saved: { game: playCpu('charlie', SLOTS, 'hard'), difficulty: 'normal' } })

		expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
	})

	it('starts the run from its start when a link renders the page', () => {
		writeCookie(COOKIE, formatSavedRun(run))

		render(page({ saved: run }))

		expect(placed()).toBeNull()

		expect(readCookie(COOKIE)).toBeUndefined()
	})

	it('starts a restored run from its start when the reader leaves it and comes back', () => {
		const view = load({ saved: run })

		go('/other')

		view.rerender(page({ saved: run, held: true }))

		expect(readCookie(COOKIE)).toBeUndefined()

		go('/charlie')

		view.rerender(page({ saved: run }))

		expect(placed()).toBeNull()

		expect(readCookie(COOKIE)).toBeUndefined()
	})

	it('removes the cookie of the run at a Reset', () => {
		load({ saved: { game: playCpu('charlie', SLOTS, 'hard'), difficulty: 'normal' } })

		expect(readCookie(COOKIE)).toBeDefined()

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		expect(readCookie(COOKIE)).toBeUndefined()
	})
})
