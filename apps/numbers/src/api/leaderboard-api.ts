import { unwrap } from 'shared/auth'
import type { components, paths } from 'shared/mimir'
import { createMimirClient } from 'shared/mimir'
import type { RunResult } from './stats-api'

/**
 * The calls of the browser to the leaderboards. Mimir, in asgard, keeps the
 * best score of each player on each board of each day, and shows each player by
 * the name of their account.
 */

/** The leaderboard of one board of one day. */
export type Board = components['schemas']['NumbersBoard']

/** One row of a leaderboard. */
export type BoardEntry = Board['entries'][number]

/** The query of a board of a day. */
type BoardQuery = paths['/api/games/numbers/daily']['get']['parameters']['query']

/** A level of the CPU. */
type Level = NonNullable<BoardQuery['difficulty']>

/**
 * A board of a day: `solo` for the solo runs, or a level of the CPU for the
 * vs CPU runs that beat the CPU at that level.
 */
export type BoardName = 'solo' | Level

const mimir = createMimirClient()

/** The board `board` of the day `date` (`YYYYMMDD`). */
export function readBoard(date: string, board: BoardName): Promise<Board> {
	const query: BoardQuery =
		board === 'solo' ? { date, mode: 'solo' } : { date, mode: 'vsCpu', difficulty: board }

	return unwrap(mimir.GET('/api/games/numbers/daily', { params: { query } }))
}

/**
 * The board that a run counts on, by the rule that Mimir also uses, or `null`
 * for a vs CPU run that did not beat the CPU, or that has no level because the
 * level changed during the run.
 */
export function toBoardName(result: RunResult): BoardName | null {
	if (result.mode === 'vsCpu') return result.beatCpu && result.difficulty ? result.difficulty : null

	return 'solo'
}
