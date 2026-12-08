/**
 * Client pagination on a live grid, with {@link PAGE_SIZE} rows on each page.
 * The ui grid pages its full dataset through its `pagination` binding. Three
 * scenarios run:
 *
 * - A mount, which settles when the first rows of the first page paint.
 * - A page flip, which shows the second page and then the first page again.
 * - An asc/desc sort flip on `id`, which settles when the first rows of the
 *   sorted first page paint.
 */

import { compareBenches } from '../compare'
import type { Shipment } from '../fixtures'
import { shipments } from '../fixtures'
import { mountGridBenches, prepareGrids, viewportMarkers } from './grid-harness'
import { PAGE_SIZE, painted } from './grids'
import { WINDOW, benches } from './harness'

const PAGINATED = { paginated: true }

/** Mounts the paginated grid and closes it over a flip to the second page and back. */
function pageFlip(rows: Shipment[]) {
	const first = viewportMarkers(rows)

	const second = [rows[PAGE_SIZE]?.id ?? '', rows[PAGE_SIZE + 8]?.id ?? '']

	return prepareGrids(
		rows,
		(grid, box) => async () => {
			grid.page(1)

			await painted(box, second)

			grid.page(0)

			await painted(box, first)
		},
		PAGINATED,
	)
}

/** Mounts the paginated grid and closes it over an asc/desc sort flip. */
function sortFlip(rows: Shipment[]) {
	const first = viewportMarkers(rows)

	const last = [rows[rows.length - 1]?.id ?? '', rows[rows.length - 9]?.id ?? '']

	return prepareGrids(
		rows,
		(grid, box) => {
			let descending = false

			return async () => {
				descending = !descending

				grid.sort(descending ? 'desc' : 'asc')

				await painted(box, descending ? last : first)
			}
		},
		PAGINATED,
	)
}

const rows10k = shipments(10_000)

const rows100k = shipments(100_000)

const flip10k = await pageFlip(rows10k)

const flip100k = await pageFlip(rows100k)

const sort10k = await sortFlip(rows10k)

const sort100k = await sortFlip(rows100k)

compareBenches(
	'grid paginate · 10,000 rows · mount',
	(bench) => {
		mountGridBenches(bench, rows10k, PAGINATED)
	},
	WINDOW.slow,
)

compareBenches(
	'grid paginate · 100,000 rows · mount',
	(bench) => {
		mountGridBenches(bench, rows100k, PAGINATED)
	},
	WINDOW.slow,
)

compareBenches(
	'grid paginate · 10,000 rows · page flip',
	(bench) => {
		benches(bench, flip10k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid paginate · 100,000 rows · page flip',
	(bench) => {
		benches(bench, flip100k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid paginate · 10,000 rows · sort flip',
	(bench) => {
		benches(bench, sort10k)
	},
	WINDOW.slow,
)

compareBenches(
	'grid paginate · 100,000 rows · sort flip',
	(bench) => {
		benches(bench, sort100k)
	},
	WINDOW.slow,
)
