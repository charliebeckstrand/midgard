// @vitest-environment node

import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { findColumnLabel } from '../../modules/grid/engine/grid-column/label'
import { isGroupableColumnId } from '../../modules/grid/engine/grid-group/resolve'

/** A sort or a grouping that a URL restores holds a number id as text. */
describe('a number column id held as text', () => {
	const columns: GridColumn<{ score: number }>[] = [
		{ id: 1, title: 'Score', value: (row) => row.score },
	]

	it('finds the label of the column', () => {
		expect(findColumnLabel(columns, '1')).toBe('Score')
	})

	it('names a column that can group', () => {
		expect(isGroupableColumnId(columns, '1')).toBe(true)
	})

	it('names no column that is absent or holds no data', () => {
		expect(isGroupableColumnId(columns, '2')).toBe(false)

		expect(isGroupableColumnId([...columns, { id: 'select', selectable: true }], 'select')).toBe(
			false,
		)
	})
})
