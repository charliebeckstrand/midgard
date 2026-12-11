import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateMetadata } from '../../app/week/[week]/page'
import { getSchedule } from '../server/scoreboard'

vi.mock('../server/scoreboard', () => ({
	getSchedule: vi.fn(),
	getWeekGames: vi.fn(),
	inPlay: vi.fn(),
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
