import { cacheLife } from 'next/cache'
import type { Game, Schedule, Spread, WeekPicks } from '../types'
import { REGULAR_SEASON, readClosingLine, readGames, readSchedule } from './espn-scoreboard'

/** The NFL in the public API of ESPN. It needs no key. */
const FEED = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'

/** The time that a read of the feed can take, with its body, before it fails. */
const FEED_TIMEOUT = 15_000

/** The revalidate time of the `hours` cache life, in milliseconds. */
const HOUR = 60 * 60 * 1000

/** Reads one resource of the feed: the scoreboard, or the summary of one game. */
async function readFeed(
	resource: 'scoreboard' | 'summary',
	search: Record<string, string> = {},
): Promise<unknown> {
	const response = await fetch(`${FEED}/${resource}?${new URLSearchParams(search)}`, {
		signal: AbortSignal.timeout(FEED_TIMEOUT),
	})

	if (!response.ok) throw new Error(`The ${resource} answered ${response.status}.`)

	return response.json()
}

/**
 * The weeks of the current regular season. The scoreboard without a date gives
 * the current season, and its calendar holds every week.
 *
 * @remarks The calendar changes once a season, so the cache holds it for days.
 */
export async function getSchedule(): Promise<Schedule> {
	'use cache'

	cacheLife('days')

	const schedule = readSchedule(await readFeed('scoreboard'))

	if (schedule === null) throw new Error('The scoreboard gave no calendar.')

	return schedule
}

/**
 * The time that a week goes in play: an hour before the first kickoff of a
 * scheduled game. It is `undefined` when no game is scheduled. A kickoff that is
 * not set, or not a date, does not count.
 */
export function playStart(games: Game[]): number | undefined {
	const kickoffs = games
		.filter((game) => game.state === 'scheduled')
		.map((game) => (game.kickoff === null ? Number.NaN : Date.parse(game.kickoff)))
		.filter(Number.isFinite)

	return kickoffs.length > 0 ? Math.min(...kickoffs) - HOUR : undefined
}

/**
 * Whether a week is in play at `now`: a game is live, or a kickoff is within
 * the hour or past it. Thus the live scores start at kickoff, and not up to an
 * hour late. The cache of the games and the refresh of the week page both
 * follow it.
 */
export function inPlay(games: Game[], now: number): boolean {
	const start = playStart(games)

	return games.some((game) => game.state === 'live') || (start !== undefined && start < now)
}

/**
 * The games of one week of a regular season.
 *
 * @remarks
 * A week in play changes each minute, a week that is over does not change, and
 * a week to come changes only when a kickoff moves. The cache life follows
 * {@link inPlay}.
 */
export async function getWeekGames(season: number, week: number): Promise<Game[]> {
	'use cache'

	const games = readGames(
		await readFeed('scoreboard', {
			dates: String(season),
			seasontype: REGULAR_SEASON,
			week: String(week),
		}),
	)

	if (inPlay(games, Date.now())) cacheLife('minutes')
	else if (games.length > 0 && games.every((game) => game.state === 'final')) cacheLife('days')
	else cacheLife('hours')

	return games
}

/**
 * The closing line of the final game `id` between the teams `away` and `home`,
 * or `null` when its summary gives none.
 *
 * @remarks
 * A summary is large, so the cache holds only the line. A closing line does not
 * change. A summary without a line is read again after hours.
 */
async function getClosingLine(id: string, away: string, home: string): Promise<Spread | null> {
	'use cache'

	const line = readClosingLine(await readFeed('summary', { event: id }), away, home)

	cacheLife(line === null ? 'hours' : 'days')

	return line
}

/**
 * `games` with the closing line of each final game whose pick in `picks` was
 * saved before the line posted. That line scores the pick, and the scoreboard
 * drops it when the game ends. No other game reads its summary.
 *
 * @remarks
 * A summary that does not load leaves its game without a line, so one failure
 * does not take the page down. The cache keeps no failure, so the next load
 * reads the summary again.
 */
export async function withClosingLines(games: Game[], picks: WeekPicks): Promise<Game[]> {
	return Promise.all(
		games.map(async (game) => {
			if (game.state !== 'final' || game.spread !== null || picks[game.id]?.line !== null) {
				return game
			}

			try {
				return { ...game, spread: await getClosingLine(game.id, game.away.id, game.home.id) }
			} catch (error) {
				console.error(`picks: the closing line of game ${game.id} did not load`, error)

				return game
			}
		}),
	)
}
