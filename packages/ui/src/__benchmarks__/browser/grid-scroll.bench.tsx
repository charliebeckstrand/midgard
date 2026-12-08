/**
 * Scroll-sweep cost on a live grid: the virtualization stress that decides
 * whether a hundred-thousand-row grid feels instant. Each iteration steps
 * the scroll container from top to bottom and back in `STEPS` even jumps,
 * yielding one animation frame per step so the scroll handler, the window
 * recompute, and the row recycling land inside the timed region, then
 * settles until the terminal rows actually paint: a grid may leave blanks
 * mid-flight, but the sweep is not over until the far end is drawn.
 */

import { compareBenches } from '../compare'
import type { Shipment } from '../fixtures'
import { shipments } from '../fixtures'
import { prepareGrids } from './grid-harness'
import { painted } from './grids'
import { WINDOW, benches, frame } from './harness'

const STEPS = 12

/** Puts the scroller at step `step` of `STEPS` and settles one frame. */
async function jump(scroller: HTMLElement, step: number) {
	scroller.scrollTop = ((scroller.scrollHeight - scroller.clientHeight) * step) / STEPS

	await frame()
}

/** Mounts the grid and closes it over a full round trip. */
function roundTrip(rows: Shipment[]) {
	const top = [rows[0]?.id ?? '']

	const bottom = [rows[rows.length - 1]?.id ?? '']

	return prepareGrids(rows, (grid, box) => {
		const scroller = grid.scroller()

		return async () => {
			for (let step = 1; step <= STEPS; step++) await jump(scroller, step)

			await painted(box, bottom)

			for (let step = STEPS - 1; step >= 0; step--) await jump(scroller, step)

			await painted(box, top)
		}
	})
}

const rows10k = await roundTrip(shipments(10_000))

const rows100k = await roundTrip(shipments(100_000))

compareBenches(
	'grid scroll · 10,000 rows · full round trip',
	(bench) => {
		benches(bench, rows10k)
	},
	WINDOW.settled,
)

compareBenches(
	'grid scroll · 100,000 rows · full round trip',
	(bench) => {
		benches(bench, rows100k)
	},
	WINDOW.settled,
)
