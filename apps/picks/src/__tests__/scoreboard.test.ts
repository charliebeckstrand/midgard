import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Game } from '../types'
import { game } from './fixtures'

// Next keeps the shortest life of all the `cacheLife` calls in one cache scope.
// So each case expects exactly one call: a second call with a shorter life
// changes the life of an answer.
const { cacheLife, readGames } = vi.hoisted(() => ({
	cacheLife: vi.fn(),
	readGames: vi.fn<() => Game[]>(),
}))

vi.mock('next/cache', () => ({ cacheLife }))

vi.mock('../server/espn-scoreboard', async (importActual) => ({
	...(await importActual<typeof import('../server/espn-scoreboard')>()),
	readGames,
}))

const { getWeekGames, inPlay, playStart } = await import('../server/scoreboard')

const KICKOFF = '2026-09-13T17:00Z'

const MINUTE = 60_000

/** Reads a week of `games` at `now`. */
async function readWeekAt(games: Game[], now: number): Promise<void> {
	vi.setSystemTime(now)

	readGames.mockReturnValue(games)

	await getWeekGames(2026, 2)
}

beforeEach(() => {
	vi.useFakeTimers()

	vi.stubGlobal('fetch', async () => Response.json({}))
})

afterEach(() => {
	vi.useRealTimers()
})

describe('getWeekGames', () => {
	const kickoff = Date.parse(KICKOFF)

	const scheduled = game({ kickoff: KICKOFF })

	it.for<[string, Game[], number, string]>([
		['holds a week in play for minutes', [game({ state: 'live' }), scheduled], kickoff, 'minutes'],
		['holds a week that is over for days', [game({ state: 'final' })], kickoff, 'days'],
		[
			'holds a week for hours while its next kickoff is more than an hour away',
			[scheduled],
			kickoff - 61 * MINUTE,
			'hours',
		],
		[
			'holds a week for minutes once its next kickoff is within an hour',
			[scheduled],
			kickoff - 30 * MINUTE,
			'minutes',
		],
		[
			'holds a week for minutes when a kickoff passed and the feed still says scheduled',
			[game({ state: 'final' }), scheduled],
			kickoff + MINUTE,
			'minutes',
		],
	])('%s', async ([, games, now, life]) => {
		await readWeekAt(games, now)

		expect(cacheLife).toHaveBeenCalledExactlyOnceWith(life)
	})
})

describe('a read of the scoreboard', () => {
	// Fake timers do not reach the timer of `AbortSignal.timeout`, so the case
	// aborts the signal itself.
	it('fails when the feed answers late, so a feed that hangs does not hold the page', async () => {
		const deadline = new AbortController()

		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)

		vi.stubGlobal(
			'fetch',
			(_url: string, init?: RequestInit) =>
				new Promise((_resolve, reject) => {
					if (init?.signal == null) reject(new Error('The read has no time limit.'))

					init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
				}),
		)

		const read = getWeekGames(2026, 2)

		deadline.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

		await expect(read).rejects.toThrow('The operation was aborted due to timeout')

		expect(timeout).toHaveBeenCalledExactlyOnceWith(15_000)
	})
})

describe('inPlay', () => {
	const kickoff = Date.parse(KICKOFF)

	it('holds within the hour before a kickoff, so the week page refreshes from kickoff', () => {
		expect(inPlay([game({ kickoff: KICKOFF })], kickoff - 30 * MINUTE)).toBe(true)
	})

	it('does not hold for a game with no kickoff time', () => {
		expect(inPlay([game({ kickoff: null })], kickoff)).toBe(false)
	})

	it('does not hold while the next kickoff is more than an hour away, or after the last game', () => {
		expect(inPlay([game({ kickoff: KICKOFF })], kickoff - 61 * MINUTE)).toBe(false)

		expect(inPlay([game({ state: 'final' })], kickoff)).toBe(false)
	})
})

describe('playStart', () => {
	it('is an hour before the first kickoff of a scheduled game', () => {
		const later = game({ kickoff: '2026-09-14T17:00Z' })

		const over = game({ state: 'final', kickoff: '2026-09-10T17:00Z' })

		expect(playStart([later, game({ kickoff: KICKOFF }), over])).toBe(
			Date.parse(KICKOFF) - 60 * MINUTE,
		)
	})

	it('skips a kickoff that is not set', () => {
		const unset = game({ kickoff: null })

		expect(playStart([unset, game({ kickoff: KICKOFF })])).toBe(Date.parse(KICKOFF) - 60 * MINUTE)

		expect(playStart([unset])).toBeUndefined()
	})

	it('skips a kickoff that is not a date', () => {
		const unknown = game({ kickoff: 'TBD' })

		expect(playStart([unknown, game({ kickoff: KICKOFF })])).toBe(Date.parse(KICKOFF) - 60 * MINUTE)

		expect(playStart([unknown])).toBeUndefined()
	})

	it('is undefined when no game is scheduled', () => {
		expect(playStart([game({ state: 'final' })])).toBeUndefined()
	})
})
