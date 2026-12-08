import '../setup/grid-modules'
import { describe, expect, it } from 'vitest'
import type { GridColumn, GridGroupHeaderRow } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { getSlot, renderUI } from '../helpers'

describe('Grid marks a body with no rows as empty', () => {
	type Row = { id: string; name: string; group?: { key: string; count: number } }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	]

	const getKey = (row: Row) => row.id

	const row: Row = { id: 'a', name: 'Alice' }

	it('stamps data-empty while the body shows the empty slot', () => {
		const { container } = renderUI(<Grid columns={columns} rows={[]} getKey={getKey} />)

		expect(getSlot(container, 'grid')).toHaveAttribute('data-empty')
	})

	it('stamps data-empty while the body shows the error slot', () => {
		const { container } = renderUI(<Grid columns={columns} rows={[row]} getKey={getKey} error />)

		expect(getSlot(container, 'grid')).toHaveAttribute('data-empty')
	})

	it('drops data-empty once rows arrive', () => {
		const { container, rerender } = renderUI(<Grid columns={columns} rows={[]} getKey={getKey} />)

		rerender(<Grid columns={columns} rows={[row]} getKey={getKey} />)

		expect(getSlot(container, 'grid')).not.toHaveAttribute('data-empty')
	})

	it('does not stamp data-empty while the grid loads', () => {
		const { container } = renderUI(<Grid columns={columns} rows={[]} getKey={getKey} loading />)

		expect(getSlot(container, 'grid')).not.toHaveAttribute('data-empty')
	})

	it('does not stamp data-empty on a manual grouped body of collapsed headers', () => {
		const groupRow = (item: Row): GridGroupHeaderRow | null =>
			item.group ? { key: item.group.key, value: item.name, count: item.group.count } : null

		const header: Row = { id: 'g:west', name: 'West', group: { key: 'west', count: 3 } }

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={[header]}
				getKey={getKey}
				groupBy={{ manual: true, value: 'name', onValueChange: () => {}, groupRow }}
			/>,
		)

		expect(getSlot(container, 'grid')).not.toHaveAttribute('data-empty')
	})
})
