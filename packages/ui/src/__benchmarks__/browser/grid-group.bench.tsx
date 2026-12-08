/**
 * Client grouping on a live grid: the ui grid groups the rows by carrier,
 * with every group open.
 *
 * Three scenarios run:
 *
 * - A mount, which settles when the first rows paint.
 * - An asc/desc sort flip on `id`, which sorts the rows of each group.
 * - A quick filter applied and cleared, which changes the rows of each group.
 */

import type { Bench } from 'vitest'
import { compareBenches } from '../compare'
import type { Shipment } from '../fixtures'
import { shipments } from '../fixtures'
import { prepareGrids } from './grid-harness'
import { GRID_HEIGHT, GRID_WIDTH, grids, painted } from './grids'
import { WINDOW, benches, host } from './harness'

const GROUPED = { grouped: true }

/** The first row of the first group, in the order of the data and in reverse. */
function firstOfGroup(rows: Shipment[]): { asc: string; desc: string } {
	const carrier = rows[0]?.carrier

	const members = rows.filter((row) => row.carrier === carrier)

	return { asc: members[0]?.id ?? '', desc: members.at(-1)?.id ?? '' }
}

/**
 * Registers one mount, paint, and unmount bench for each grid. It settles on
 * the first row of the first group, since the rows of the data fall in many
 * groups.
 */
function mountBenches(bench: Bench, rows: Shipment[]) {
	const marker = firstOfGroup(rows).asc

	const box = host({ width: GRID_WIDTH, height: GRID_HEIGHT })

	for (const subject of grids()) {
		bench(subject.name, async () => {
			const grid = subject.mount(box, rows, GROUPED)

			await painted(box, [marker])

			grid.destroy()
		})
	}
}

/** Mounts the grid and closes it over an asc/desc sort flip. */
function sortFlip(rows: Shipment[]) {
	const first = firstOfGroup(rows)

	return prepareGrids(
		rows,
		(grid, box) => {
			let descending = false

			return async () => {
				descending = !descending

				grid.sort(descending ? 'desc' : 'asc')

				await painted(box, [descending ? first.desc : first.asc])
			}
		},
		GROUPED,
	)
}

/**
 * Mounts the grid and closes it over a quick filter that it applies and
 * clears. The clear settles on the first row of the first group, which the
 * filter removes.
 */
function filterCycle(rows: Shipment[]) {
	const first = firstOfGroup(rows).asc

	const survivor = rows.find((row) => row.carrier === 'Globex')?.id

	if (!survivor) throw new Error('grid group bench found no row carried by Globex')

	// A first group of Globex would show its first row through the filter, and the
	// clear would then settle at once and measure nothing.
	if (rows[0]?.carrier === 'Globex') throw new Error('grid group bench starts with Globex')

	return prepareGrids(
		rows,
		(grid, box) => async () => {
			grid.search('Globex')

			await painted(box, [survivor])

			grid.search('')

			await painted(box, [first])
		},
		GROUPED,
	)
}

const rows10k = shipments(10_000)

const rows100k = shipments(100_000)

const sort100k = await sortFlip(rows100k)

const filter100k = await filterCycle(rows100k)

compareBenches(
	'grid group · 10,000 rows · mount',
	(bench) => mountBenches(bench, rows10k),
	WINDOW.slow,
)

compareBenches(
	'grid group · 100,000 rows · mount',
	(bench) => mountBenches(bench, rows100k),
	WINDOW.slow,
)

compareBenches(
	'grid group · 100,000 rows · sort flip',
	(bench) => {
		benches(bench, sort100k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid group · 100,000 rows · quick filter + clear',
	(bench) => {
		benches(bench, filter100k)
	},
	WINDOW.slow,
)
