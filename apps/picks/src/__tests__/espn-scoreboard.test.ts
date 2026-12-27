import { describe, expect, it } from 'vitest'
import { readClosingLine, readGames, readSchedule } from '../server/espn-scoreboard'

function competitor(
	homeAway: string,
	id: string,
	abbreviation: string,
	score: string,
	winner?: boolean,
) {
	return {
		homeAway,
		score,
		winner,
		team: { id, abbreviation, displayName: `${abbreviation} team`, logo: `https://logo/${id}.png` },
	}
}

function event(state: string, winner?: 'home' | 'away', name?: string) {
	return {
		id: '401',
		date: '2026-09-10T00:20Z',
		competitions: [
			{
				status: { type: { state, name } },
				competitors: [
					competitor('home', '12', 'KC', '24', winner === 'home'),
					competitor('away', '2', 'BUF', '17', winner === 'away'),
				],
			},
		],
	}
}

describe('readSchedule', () => {
	it('reads the season and the regular-season weeks', () => {
		const body = {
			leagues: [
				{
					season: { year: 2026 },
					calendar: [
						{ value: '1', entries: [{ value: '1', label: 'Hall of Fame Weekend' }] },
						{
							value: '2',
							entries: [
								{
									value: '1',
									label: 'Week 1',
									startDate: '2026-09-09T07:00Z',
									endDate: '2026-09-16T06:59Z',
								},
								{ value: '2', label: 'Week 2' },
							],
						},
					],
				},
			],
		}

		expect(readSchedule(body)).toEqual({
			season: 2026,
			weeks: [{ number: 1, label: 'Week 1', start: '2026-09-09T07:00Z', end: '2026-09-16T06:59Z' }],
		})
	})

	it('gives null for a body without a season', () => {
		expect(readSchedule({ leagues: [] })).toBeNull()
	})
})

describe('readGames', () => {
	it('reads a final game with its winner', () => {
		const [game] = readGames({ events: [event('post', 'home')] })

		expect(game).toMatchObject({
			id: '401',
			state: 'final',
			home: { id: '12', score: 24, winner: true, logo: 'https://logo/12.png' },
			away: { id: '2', score: 17, winner: false },
		})
	})

	it('gives no winner before the game is over', () => {
		const [game] = readGames({ events: [event('in', 'home')] })

		expect(game?.state).toBe('live')

		expect(game?.home.winner).toBe(false)
	})

	it('gives no score before kickoff, where the feed gives 0', () => {
		const body = { events: [event('pre')] }

		body.events[0]?.competitions[0]?.competitors.forEach((entry) => {
			entry.score = '0'
		})

		const [game] = readGames(body)

		expect(game?.state).toBe('scheduled')

		expect(game?.home.score).toBeNull()

		expect(game?.away.score).toBeNull()
	})

	it('reads a postponed or a canceled game, which the feed gives as over, without a score', () => {
		const states = ['STATUS_POSTPONED', 'STATUS_CANCELED'].map((name) => {
			const [game] = readGames({ events: [event('post', 'home', name)] })

			return [game?.state, game?.home.score, game?.home.winner]
		})

		expect(states).toEqual([
			['postponed', null, false],
			['canceled', null, false],
		])
	})

	it('gives no kickoff while the league has not set the time, where the feed gives midnight', () => {
		const body = event('pre')

		const unset = { ...body, competitions: [{ ...body.competitions[0], timeValid: false }] }

		expect(readGames({ events: [unset, body] }).map((game) => game.kickoff)).toEqual([
			null,
			'2026-09-10T00:20Z',
		])
	})

	it('skips an event that does not match the shape', () => {
		expect(readGames({ events: [{ id: '402' }, event('pre')] })).toHaveLength(1)
	})
})

describe('readGames, the logo', () => {
	function readLogo(logo: string) {
		const body = { events: [event('pre')] }

		body.events[0]?.competitions[0]?.competitors.forEach((entry) => {
			entry.team.logo = logo
		})

		return readGames(body)[0]?.home.logo
	}

	it('asks the image service of ESPN for the size that the app shows', () => {
		expect(readLogo('https://a.espncdn.com/i/teamlogos/nfl/500/kc.png')).toBe(
			'https://a.espncdn.com/combiner/i?img=%2Fi%2Fteamlogos%2Fnfl%2F500%2Fkc.png&w=96&h=96',
		)
	})

	it('keeps a logo of another host', () => {
		expect(readLogo('https://logo/12.png')).toBe('https://logo/12.png')
	})
})

describe('readGames, the line', () => {
	function withOdds(odds: unknown) {
		const body = event('pre')

		return { events: [{ ...body, competitions: [{ ...body.competitions[0], odds: [odds] }] }] }
	}

	it('reads the spread and the favorite', () => {
		const [game] = readGames(withOdds({ spread: -3.5, homeTeamOdds: { favorite: true } }))

		expect(game?.spread).toEqual({ favorite: '12', points: 3.5 })
	})

	it("gives no line for a null spread, which is not a pick'em", () => {
		const [game] = readGames(withOdds({ spread: null }))

		expect(game?.spread).toBeNull()
	})
})

describe('readClosingLine', () => {
	it('reads the line from the odds of the summary', () => {
		const body = {
			pickcenter: [
				{ spread: 6.5, homeTeamOdds: { favorite: false }, awayTeamOdds: { favorite: true } },
			],
		}

		expect(readClosingLine(body, '2', '12')).toEqual({ favorite: '2', points: 6.5 })
	})

	it('gives null for a summary without odds', () => {
		expect(readClosingLine({ pickcenter: [] }, '2', '12')).toBeNull()

		expect(readClosingLine(null, '2', '12')).toBeNull()
	})
})
