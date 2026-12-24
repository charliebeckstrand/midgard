/*
 * The run on the screen, kept through a reload. The browser holds the run in a
 * cookie, so the server renders the board with its placed numbers, and the
 * first paint is the final layout (CONVENTIONS §3.13). The deck comes from the
 * seed, so the cookie does not hold the numbers. It holds the slot of each
 * placed number, in the order of the deck, and the level of the CPU.
 */

import type { Difficulty, Game } from './game'
import { DIFFICULTIES, SLOTS, countPlaced, createGame, drawNumber, placeNumber } from './game'

/** A run that a reload restores. */
export type SavedRun = {
	game: Game
	/** The level of the CPU that the run holds. */
	difficulty: Difficulty
}

/** The life of the cookie of a run: one day, in seconds. A closed tab leaves its cookie. */
export const SAVED_RUN_MAX_AGE = 86_400

/** The cookie of the run of `seed` in its mode. Each run has its own cookie, so two tabs keep two runs. */
export function savedRunCookie(seed: string, vsCpu: boolean): string {
	return `numbers-run-${vsCpu ? 'vs-' : ''}${seed}`
}

/** Gives the cookie value of a run, such as `hard.drawn.9-3-12`. */
export function formatSavedRun({ game, difficulty }: SavedRun): string {
	const placed = game.deck
		.slice(0, countPlaced(game.slots))
		.map((value) => game.slots.indexOf(value))

	return [difficulty, game.drawn === null ? 'ready' : 'drawn', placed.join('-')].join('.')
}

/**
 * Gives the run of `seed` from the value of its cookie. It plays the placements
 * again by the rules. A value that is missing, or that the rules refuse, gives
 * no run.
 */
export function parseSavedRun(seed: string, value: string | undefined): SavedRun | undefined {
	const [level, step, placed] = value?.split('.') ?? []

	const difficulty = DIFFICULTIES.find((name) => name === level)

	if (!difficulty || !placed || (step !== 'ready' && step !== 'drawn')) return undefined

	const indexes = placed.split('-').map(Number)

	if (indexes.length > SLOTS) return undefined

	let game = createGame(seed)

	for (const index of indexes) {
		const drawn = drawNumber(game)

		game = placeNumber(drawn, index)

		// The rules refused the slot.
		if (game === drawn) return undefined
	}

	return { game: step === 'drawn' ? drawNumber(game) : game, difficulty }
}
