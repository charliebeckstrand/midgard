import { expect, it, vi } from 'vitest'
import { readWeekPath } from '../server/week-path'

vi.mock('../server/scoreboard', () => ({
	getSchedule: async () => ({
		season: 2026,
		weeks: [{ number: 5, label: 'Week 5', start: '2026-10-07T07:00Z', end: '2026-10-14T06:59Z' }],
	}),
}))

function read(season: string, week: string) {
	return readWeekPath({ params: Promise.resolve({ season, week }) })
}

it('reads the season and the week of a week of the schedule', async () => {
	await expect(read('2026', '5')).resolves.toEqual({ season: 2026, week: 5 })
})

it.for([
	['a week that the season does not have', '2026', '77'],
	['another season', '2025', '5'],
	['a segment that is not a number', '2026', 'five'],
])('gives null for %s', async ([, season = '', week = '']) => {
	await expect(read(season, week)).resolves.toBeNull()
})
