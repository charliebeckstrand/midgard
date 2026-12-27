import { expect, it, vi } from 'vitest'
import Page from '../../app/page'
import { ScheduleList } from '../components/schedule-list'
import { getSeasonPicks } from '../server/mimir'
import { getSchedule, getWeekGames, withClosingLines } from '../server/scoreboard'
import type { SeasonPicks } from '../types'
import { findElements, game, team } from './fixtures'

vi.mock('auth', () => ({ requireSession: async () => ({ user: {} }) }))

vi.mock('../server/mimir', () => ({ getSeasonPicks: vi.fn() }))

vi.mock('../server/scoreboard', () => ({
	getSchedule: vi.fn(),
	getWeekGames: vi.fn(),
	withClosingLines: vi.fn(),
}))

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

it('scores a pick saved before the line posted on the closing line', async () => {
	const over = game({
		state: 'final',
		away: team({ id: '2', score: 24, winner: true }),
		home: team({ id: '12', score: 17 }),
	})

	const picks = { [over.id]: { team: '2', line: null } }

	vi.mocked(getSchedule).mockResolvedValue({
		season: 2026,
		weeks: [{ number: 3, label: 'Week 3', start: '2026-09-22T07:00Z', end: '2026-09-29T07:00Z' }],
	})

	vi.mocked(getWeekGames).mockResolvedValue([over])
	vi.mocked(getSeasonPicks).mockResolvedValue({ 3: picks })
	vi.mocked(withClosingLines).mockResolvedValue([
		{ ...over, spread: { favorite: '12', points: 7 } },
	])

	const page = await Page()

	expect(withClosingLines).toHaveBeenCalledExactlyOnceWith([over], picks)

	expect(findElements(page, ScheduleList)).toMatchObject([
		{ props: { tallies: { 3: { points: 4 } } } },
	])
})
