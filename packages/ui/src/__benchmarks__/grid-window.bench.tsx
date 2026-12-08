/**
 * The client-grouped and master-detail bodies under `virtualize`. Each body
 * windows one item list through the measured path of `useVirtualWindow`. The
 * mount scenarios time one mount plus teardown per iteration. The toggle
 * scenarios time one group toggle, or one detail toggle, on a mounted grid.
 *
 * jsdom lays nothing out, and a window over a zero-height viewport holds no
 * rows. `modelLayout` from the harness gives the scroller a viewport and each
 * row a height, as `chat-render.bench.tsx` does for the transcript. The model patches
 * `HTMLElement.prototype`, so it lives in this file alone and the flat-body
 * scenarios of `grid.bench.tsx` keep the jsdom layout they measured before.
 */

import { act } from '@testing-library/react'
import { Grid } from '../modules/grid'
import type { GridColumn } from '../modules/grid/types'
import { compareBenches } from './compare'
import type { Shipment } from './fixtures'
import { shipmentColumns, shipmentKey, shipments } from './fixtures'
import { modelLayout, mountBenches, persistentTree } from './harness'

/** The modeled viewport of the grid scroller, in pixels. */
const VIEWPORT = 600

/** The modeled height of each row, in pixels. It matches the snug estimate. */
const ROW = 44

/** The modeled height of each detail panel, in pixels. */
const DETAIL = 150

// The scroller has a fixed viewport, each window row has the row height, and
// each detail panel has a fixed height.
modelLayout({
	isScroller: (element) => element.dataset.slot === 'grid-scroll',
	viewport: VIEWPORT,
	width: 1000,
	rowHeight: (element) => {
		if (element.tagName !== 'TR' || !element.hasAttribute('data-index')) return 0

		return element.hasAttribute('data-detail-row') ? DETAIL : ROW
	},
})

const COLUMNS = shipmentColumns()

const EXPANDER: GridColumn<Shipment>[] = [{ id: 'expand', expander: true }, ...COLUMNS]

const SIZES = [1_000, 5_000, 10_000] as const

const CASES = SIZES.map((size) => ({
	label: `${size.toLocaleString('en-US')} rows`,
	rows: shipments(size),
}))

const detail = (row: Shipment) => <div>Detail for {row.reference}</div>

function grouped(rows: Shipment[]) {
	return (
		<Grid
			columns={COLUMNS}
			rows={rows}
			getKey={shipmentKey}
			groupBy={{ value: 'carrier' }}
			virtualize
			maxHeight="600px"
		/>
	)
}

function masterDetail(rows: Shipment[]) {
	return (
		<Grid
			columns={EXPANDER}
			rows={rows}
			getKey={shipmentKey}
			expandable={{ render: detail }}
			virtualize
			maxHeight="600px"
		/>
	)
}

/** Finds the toggle a scenario clicks, and fails when the window holds no rows. */
function toggleIn(container: HTMLElement, selector: string): HTMLElement {
	const toggle = container.querySelector<HTMLElement>(selector)

	if (!toggle) throw new Error(`the window rendered no toggle (${selector})`)

	return toggle
}

compareBenches('Grid · grouped · virtualize (modeled 600px viewport)', (bench) => {
	mountBenches(
		bench,
		CASES,
		({ label }) => `mount ${label}`,
		({ rows }) => grouped(rows),
	)

	for (const { label, rows } of CASES) {
		// Each iteration toggles the first group, so the runs alternate a collapse
		// and an expand.
		persistentTree(bench, grouped(rows), (container) =>
			toggleIn(container, '[data-group-row] button'),
		).bench(`toggle ${label}`, (toggle) => act(() => toggle.click()))
	}
})

compareBenches('Grid · master-detail · virtualize (modeled 600px viewport)', (bench) => {
	mountBenches(
		bench,
		CASES,
		({ label }) => `mount ${label}`,
		({ rows }) => masterDetail(rows),
	)

	for (const { label, rows } of CASES) {
		// Each iteration toggles the first panel, so the runs alternate an open and
		// a close. A windowed body mounts a panel only while it is open, so a closed
		// expander has no `aria-controls`. Thus the selector finds the expander by
		// `aria-expanded`.
		persistentTree(bench, masterDetail(rows), (container) =>
			toggleIn(container, 'button[aria-expanded]'),
		).bench(`toggle ${label}`, (toggle) => act(() => toggle.click()))
	}
})
