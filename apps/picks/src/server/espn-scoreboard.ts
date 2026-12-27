import type { Game, GameState, Schedule, Spread, Team, Week } from '../types'

/**
 * The reader of the public scoreboard of ESPN. The feed has no contract, so
 * each reader checks the shape of each field and skips a record that does not
 * match. A changed feed then gives an empty list, not an error on the page.
 */

/** The value of the season type of the regular season in the feed. */
export const REGULAR_SEASON = '2'

type Json = Record<string, unknown>

/** Whether `value` is an object of the feed: not `null` and not an array. */
export function isRecord(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function records(value: unknown): Json[] {
	return Array.isArray(value) ? value.filter(isRecord) : []
}

function text(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null
}

/**
 * The season year and the regular-season weeks of a scoreboard response. Any
 * scoreboard response carries the calendar of its season.
 */
export function readSchedule(body: unknown): Schedule | null {
	if (!isRecord(body)) return null

	const league = records(body.leagues)[0]

	const season = isRecord(league?.season) ? league.season.year : undefined

	if (typeof season !== 'number') return null

	const regular = records(league?.calendar).find((part) => part.value === REGULAR_SEASON)

	const weeks = records(regular?.entries).flatMap((entry): Week[] => {
		const number = Number(entry.value ?? Number.NaN)

		const label = text(entry.label)

		const start = text(entry.startDate)

		const end = text(entry.endDate)

		if (!Number.isInteger(number) || label === null || start === null || end === null) return []

		return [{ number, label, start, end }]
	})

	return { season, weeks }
}

/** The status names of the feed for a game that is off, by state. */
const OFF: Record<string, GameState> = {
	STATUS_POSTPONED: 'postponed',
	STATUS_CANCELED: 'canceled',
}

/** The type of a status, which names the state and gives the status line. */
function statusType(status: unknown): Json | null {
	return isRecord(status) && isRecord(status.type) ? status.type : null
}

/**
 * The state of a competition from its status type. The feed gives a postponed
 * or a canceled game the state of a game that is over, so the status name
 * comes first.
 */
function readState(type: Json | null): GameState | null {
	const off = typeof type?.name === 'string' ? OFF[type.name] : undefined

	if (off !== undefined) return off

	switch (type?.state) {
		case 'pre':
			return 'scheduled'
		case 'in':
			return 'live'
		case 'post':
			return 'final'
		default:
			return null
	}
}

/** The host of the logos in the feed. */
const LOGO_ORIGIN = 'https://a.espncdn.com'

/** The side of a logo, in pixels: the widest logo of the app at three pixels for each CSS pixel. */
const LOGO_SIZE = '96'

/**
 * A logo of the feed at the size that the app shows. The feed names an image of
 * 500 pixels, and the image service of the same host gives it at a smaller
 * size. A logo of another host stays as it is.
 */
function readLogo(value: unknown): string | null {
	const logo = text(value)

	const url = logo === null ? null : URL.parse(logo)

	if (url?.origin !== LOGO_ORIGIN) return logo

	return `${LOGO_ORIGIN}/combiner/i?${new URLSearchParams({ img: url.pathname, w: LOGO_SIZE, h: LOGO_SIZE })}`
}

/**
 * One side of a competition. The feed gives a score of `0` before kickoff, so
 * only a game in play or over has a score.
 */
function readTeam(competitor: Json, state: GameState): Team | null {
	const team = isRecord(competitor.team) ? competitor.team : null

	const id = text(team?.id)

	const abbreviation = text(team?.abbreviation)

	const name = text(team?.displayName)

	if (id === null || abbreviation === null || name === null) return null

	const points = Number(text(competitor.score) ?? Number.NaN)

	const scored = (state === 'live' || state === 'final') && Number.isFinite(points)

	return {
		id,
		abbreviation,
		name,
		logo: readLogo(team?.logo),
		score: scored ? points : null,
		winner: state === 'final' && competitor.winner === true,
	}
}

/**
 * The line of the first entry of `list`, the odds of a game between the teams
 * `away` and `home`. The feed marks the favorite on the odds of each side, and
 * gives the spread as a signed number.
 */
function readSpread(list: unknown, away: string, home: string): Spread | null {
	const odds = records(list)[0]

	// `Number(null)` is 0, so a missing spread reads as `NaN` and the line is skipped.
	const points = Number(odds?.spread ?? Number.NaN)

	if (odds === undefined || !Number.isFinite(points)) return null

	const homeFavored = isRecord(odds.homeTeamOdds) && odds.homeTeamOdds.favorite === true

	const awayFavored = isRecord(odds.awayTeamOdds) && odds.awayTeamOdds.favorite === true

	if (homeFavored === awayFavored && points !== 0) return null

	return { favorite: awayFavored ? away : home, points: Math.abs(points) }
}

/**
 * The closing line of a game summary response, for a final game between the
 * teams `away` and `home`. The scoreboard drops the odds of a game that is
 * over, and the summary keeps them as they closed.
 */
export function readClosingLine(body: unknown, away: string, home: string): Spread | null {
	return isRecord(body) ? readSpread(body.pickcenter, away, home) : null
}

/** The games of a scoreboard response, in the order of the feed. */
export function readGames(body: unknown): Game[] {
	if (!isRecord(body)) return []

	return records(body.events).flatMap((event): Game[] => {
		const competition = records(event.competitions)[0]

		const id = text(event.id)

		const date = text(event.date)

		const type = statusType(competition?.status ?? event.status)

		const state = readState(type)

		if (competition === undefined || id === null || date === null || state === null) return []

		const competitors = records(competition.competitors)

		const side = (homeAway: string) => {
			const competitor = competitors.find((entry) => entry.homeAway === homeAway)

			return competitor === undefined ? null : readTeam(competitor, state)
		}

		const away = side('away')

		const home = side('home')

		if (away === null || home === null) return []

		return [
			{
				id,
				// Before the league sets the time, the feed gives a date at midnight and marks the time as not valid.
				kickoff: competition.timeValid === false ? null : date,
				state,
				detail: text(type?.shortDetail),
				spread: readSpread(competition.odds, away.id, home.id),
				away,
				home,
			},
		]
	})
}
