// @vitest-environment node
import type { ColumnSizingState } from '@tanstack/react-table'
import { constructTable } from '@tanstack/react-table'
import { storeReactivityBindings } from '@tanstack/table-core/store-reactivity-bindings'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { columnSize, columnWidth, columnWidths } from '../../modules/grid/engine/grid-column/width'
import type { GridFeatures } from '../../modules/grid/engine/grid-table/features'
import { gridFeatures } from '../../modules/grid/engine/grid-table/features'
import { toColumnDef } from '../../modules/grid/engine/grid-table/options'

/**
 * The grid holds each width as a value, read from the sizing state it owns. The
 * engine sizes a drag and a nudge from `column.getSize()`. The two must agree
 * on every column, or a drag starts from a width the header does not show.
 */
type Row = { name: string }

const columns: GridColumn<Row>[] = [
	{ id: 'plain', title: 'Plain' },
	{ id: 'sized', title: 'Sized', width: 240 },
	{ id: 'floored', title: 'Floored', width: 30, minWidth: 60 },
	{ id: 'capped', title: 'Capped', width: 500, maxWidth: 320 },
	{ id: 'bounded', title: 'Bounded', minWidth: 80, maxWidth: 200 },
	{ id: 'select', selectable: true },
	{ id: 'actions', actions: () => null },
]

function makeEngine(sizing: ColumnSizingState) {
	// Outside React, the engine takes its reactivity from TanStack Store. In the
	// grid, `useTable` adds this feature.
	const features = { ...gridFeatures, coreReactivityFeature: storeReactivityBindings() }

	return constructTable({
		features: features as GridFeatures,
		data: [] as Row[],
		columns: columns.map(toColumnDef),
		state: { columnSizing: sizing },
	})
}

describe('columnWidth', () => {
	it.each([
		['with no sizing state', {}],
		['with a width inside the bounds', { plain: 90, sized: 300, bounded: 120 }],
		['with a width under the floor', { floored: 10, bounded: 5, actions: 1 }],
		['with a width over the cap', { capped: 900, bounded: 999 }],
	])('agrees with the engine %s', (_, sizing: ColumnSizingState) => {
		const table = makeEngine(sizing)

		for (const col of columns) {
			const id = String(col.id)

			expect(columnWidth(columnSize(col), sizing[id])).toBe(table.getColumn(id)?.getSize())
		}
	})

	it('keys each width by column id', () => {
		const table = makeEngine({ sized: 260 })

		const widths = columnWidths(columns, { sized: 260 })

		expect(widths.get('sized')).toBe(260)

		expect(widths.get('plain')).toBe(table.getColumn('plain')?.getSize())
	})
})
