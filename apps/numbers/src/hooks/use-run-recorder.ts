'use client'

import type { User } from 'auth'
import type { Mode } from '../api/stats-api'
import { useRecordResult } from '../queries/stats-queries'
import type { Difficulty, Game } from '../utilities/game'
import { SLOTS, countPlaced, getOutcome, getStatus, isEnded, playCpu } from '../utilities/game'

/**
 * Gives the function that counts a finished run toward the stats of `user`.
 * The score is the count of the filled slots. A vs CPU run also sends whether
 * it beat the CPU at the level of the run, which gives the Win % of the stats.
 * A run that a Reset ends has no outcome, and does not beat the CPU. A run
 * counts only for a user with a verified email, because the gateway refuses the
 * write of any other reader.
 */
export function useRunRecorder(
	user: User | undefined,
	mode: Mode,
): (game: Game, level: Difficulty) => void {
	const { mutate } = useRecordResult()

	return (game, level) => {
		if (!user?.is_verified) return

		const result = {
			seed: game.seed,
			score: countPlaced(game.slots),
			mode,
		}

		if (mode === 'solo') {
			mutate(result)

			return
		}

		const beatCpu =
			isEnded(getStatus(game)) && getOutcome(game, playCpu(game.seed, SLOTS, level)) === 'win'

		mutate({ ...result, beatCpu })
	}
}
