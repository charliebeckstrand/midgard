import { LiveRefresh } from 'shared/refresh'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WeekPage, { generateMetadata } from '../../app/week/[week]/page'
import { GameCard } from '../components/game-card'
import { TallyTotal } from '../components/tally-total'
import { getSeasonPicks } from '../server/mimir'
import {
	getSchedule,
	getWeekGames,
	inPlay,
	playStart,
	withClosingLines,
} from '../server/scoreboard'
import { findElements, game, team } from './fixtures'

vi.mock('auth', () => ({ requireSession: vi.fn(async () => ({ user: {} })) }))

vi.mock('../server/mimir', () => ({ getSeasonPicks: vi.fn(async () => ({})) }))

vi.mock('../server/scoreboard', () => ({
	getSchedule: vi.fn(),
	getWeekGames: vi.fn(),
	inPlay: vi.fn(),
	playStart: vi.fn(),
	withClosingLines: vi.fn(async (games) => games),
}))

beforeEach(() => {
	vi.mocked(getSchedule).mockResolvedValue({
		season: 2026,
		weeks: [{ number: 3, label: 'Week 3', start: '2026-09-22T07:00Z', end: '2026-09-29T07:00Z' }],
	})
})

describe('generateMetadata of the week page', () => {
	it('gives the label of the week as the title', async () => {
		const metadata = await generateMetadata({ params: Promise.resolve({ week: '3' }) })

		expect(metadata.title).toBe('Week 3')
	})

	it('gives no title for a week that the schedule does not have', async () => {
		const metadata = await generateMetadata({ params: Promise.resolve({ week: '30' }) })

		expect(metadata.title).toBeUndefined()
	})

	it('does not read the schedule before the params resolve', async () => {
		// At build, the params of the route never resolve, so the build reads no scoreboard.
		void generateMetadata({ params: new Promise(() => {}) })

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(getSchedule).not.toHaveBeenCalled()
	})
})

describe('WeekPage', () => {
	it('gives the live refresh the time that the week goes in play', async () => {
		vi.mocked(getWeekGames).mockResolvedValue([])
		vi.mocked(inPlay).mockReturnValue(false)
		vi.mocked(playStart).mockReturnValue(1000)

		const page = await WeekPage({ params: Promise.resolve({ week: '3' }) })

		expect(findElements(page, LiveRefresh)).toMatchObject([
			{ props: { live: false, startsAt: 1000 } },
		])
	})

	it('scores a pick saved before the line posted on the closing line, in the total and on the card', async () => {
		const over = game({
			state: 'final',
			away: team({ id: '2', score: 24, winner: true }),
			home: team({ id: '12', score: 17 }),
		})

		const closed = { ...over, spread: { favorite: '12', points: 7 } }

		const picks = { [over.id]: { team: '2', line: null } }

		vi.mocked(getWeekGames).mockResolvedValue([over])
		vi.mocked(getSeasonPicks).mockResolvedValue({ 3: picks })
		vi.mocked(withClosingLines).mockResolvedValueOnce([closed])

		const page = await WeekPage({ params: Promise.resolve({ week: '3' }) })

		expect(withClosingLines).toHaveBeenCalledExactlyOnceWith([over], picks)

		expect(findElements(page, TallyTotal)).toMatchObject([{ props: { tally: { points: 4 } } }])

		expect(findElements(page, GameCard)).toMatchObject([{ props: { game: closed } }])
	})
})
