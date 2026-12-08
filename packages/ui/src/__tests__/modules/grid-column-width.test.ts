// @vitest-environment node
import type { ColumnSizingState } from '@tanstack/react-table'
import { columnSizingFeature, constructTable, tableFeatures } from '@tanstack/react-table'
import { storeReactivityBindings } from '@tanstack/table-core/store-reactivity-bindings'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { columnSize, columnWidth, columnWidths } from '../../modules/grid/engine/grid-column/width'

/**
 * The grid sized its columns with TanStack Table before, and the widths must
 * keep the same rules. A reference table with the column sizing feature of
 * TanStack, over the size and bounds of each column, is the oracle.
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

const referenceFeatures = tableFeatures({
	columnSizingFeature,
	// Outside React, the reference table takes its reactivity from TanStack Store.
	coreReactivityFeature: storeReactivityBindings(),
})

function makeReference(sizing: ColumnSizingState) {
	return constructTable({
		features: referenceFeatures,
		data: [] as Row[],
		columns: columns.map((col) => ({ id: String(col.id), ...columnSize(col) })),
		state: { columnSizing: sizing },
	})
}

describe('columnWidth', () => {
	it.each([
		['with no sizing state', {}],
		['with a width inside the bounds', { plain: 90, sized: 300, bounded: 120 }],
		['with a width under the floor', { floored: 10, bounded: 5, actions: 1 }],
		['with a width over the cap', { capped: 900, bounded: 999 }],
	])('agrees with the reference table %s', (_, sizing: ColumnSizingState) => {
		const table = makeReference(sizing)

		for (const col of columns) {
			const id = String(col.id)

			expect(columnWidth(columnSize(col), sizing[id])).toBe(table.getColumn(id)?.getSize())
		}
	})

	it('keys each width by column id', () => {
		const table = makeReference({ sized: 260 })

		const widths = columnWidths(columns, { sized: 260 })

		expect(widths.get('sized')).toBe(260)

		expect(widths.get('plain')).toBe(table.getColumn('plain')?.getSize())
	})
})
