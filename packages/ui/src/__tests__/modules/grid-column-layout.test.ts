// @vitest-environment node
import { fc } from '@fast-check/vitest'
import {
	columnOrderingFeature,
	columnPinningFeature,
	columnVisibilityFeature,
	constructTable,
	tableFeatures,
} from '@tanstack/react-table'
import { storeReactivityBindings } from '@tanstack/table-core/store-reactivity-bindings'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import type { ColumnModel } from '../../modules/grid/engine/grid-column/layout'
import { columnLayout } from '../../modules/grid/engine/grid-column/layout'
import { test } from '../helpers/property'

/**
 * The grid resolved its visible columns with TanStack Table before, and the
 * column layout must keep the same rules. A reference table with the column
 * state features of TanStack is the oracle.
 */
type Row = { name: string }

const IDS = ['a', 'b', 'c', 'd', 'e', 'f']

const columns: GridColumn<Row>[] = IDS.map((id) => ({ id, title: id }))

const referenceFeatures = tableFeatures({
	columnOrderingFeature,
	columnPinningFeature,
	columnVisibilityFeature,
	// Outside React, the engine takes its reactivity from TanStack Store.
	coreReactivityFeature: storeReactivityBindings(),
})

/** The ids of each visible section of the reference table for `model`. */
function referenceSections(model: ColumnModel<Row>) {
	const table = constructTable({
		features: referenceFeatures,
		data: [] as Row[],
		columns: IDS.map((id) => ({ id })),
		state: {
			columnOrder: [...model.order],
			columnVisibility: Object.fromEntries([...model.hidden].map((id) => [id, false])),
			columnPinning: model.pinning,
		},
	})

	const ids = (list: { id: string }[]) => list.map((column) => column.id)

	return {
		start: ids(table.getStartVisibleLeafColumns()),
		center: ids(table.getCenterVisibleLeafColumns()),
		end: ids(table.getEndVisibleLeafColumns()),
	}
}

/** The ids of each section of the column layout for `model`. */
function layoutSections(model: ColumnModel<Row>) {
	const layout = columnLayout(model)

	const ids = (list: GridColumn<Row>[]) => list.map((col) => String(col.id))

	return { start: ids(layout.start), center: ids(layout.center), end: ids(layout.end) }
}

/** An id of the grid, or one that names no column. */
const idArbitrary = fc.constantFrom(...IDS, 'missing')

/** A column model: a partial order, a hidden set, and two pin lists with no id in both. */
const modelArbitrary = fc
	.record({
		order: fc.uniqueArray(idArbitrary, { maxLength: 7 }),
		hidden: fc.uniqueArray(idArbitrary, { maxLength: 4 }),
		pinned: fc.uniqueArray(idArbitrary, { maxLength: 4 }),
		split: fc.nat({ max: 4 }),
	})
	.map(
		({ order, hidden, pinned, split }): ColumnModel<Row> => ({
			columns,
			order,
			hidden: new Set(hidden),
			pinning: { start: pinned.slice(0, split), end: pinned.slice(split) },
		}),
	)

describe('columnLayout', () => {
	test.prop([modelArbitrary])('gives the sections of the reference table', (model) => {
		expect(layoutSections(model)).toEqual(referenceSections(model))
	})

	it('gives the visible columns as start, then center, then end', () => {
		const layout = columnLayout<Row>({
			columns,
			order: ['f', 'e'],
			hidden: new Set(['b']),
			pinning: { start: ['d'], end: ['a'] },
		})

		expect(layout.columns.map((col) => col.id)).toEqual(['d', 'f', 'e', 'c', 'a'])
	})
})
