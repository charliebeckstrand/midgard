/**
 * The dashboard grid profile: large row counts, virtualization, and the
 * feature columns a data table wears, the sizes `grid-inline.bench.tsx`
 * deliberately does not cover. Mount scenarios time one mount plus teardown per
 * iteration; the toggle scenarios re-render a mounted grid, so a regression
 * there is reconciliation, not mount.
 */

import { Grid } from '../modules/grid'
import type { GridSortState } from '../modules/grid/engine/grid-sort/state'
import type { GridColumn } from '../modules/grid/types'
import { compareBenches } from './compare'
import type { Shipment } from './fixtures'
import { shipmentColumns, shipmentKey, shipments } from './fixtures'
import { mountBench, mountBenches, rerenderBench } from './harness'

// A ui column renders nothing without a `cell`, so each column renders its
// field as text, as an app does.
const COLUMNS = shipmentColumns((id) => ({
	sortable: id === 'origin' || id === 'destination' || id === 'loads',
	cell: (row) => String(row[id]),
}))

/** The same set fronted by a selection checkbox column. */
const SELECTABLE: GridColumn<Shipment>[] = [
	{ id: '__select', title: '', selectable: true },
	...COLUMNS,
]

/** Toggles per re-render iteration: enough that per-toggle work outruns the harness. */
const TOGGLES = 5

// `shipments` is memoized per (count, seed), so every call below hands back the
// same array: no aliasing needed to keep the fixture out of the timed region.

compareBenches('Grid · initial render (un-windowed)', (bench) => {
	// Stops at a thousand rows on purpose. An un-windowed grid mounts every row,
	// so the 5,000- and 10,000-row rungs this describe used to carry held most of
	// the time of the suite to measure a configuration nothing ships: past a
	// screenful the module virtualizes, and the virtualized describe below covers
	// exactly those two sizes in a fraction of that time. What is left here is
	// the range a grid genuinely renders un-windowed.
	mountBenches(
		bench,
		[shipments(100), shipments(1_000)],
		(rows) => `${rows.length.toLocaleString()} rows × 8 cols`,
		(rows) => <Grid columns={COLUMNS} rows={rows} getKey={shipmentKey} />,
	)
})

compareBenches('Grid · with selection column', (bench) => {
	const rows = shipments(1_000)

	// The selection sets are built here, not in the element factory: the factory
	// runs inside the timed region, so an `all selected` rung would rebuild a
	// thousand-entry Set on every sample and charge the grid for it.
	mountBenches(
		bench,
		[
			{
				label: '10% pre-selected',
				selection: new Set(rows.filter((_, index) => index % 10 === 0).map(shipmentKey)),
			},
			{ label: 'all selected', selection: new Set(rows.map(shipmentKey)) },
		],
		({ label }) => `1,000 rows · ${label}`,
		({ selection }) => (
			<Grid
				columns={SELECTABLE}
				rows={rows}
				getKey={shipmentKey}
				selection={{ value: selection }}
			/>
		),
	)
})

compareBenches('Grid · column-order logic (visibleColumns memo)', (bench) => {
	// The row-mapping and visibleColumns computation happen on every render.
	// Isolate by rendering a minimal row set but varying column config.
	const manyColumns: GridColumn<Shipment>[] = Array.from({ length: 40 }, (_, index) => ({
		id: `col-${index}`,
		title: `Col ${index}`,
		cell: (row) => row.id,
	}))

	const hidden = new Set<string | number>(manyColumns.slice(0, 20).map((column) => column.id))

	const order = manyColumns.map((column) => column.id).reverse()

	const rows = shipments(100)

	mountBench(bench, '40 columns · half hidden · reversed order · 100 rows', () => (
		<Grid
			columns={manyColumns}
			rows={rows}
			getKey={shipmentKey}
			columnOrder={{ value: order }}
			columnManager={{ hidden }}
		/>
	))
})

compareBenches('Grid · virtualized initial render', (bench) => {
	// Where the large row counts live: a windowed grid mounts a screenful
	// whatever the dataset, so these two rungs cover 1k and 10k for a fraction
	// of what the un-windowed mounts above would charge for the same sizes.
	mountBenches(
		bench,
		[shipments(1_000), shipments(10_000)],
		(rows) => `${rows.length.toLocaleString()} rows × 8 cols · virtualize`,
		(rows) => (
			<Grid columns={COLUMNS} rows={rows} getKey={shipmentKey} virtualize maxHeight="600px" />
		),
	)
})

compareBenches('Grid · rerender after sort toggle (1,000 rows · truncating)', (bench) => {
	// Every data cell truncates by default (`truncate`), so each visible cell
	// mounts a `GridCellContent`. This exercises the path the performance audit
	// flagged: a sort change must not re-render every truncating cell. Each cell
	// reads the drag state from the settle store, not the table-wide value that
	// the sort lives in.
	const rows = shipments(1_000)

	const sorted = (direction: GridSortState['direction']) => (
		<Grid
			columns={COLUMNS}
			rows={rows}
			getKey={shipmentKey}
			resizable
			sort={{ value: [{ column: 'origin', direction }] }}
		/>
	)

	rerenderBench(
		bench,
		`${TOGGLES} toggles/iter`,
		() => sorted('asc'),
		(rerender, iteration) => {
			for (let toggle = 0; toggle < TOGGLES; toggle++) {
				rerender(sorted((iteration + toggle) % 2 === 0 ? 'desc' : 'asc'))
			}
		},
	)
})

compareBenches('Grid · rerender after selection toggle (1,000 rows)', (bench) => {
	const rows = shipments(1_000)

	const selected = (selection: Set<string | number>) => (
		<Grid columns={SELECTABLE} rows={rows} getKey={shipmentKey} selection={{ value: selection }} />
	)

	// The keys each iteration toggles, spread across the dataset.
	const keys = Array.from({ length: TOGGLES }, (_, index) =>
		shipmentKey(rows[index * 100] as Shipment),
	)

	let selection = new Set<string | number>()

	rerenderBench(
		bench,
		`${TOGGLES} toggles/iter`,
		() => {
			selection = new Set()

			return selected(selection)
		},
		(rerender, iteration) => {
			// Select on even iterations, deselect on odd, so the selection stays
			// bounded at `TOGGLES` rather than growing until every row is selected
			// and the bench measures a different grid than it started on.
			const add = iteration % 2 === 0

			for (const key of keys) {
				// A fresh Set per toggle, the way a controlled consumer hands one down:
				// an in-place mutation would keep the same reference and let every
				// selection-reading memo bail, measuring nothing.
				selection = new Set(selection)

				if (add) selection.add(key)
				else selection.delete(key)

				rerender(selected(selection))
			}
		},
	)
})
