import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Sheet, SheetBody, SheetPanel } from '../../../components/sheet'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { frames, getSlot, present, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * Real-browser check of the `fit` sheet around a `fit` grid. Both halves are
 * measurements (the grid states the width its columns come to, and the panel is
 * built around it) and jsdom lays nothing out, so this is the only place the
 * pair can be seen agreeing.
 *
 * The failure it guards is not a wrong number but an unstable one: a `fill` grid
 * inside a shrink-wrapping panel measures the panel while the panel measures it,
 * and the two settle somewhere new on every render.
 */

type Row = { id: string; name: string }

const ROWS: Row[] = Array.from({ length: 8 }, (_, index) => ({
	id: `r-${index}`,
	name: `Row ${index}`,
}))

/** `count` columns, all reading the same short field, so their width is the headers'. */
function makeColumns(count: number): GridColumn<Row>[] {
	return Array.from({ length: count }, (_, index) => ({
		id: `c-${index}`,
		title: `Column ${index}`,
		value: (row: Row) => row.name,
		cell: (row: Row) => row.name,
	}))
}

/**
 * Opens a fitted sheet around a fitted grid and hands back the panel, the table,
 * and the wrapper that would scroll it sideways: `data-slot="table"`, the
 * `overflow-x-auto` box the table sits in.
 */
async function openSheet(columns: GridColumn<Row>[], label: string) {
	renderUI(
		<Sheet open onOpenChange={() => {}}>
			<SheetPanel width="fit" aria-label={label}>
				<SheetBody>
					<Grid<Row> columns={columns} rows={ROWS} getKey={(row) => row.id} width="fit" />
				</SheetBody>
			</SheetPanel>
		</Sheet>,
	)

	await frames()

	const panel = getSlot(document.body, 'sheet')

	return {
		panel,
		scroll: getSlot(panel, 'table'),
		table: present(panel.querySelector<HTMLElement>('table'), 'grid table'),
	}
}

describe('fit sheet width (real browser)', () => {
	// A `fit` panel is a decision above the `sm` breakpoint; below it a sheet is
	// flush and full-width, because there is no room on a phone for a panel to be
	// narrower than the screen. The suite's own frame is narrower than that, so
	// the case has to state the screen it is about.
	beforeAll(() => page.viewport(1100, 800))

	it('wraps the grid, and leaves it nothing to scroll sideways', async () => {
		const { panel, scroll, table } = await openSheet(makeColumns(2), 'Index')

		// Sized by the table rather than by the screen: the panel clears its content
		// and stops well short of the room it could have taken.
		expect(panel.getBoundingClientRect().width).toBeGreaterThan(table.getBoundingClientRect().width)

		expect(panel.getBoundingClientRect().width).toBeLessThan(window.innerWidth * 0.9)

		// Which is the point of the pair: the columns fit, so nothing scrolls.
		expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth + 1)
	})

	it('stops at the screen less its own inset when the columns cannot fit', async () => {
		// Enough columns that their content cannot fit the screen, so the panel meets
		// its cap and the grid takes the overflow.
		const { panel, scroll } = await openSheet(makeColumns(24), 'Wide')

		const box = panel.getBoundingClientRect()

		// The inset it floats on, kept on both sides rather than running the far edge
		// off the other side of the screen.
		expect(box.left).toBeGreaterThan(0)

		expect(box.width).toBeLessThanOrEqual(window.innerWidth - box.left * 2 + 1)

		// The columns genuinely do not fit, so the grid scrolls. That is the honest
		// outcome at this width, not a defect.
		expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth)
	})
})

describe('cross-docked sheet geometry (real browser)', () => {
	// The width caps start at the `sm` breakpoint, so the case states a screen
	// above it. Below `sm`, every sheet is full-width.
	beforeAll(() => page.viewport(1100, 800))

	it.each(['top', 'bottom'] as const)(
		'spans the screen less its insets, with its %s grip on one edge',
		async (side) => {
			renderUI(
				<Sheet open onOpenChange={() => {}}>
					<SheetPanel handle side={side} aria-label="Banner">
						<SheetBody>
							{/* Content with height, so a cover over the panel is taller than a strip. */}
							<div className="h-96">Body</div>
						</SheetBody>
					</SheetPanel>
				</Sheet>,
			)

			await frames()

			const panel = getSlot(document.body, 'sheet').getBoundingClientRect()

			const handle = getSlot(document.body, 'sheet-handle').getBoundingClientRect()

			// No width step caps a sheet docked across, the default `md` included. It
			// floats from `sm`, so it keeps the same inset from each side.
			expect(panel.left).toBeGreaterThan(0)

			expect(panel.width).toBeNear(window.innerWidth - panel.left * 2, HALF_PIXEL)

			// The grip is a strip on the edge, not a cover over the whole panel.
			expect(handle.height).toBeLessThan(panel.height / 2)
		},
	)
})
