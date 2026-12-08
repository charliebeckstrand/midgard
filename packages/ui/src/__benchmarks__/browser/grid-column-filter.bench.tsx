/**
 * Column-filter cost on a live grid. Each iteration applies a `contains`
 * filter to the carrier column through the `columnFilters` binding of the ui
 * grid. It settles until the surviving rows paint. Then it clears the filter
 * and settles until the full set is back. A sample therefore covers the
 * narrowing and the widening of one filter edit.
 *
 * The grid mounts with a filterable carrier column. The terms come from
 * the carrier names of the fixture, so each term keeps a known share of the
 * rows.
 */

import { compareBenches } from '../compare'
import type { Shipment } from '../fixtures'
import { shipments } from '../fixtures'
import { prepareGrids, viewportMarkers } from './grid-harness'
import { painted } from './grids'
import { WINDOW, benches } from './harness'

/** Carriers the fixture assigns, cycled so no iteration repeats the last term. */
const TERMS = ['Globex', 'Initech', 'Umbrella'] as const

/** Mounts the grid and closes it over an apply-then-clear filter cycle. */
function filterCycle(rows: Shipment[]) {
	const full = viewportMarkers(rows)

	// The first row that each term keeps, so the probe waits on a real survivor.
	// A term that the fixture never assigned stops the bench here.
	const survivors = TERMS.map((term) => {
		const survivor = rows.find((row) => row.carrier === term)

		if (!survivor) throw new Error(`grid column filter bench found no row carried by ${term}`)

		return survivor.id
	})

	return prepareGrids(
		rows,
		(grid, box) => {
			let step = 0

			return async () => {
				const index = step++ % TERMS.length

				grid.filter(TERMS[index] as string)

				await painted(box, [survivors[index] as string])

				grid.filter('')

				await painted(box, full)
			}
		},
		{ filterable: true },
	)
}

const rows10k = await filterCycle(shipments(10_000))

const rows100k = await filterCycle(shipments(100_000))

compareBenches(
	'grid column filter · 10,000 rows · carrier filter + clear',
	(bench) => {
		benches(bench, rows10k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid column filter · 100,000 rows · carrier filter + clear',
	(bench) => {
		benches(bench, rows100k)
	},
	WINDOW.slow,
)
