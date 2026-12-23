import { describe, expect, it } from 'vitest'
import { isLocked, kickedOff, mergePicks, nextLock, weekClosed } from '../utilities/locks'
import { game, team } from './fixtures'

const KICKOFF = Date.parse('2026-09-10T00:20Z')

const LATER = Date.parse('2026-09-14T17:00Z')

const before = KICKOFF - 1

const after = KICKOFF + 1

const open = game({ id: 'g1', kickoff: '2026-09-10T00:20Z' })

const later = game({ id: 'g2', kickoff: '2026-09-14T17:00Z' })

describe('isLocked', () => {
	it('locks a game at its kickoff, whatever the cached state says', () => {
		expect(isLocked(open, before)).toBe(false)

		expect(isLocked(open, KICKOFF)).toBe(true)
	})

	it('locks a game with no kickoff time only by its state', () => {
		expect(isLocked(game({ kickoff: null }), after)).toBe(false)

		expect(isLocked(game({ kickoff: null, state: 'live' }), before)).toBe(true)
	})

	it('locks a game that is in play', () => {
		expect(isLocked(game({ state: 'live', kickoff: '2099-01-01T00:00Z' }), before)).toBe(true)
	})
})

describe('kickedOff', () => {
	it('holds from the first kickoff of the week', () => {
		expect(kickedOff([open, later], before)).toBe(false)

		expect(kickedOff([open, later], after)).toBe(true)
	})

	it.for(['postponed', 'canceled'] as const)('does not count a %s game', (state) => {
		expect(kickedOff([game({ id: 'g1', state }), later], after)).toBe(false)
	})
})

describe('nextLock', () => {
	it('gives the first kickoff, in any order of the games', () => {
		expect(nextLock([later, open], before)).toBe(open.kickoff)
	})

	it('skips a game that is locked or off', () => {
		expect(nextLock([open, later], after)).toBe(later.kickoff)

		expect(nextLock([game({ state: 'postponed' }), later], before)).toBe(later.kickoff)
	})

	it('skips a game with no kickoff time', () => {
		expect(nextLock([game({ kickoff: null }), later], before)).toBe(later.kickoff)
	})

	it('is null when every game is locked or has no kickoff time', () => {
		expect(nextLock([open, game({ kickoff: null })], after)).toBeNull()
	})
})

describe('weekClosed', () => {
	it('holds once every game of the week is locked', () => {
		expect(weekClosed([open, later], after)).toBe(false)

		expect(weekClosed([open, later], LATER)).toBe(true)
	})
})

describe('mergePicks', () => {
	const home = open.home.id

	const away = open.away.id

	it('keeps the stored pick of a locked game and takes the submitted pick of an open one', () => {
		const stored = { g1: { team: home, line: 0 } }

		const result = mergePicks([open, later], stored, { g1: away, g2: later.away.id }, after)

		expect(result).toEqual({
			picks: { g1: { team: home, line: 0 }, g2: { team: later.away.id, line: null } },
		})
	})

	it('keeps the saved line of an open pick whose team did not change', () => {
		const moved = game({ id: 'g1', spread: { favorite: home, points: 3 } })

		const stored = { g1: { team: away, line: 7 } }

		expect(mergePicks([moved], stored, { g1: away }, before)).toEqual({
			picks: { g1: { team: away, line: 7 } },
		})
	})

	it('saves a pick without a line while the line is pending', () => {
		expect(mergePicks([open], {}, { g1: away }, before)).toEqual({
			picks: { g1: { team: away, line: null } },
		})
	})

	it('saves the line of the picked team now', () => {
		const lined = game({ id: 'g1', spread: { favorite: home, points: 3.5 } })

		expect(mergePicks([lined], {}, { g1: away }, before)).toEqual({
			picks: { g1: { team: away, line: 3.5 } },
		})
	})

	it('drops the pick of an open game the submission leaves out', () => {
		expect(mergePicks([open], { g1: { team: home, line: 0 } }, {}, before)).toEqual({ picks: {} })
	})

	it('refuses a game that is not in the week', () => {
		expect(mergePicks([open], {}, { g9: home }, before)).toEqual({
			error: 'No game g9 in this week.',
		})
	})

	it('refuses a team that does not play in the game', () => {
		const other = team({ id: '99' })

		expect(mergePicks([open], {}, { g1: other.id }, before)).toEqual({
			error: 'Team 99 does not play in game g1.',
		})
	})
})
