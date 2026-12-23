import { unwrap } from 'shared/auth'
import type { Game } from '../types'

/**
 * The call of the browser to the games of a week. The route handler of the app
 * (`app/api/scoreboard/[season]/[week]`) reads them from the scoreboard.
 */

/** Reads the games in the form that `unwrap` takes. */
async function readGames(url: string, signal?: AbortSignal) {
	const response = await fetch(url, { signal })

	if (!response.ok) return { error: { message: 'The games did not load. Try again.' }, response }

	return { data: (await response.json()) as Game[], response }
}

/** The games of one week. */
export async function fetchWeekGames(
	season: number,
	week: number,
	signal?: AbortSignal,
): Promise<Game[]> {
	return unwrap(readGames(`/api/scoreboard/${season}/${week}`, signal))
}
