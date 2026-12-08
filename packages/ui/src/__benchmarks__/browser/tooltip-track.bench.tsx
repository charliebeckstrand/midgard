/**
 * Isolates the point-anchored tooltip's per-open cost: the work the hover
 * sweep can't see, because a sweep holds one tooltip open and never exercises
 * the open/close path. One iteration mounts a `<TooltipPointer>` open at a
 * point, repositions it across `MOVES` moves, then tears it down hard
 * (synchronous cleanup, so `autoUpdate`'s teardown runs without waiting on the
 * exit animation).
 *
 * `track: 'auto'` wires `trackPanel` of the package on every open: the
 * `autoUpdate` of floating-ui, which adds scroll and resize listeners on the
 * overflow ancestors of the panel, and one ResizeObserver on the panel. The
 * point anchor is a virtual element with no context element, so no layout
 * shift observer runs. They are set up on mount and torn down on unmount. `track: 'point'` drops them for a
 * surface that already repositions on each point change. The enter-motion cost
 * is identical for both bars, so it cancels: the gap between them is the
 * observer setup/teardown alone.
 */

import { compareBenches } from '../compare'
import { WINDOW, reactHost } from './harness'
import type { Move, Track } from './tooltip-probe'
import { Probe } from './tooltip-probe'

/** Moves per iteration: enough that any per-move observer work accumulates. */
const MOVES = 8

/** One open → reposition → teardown cycle in a throwaway root. */
function cycle(track: Track) {
	const mounted = reactHost()

	let move: Move = () => {}

	mounted.render(
		<Probe
			track={track}
			register={(next) => {
				move = next
			}}
		/>,
	)

	for (let step = 0; step < MOVES; step++) {
		mounted.flush(() => move(100 + step * 6, 100 + step * 4))
	}

	mounted.destroy()
}

// A cycle runs sub-millisecond, so the default 500ms window already takes
// thousands of samples; a wider one tightens the mean the small delta needs.
compareBenches(
	`tooltip · point-anchored · open + ${MOVES} moves + teardown`,
	(bench) => {
		bench('track: auto (autoUpdate)', () => cycle('auto'))

		bench('track: point', () => cycle('point'))
	},
	WINDOW.settled,
)
