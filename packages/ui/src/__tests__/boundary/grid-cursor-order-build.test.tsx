import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { renderUI } from '../helpers'
import '../setup/lazy-modules'

// Counts the builds of the cursor order.
const builds = vi.hoisted(() => ({ order: 0 }))

vi.mock('../../modules/grid/engine/grid-cursor/order', async (importOriginal) => {
	const actual =
		await importOriginal<typeof import('../../modules/grid/engine/grid-cursor/order')>()

	return {
		...actual,
		cursorRows: ((...args: Parameters<typeof actual.cursorRows>) => {
			builds.order++

			return actual.cursorRows(...args)
		}) as typeof actual.cursorRows,
	}
})

type Row = { id: number; team: string; name: string }

const rows: Row[] = Array.from({ length: 6 }, (_, id) => ({
	id,
	team: id < 3 ? 'A' : 'B',
	name: `Name ${id}`,
}))

const getKey = (row: Row) => row.id

const columns: GridColumn<Row>[] = [
	{ id: 'expand', expander: true },
	{ id: 'team', title: 'Team', field: 'team', groupable: true },
	{ id: 'name', title: 'Name', field: 'name' },
]

/**
 * An unwindowed grouped, manually grouped, or master-detail body gives the
 * cursor its order of rows. A render of the grid that leaves the groups or the rows as they were
 * builds no new order.
 */
describe('Grid cursor order builds', () => {
	it('builds no grouped order again when the groups hold', () => {
		const view = (hover: boolean) => (
			<Grid
				navigable
				hover={hover}
				columns={columns}
				rows={rows}
				getKey={getKey}
				groupBy={{ value: 'team' }}
			/>
		)

		const { rerender } = renderUI(view(false))

		// The mount built the order, so the later `toBe(0)` can fail.
		expect(builds.order).toBeGreaterThan(0)

		builds.order = 0

		rerender(view(true))

		expect(builds.order).toBe(0)
	})

	it('builds no grouped order again under a group order of the row manager', () => {
		// The overlay covers every group, so its order applies.
		const rowGroups = [{ key: 'B' }, { key: 'A' }]

		const view = (hover: boolean) => (
			<Grid
				navigable
				hover={hover}
				columns={columns}
				rows={rows}
				getKey={getKey}
				groupBy={{ value: 'team', rowGroups }}
			/>
		)

		const { rerender } = renderUI(view(false))

		expect(builds.order).toBeGreaterThan(0)

		builds.order = 0

		rerender(view(true))

		expect(builds.order).toBe(0)
	})

	it('builds no detail order again when the rows and the expansion hold', () => {
		const expandable = { render: (row: Row) => <p>{row.name}</p> }

		const view = (hover: boolean) => (
			<Grid
				navigable
				hover={hover}
				columns={columns}
				rows={rows}
				getKey={getKey}
				expandable={expandable}
			/>
		)

		const { rerender } = renderUI(view(false))

		// The mount built the order, so the later `toBe(0)` can fail.
		expect(builds.order).toBeGreaterThan(0)

		builds.order = 0

		rerender(view(true))

		expect(builds.order).toBe(0)
	})

	it('builds no manual order again when the rows and the expansion hold', () => {
		const header = { id: -1, team: 'A', name: 'Team A' }

		const groupBy = {
			manual: true,
			value: 'team',
			groupRow: (row: Row) => (row.id < 0 ? { key: 'A', value: 'A', count: 3 } : null),
			expanded: new Set<string | number>(['A']),
		}

		const manualRows = [header, ...rows.slice(0, 3)]

		// A change of the selection renders the body again.
		const view = (selected: number[]) => (
			<Grid
				navigable
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={manualRows}
				getKey={getKey}
				groupBy={groupBy}
				selection={{ value: new Set(selected) }}
			/>
		)

		const { rerender } = renderUI(view([]))

		// The mount built the order, so the later `toBe(0)` can fail.
		expect(builds.order).toBeGreaterThan(0)

		builds.order = 0

		rerender(view([1]))

		expect(document.querySelector('tr[data-grid-row="1"]')).toHaveAttribute('data-selected')

		expect(builds.order).toBe(0)
	})
})
