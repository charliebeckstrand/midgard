import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { bySlot, renderUI } from '../helpers'

/**
 * The window of a long client-grouped, manual-grouped, or master-detail body. jsdom lays
 * nothing out, so the window holds no rows here. These cases hold the gates,
 * the row count, and the table role. The browser suite holds the window
 * itself (`grid-virtualized-grouped`, `grid-virtualized-detail`).
 */
describe('Grid on a self-rendering body', () => {
	type Person = { id: number; name: string; role: string; n: number }

	// Past `WINDOW_ABOVE`, so each grid windows its rows.
	const people: Person[] = Array.from({ length: 102 }, (_, i) => ({
		id: i + 1,
		name: `Person ${i + 1}`,
		role: ['Alpha', 'Bravo', 'Charlie'][i % 3] as string,
		n: i,
	}))

	const columns: GridColumn<Person>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
		{ id: 'n', title: 'N', cell: (row) => row.n, value: (row) => row.n, aggregate: 'sum' },
	]

	const getKey = (row: Person) => row.id

	it('windows a grouped grid and counts its headers, leaves, and totals', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				groupTotalRow
				maxHeight="300px"
			/>,
		)

		const table = container.querySelector('table')

		expect(table).toHaveRole('table')

		// The header row, 3 group headers, 102 leaves, and 3 totals.
		expect(table).toHaveAttribute('aria-rowcount', String(1 + 3 + 102 + 3))

		// The window holds no rows in jsdom, so no leaf renders.
		expect(container.querySelectorAll('tr[data-grid-row]')).toHaveLength(0)

		// The placeholder rows in their place are filler, with no row index.
		const placeholders = [...container.querySelectorAll('tr[data-grid-placeholder]')]

		expect(placeholders.length).toBeGreaterThan(0)

		for (const row of placeholders) expect(row).toHaveAttribute('aria-hidden', 'true')
	})

	it('windows a master-detail grid and counts each open panel', () => {
		const { container } = renderUI(
			<Grid
				columns={[{ id: 'expand', expander: true }, ...columns]}
				rows={people}
				getKey={getKey}
				expandable={{ value: new Set([2, 5]), render: (row) => <p>{row.name}</p> }}
				maxHeight="300px"
			/>,
		)

		const table = container.querySelector('table')

		expect(table).toHaveRole('table')

		expect(table).toHaveAttribute('aria-rowcount', String(1 + 102 + 2))

		expect(container.querySelectorAll('tr[data-detail-row]')).toHaveLength(0)
	})

	it('stands infinite scroll down under grouping', () => {
		const onLoadMore = vi.fn()

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				infiniteScroll={{ onLoadMore, hasMore: false, endMessage: 'The end' }}
				maxHeight="300px"
			/>,
		)

		expect(bySlot(container, 'grid-load-end')).toBeNull()

		expect(onLoadMore).not.toHaveBeenCalled()
	})

	it('windows a manual grouping and counts its header and open leaves', () => {
		type Entry = Person & { header?: boolean }

		const entries: Entry[] = [
			{ id: 100, name: 'Alpha', role: 'Alpha', n: 0, header: true },
			...people.slice(0, 100),
		]

		const { container } = renderUI(
			<Grid<Entry>
				columns={columns as GridColumn<Entry>[]}
				rows={entries}
				getKey={(row) => row.id}
				groupBy={{
					manual: true,
					value: 'role',
					expanded: new Set(['Alpha']),
					groupRow: (row) => (row.header ? { key: 'Alpha', value: 'Alpha', count: 100 } : null),
				}}
				maxHeight="300px"
			/>,
		)

		// The header row, 1 group header, and 100 leaves.
		expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', String(1 + 1 + 100))

		// The window holds no rows in jsdom, so no leaf renders.
		expect(container.querySelectorAll('tr[data-grid-row]')).toHaveLength(0)
	})
})
