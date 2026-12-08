// @vitest-environment node
import type { ColumnSizingState } from '@tanstack/react-table'
import { constructTable } from '@tanstack/react-table'
import { storeReactivityBindings } from '@tanstack/table-core/store-reactivity-bindings'
import { describe, expect, it } from 'vitest'
import type { EngineColumnDef, GridFeatures } from '../../modules/grid/engine/grid-table/features'
import { gridFeatures } from '../../modules/grid/engine/grid-table/features'
import { columnWidth, columnWidths } from '../../modules/grid/engine/grid-table/resize-view'

/**
 * The grid holds each width as a value, read from the sizing state it owns. The
 * engine sizes a drag and a nudge from `column.getSize()`. The two must agree
 * on every column, or a drag starts from a width the header does not show.
 */
type Row = { name: string }

const defs: EngineColumnDef<Row>[] = [
	{ id: 'plain' },
	{ id: 'sized', size: 240 },
	{ id: 'floored', size: 30, minSize: 60 },
	{ id: 'capped', size: 500, maxSize: 320 },
	{ id: 'bounded', minSize: 80, maxSize: 200 },
]

function makeEngine(sizing: ColumnSizingState) {
	// Outside React, the engine takes its reactivity from TanStack Store. In the
	// grid, `useTable` adds this feature.
	const features = { ...gridFeatures, coreReactivityFeature: storeReactivityBindings() }

	return constructTable({
		features: features as GridFeatures,
		data: [] as Row[],
		columns: defs,
		state: { columnSizing: sizing },
	})
}

describe('columnWidth', () => {
	it.each([
		['with no sizing state', {}],
		['with a width inside the bounds', { plain: 90, sized: 300, bounded: 120 }],
		['with a width under the floor', { floored: 10, bounded: 5 }],
		['with a width over the cap', { capped: 900, bounded: 999 }],
	])('agrees with the engine %s', (_, sizing: ColumnSizingState) => {
		const table = makeEngine(sizing)

		for (const column of table.getAllLeafColumns()) {
			expect(columnWidth(column.columnDef, sizing[column.id])).toBe(column.getSize())
		}
	})

	it('keys each width by column id', () => {
		const table = makeEngine({ sized: 260 })

		const widths = columnWidths(table.getAllLeafColumns(), { sized: 260 })

		expect(widths.get('sized')).toBe(260)

		expect(widths.get('plain')).toBe(table.getColumn('plain')?.getSize())
	})
})
