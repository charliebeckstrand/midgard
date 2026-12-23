import { cacheLife } from 'next/cache'
import type { Game, Schedule } from '../types'
import { REGULAR_SEASON, readGames, readSchedule } from './espn-scoreboard'

/** The scoreboard of the NFL in the public API of ESPN. It needs no key. */
const SCOREBOARD = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard'

/** The time that a read of the scoreboard can take, with its body, before it fails. */
const SCOREBOARD_TIMEOUT = 15_000

/** The revalidate time of the `hours` cache life, in milliseconds. */
const HOUR = 60 * 60 * 1000

async function scoreboard(search: Record<string, string> = {}): Promise<unknown> {
	const response = await fetch(`${SCOREBOARD}?${new URLSearchParams(search)}`, {
		signal: AbortSignal.timeout(SCOREBOARD_TIMEOUT),
	})

	if (!response.ok) throw new Error(`The scoreboard answered ${response.status}.`)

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

	const schedule = readSchedule(await scoreboard())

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
		await scoreboard({ dates: String(season), seasontype: REGULAR_SEASON, week: String(week) }),
	)

	if (inPlay(games, Date.now())) cacheLife('minutes')
	else if (games.length > 0 && games.every((game) => game.state === 'final')) cacheLife('days')
	else cacheLife('hours')

	return games
}
