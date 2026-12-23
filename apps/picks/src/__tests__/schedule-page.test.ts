import { expect, it, vi } from 'vitest'
import Page from '../../app/page'
import { getSeasonPicks } from '../server/mimir'
import { getSchedule, getWeekGames } from '../server/scoreboard'
import type { SeasonPicks } from '../types'

vi.mock('auth', () => ({ requireSession: async () => ({ user: {} }) }))

vi.mock('../server/mimir', () => ({ getSeasonPicks: vi.fn() }))

vi.mock('../server/scoreboard', () => ({ getSchedule: vi.fn(), getWeekGames: vi.fn() }))

it('reads the games of the current week while the picks load', async () => {
	vi.mocked(getSchedule).mockResolvedValue({
		season: 2026,
		weeks: [{ number: 3, label: 'Week 3', start: '2026-09-22T07:00Z', end: '2099-09-29T07:00Z' }],
	})

	vi.mocked(getWeekGames).mockResolvedValue([])

	let answer = (_picks: SeasonPicks) => {}

	vi.mocked(getSeasonPicks).mockReturnValue(
		new Promise((resolve) => {
			answer = resolve
		}),
	)

	const page = Page()

	await vi.waitFor(() => expect(getSeasonPicks).toHaveBeenCalled())

	expect(getWeekGames).toHaveBeenCalledWith(2026, 3)

	answer({})

	await page
})
