import { describe, expect, it } from 'vitest'
import { SLOTS, createGame, drawNumber, placeNumber, playCpu } from '../utilities/game'
import { formatSavedRun, parseSavedRun, savedRunCookie } from '../utilities/saved-run'

/** A run of the seed `charlie` with its first number in slot 10, which waits for a draw. */
const ready = placeNumber(drawNumber(createGame('charlie')), 9)

describe('savedRunCookie', () => {
	it('gives each run and each mode its own cookie', () => {
		expect(savedRunCookie('charlie', false)).toBe('numbers-run-charlie')

		expect(savedRunCookie('charlie', true)).toBe('numbers-run-vs-charlie')
	})
})

describe('parseSavedRun', () => {
	it.each([
		['a run that waits for a draw', ready],
		['a run with a drawn number', drawNumber(ready)],
		['a bust', playCpu('charlie', SLOTS, 'hard')],
	])('gives back the run of formatSavedRun: %s', (_, game) => {
		const run = { game, difficulty: 'hard' } as const

		expect(parseSavedRun('charlie', formatSavedRun(run))).toEqual(run)
	})

	it.each([
		['no value', undefined],
		['no placement', 'hard.drawn.'],
		['an unknown level', 'expert.drawn.9'],
		['an unknown step', 'hard.other.9'],
		['a slot that is not a number', 'hard.drawn.x'],
		['a slot out of the column', 'hard.drawn.20'],
		['a slot that holds a number', 'hard.drawn.9-9'],
		[
			'more placements than slots',
			`hard.drawn.${Array.from({ length: 21 }, (_, i) => i).join('-')}`,
		],
	])('gives no run for %s', (_, value) => {
		expect(parseSavedRun('charlie', value)).toBeUndefined()
	})
})
