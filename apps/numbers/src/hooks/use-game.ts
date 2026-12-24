'use client'

import { useState } from 'react'
import type { Difficulty, Game, Status } from '../utilities/game'
import {
	countPlaced,
	createGame,
	drawNumber,
	getStatus,
	isEnded,
	placeNumber,
} from '../utilities/game'
import type { SavedRun } from '../utilities/saved-run'

/** What {@link useGame} gives. */
export type GameControls = {
	game: Game
	status: Status
	/** The level of the CPU in the run. */
	level: Difficulty
	/** Draws the next number. */
	draw: () => void
	/** Puts the drawn number in the slot at `index`. */
	place: (index: number) => void
	/** Starts the run of `seed`. */
	reset: (seed: string) => void
}

/**
 * The state of the run of `seed`, and its actions.
 *
 * With `autoDraw`, the game draws each number itself: at the start of each run,
 * and after each placement. A placement and its draw are one update, so the
 * page never renders the step between them. The caller draws when the setting
 * comes on during a run (`useGameSettingChange`), so a run that the reader left
 * does not draw when its held route shows again. The first
 * draw of the run of the page is in the first state: the deck comes from the
 * seed, so the server render and the hydration have the same drawn number, and
 * the first paint shows it.
 *
 * `difficulty` is the setting of the level of the CPU. The first placement holds
 * the level of the run, and a later change of the setting applies from the next
 * run. Thus a change does not replay the CPU of a run in progress, or change the
 * result of an ended run.
 *
 * `onEnd` gets the game and its level once when a draw or a placement ends the
 * run in a bust or a win. It runs in the action, not in an effect on the status,
 * so a route that shows again does not end its run a second time.
 *
 * `saved` is the run that the page restores after a reload, or none. The first
 * state takes its game and its level, and `onEnd` does not get a restored run
 * that ended before the reload. The first state does not draw in a restored
 * run, because that draw can end the run, and `onEnd` must then get it.
 */
export function useGame(
	seed: string,
	autoDraw: boolean,
	difficulty: Difficulty,
	onEnd?: (game: Game, level: Difficulty) => void,
	saved?: SavedRun,
): GameControls {
	/** Draws the next number of `next` when the setting is on and `next` waits for a draw. */
	const settle = (next: Game) => (autoDraw && getStatus(next) === 'ready' ? drawNumber(next) : next)

	const [game, setGame] = useState(() => saved?.game ?? settle(createGame(seed)))

	// The level of the last placement. A run with no placement takes the setting.
	const [heldLevel, setHeldLevel] = useState(saved?.difficulty ?? difficulty)

	const level = countPlaced(game.slots) > 0 ? heldLevel : difficulty

	const status = getStatus(game)

	/** Sets the next state of a draw or a placement, and gives an ended run to `onEnd`. */
	const advance = (next: Game) => {
		setGame(next)

		if (isEnded(getStatus(next))) onEnd?.(next, level)
	}

	return {
		game,
		status,
		level,
		draw: () => advance(drawNumber(game)),
		place: (index) => {
			setHeldLevel(level)

			advance(settle(placeNumber(game, index)))
		},
		reset: (next) => setGame(settle(createGame(next))),
	}
}
