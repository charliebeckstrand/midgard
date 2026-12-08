/**
 * Quick-filter cost on a live grid: the search-as-you-type path. Each
 * iteration applies a term through the `search` binding of the ui grid,
 * settles until the surviving rows paint, then clears it and settles until the
 * full set is back, so a sample covers both the narrowing and the widening a
 * keystroke and a backspace produce.
 *
 * The search scans all eight columns: the ui grid searches the columns that
 * declare a `value` accessor, and each bench column declares one.
 *
 * The terms are drawn from the fixture's own carrier names, so each one
 * survives on a predictable share of the rows: a term matching nothing would
 * measure an empty render rather than a filter.
 *
 * A second scenario runs the same cycle on a grid that sorts on `id` in
 * descending order. The search and the sort then work together on each
 * keystroke.
 */

import { compareBenches } from '../compare'
import type { Shipment } from '../fixtures'
import { shipments } from '../fixtures'
import { prepareGrids, viewportMarkers } from './grid-harness'
import { painted } from './grids'
import { WINDOW, benches } from './harness'

/** Carriers the fixture assigns, cycled so no iteration repeats the last term. */
const TERMS = ['Globex', 'Initech', 'Umbrella'] as const

/**
 * Mounts the grid and closes it over an apply-then-clear filter cycle. With
 * `sorted`, the grid first sorts on `id` in descending order.
 */
function filterCycle(rows: Shipment[], sorted = false) {
	// The rows in the order that the grid shows them.
	const shown = sorted ? rows.toReversed() : rows

	const full = viewportMarkers(shown)

	// The first row each term leaves, so the probe waits on a real survivor
	// rather than on the term appearing in the search box. A term the fixture
	// never assigned would settle on an empty grid and measure nothing, so it
	// fails here instead.
	const survivors = TERMS.map((term) => {
		const survivor = shown.find((row) => row.carrier === term)

		if (!survivor) throw new Error(`grid filter bench found no row carried by ${term}`)

		return survivor.id
	})

	return prepareGrids(rows, (grid, box) => {
		if (sorted) grid.sort('desc')

		let step = 0

		return async () => {
			const index = step++ % TERMS.length

			grid.search(TERMS[index] as string)

			await painted(box, [survivors[index] as string])

			grid.search('')

			await painted(box, full)
		}
	})
}

const rows10k = await filterCycle(shipments(10_000))

const rows100k = await filterCycle(shipments(100_000))

const sorted10k = await filterCycle(shipments(10_000), true)

const sorted100k = await filterCycle(shipments(100_000), true)

compareBenches(
	'grid filter · 10,000 rows · quick filter + clear',
	(bench) => {
		benches(bench, rows10k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid filter · 100,000 rows · quick filter + clear',
	(bench) => {
		benches(bench, rows100k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid filter · 10,000 rows · quick filter + clear · sorted',
	(bench) => {
		benches(bench, sorted10k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid filter · 100,000 rows · quick filter + clear · sorted',
	(bench) => {
		benches(bench, sorted100k)
	},
	WINDOW.slow,
)
