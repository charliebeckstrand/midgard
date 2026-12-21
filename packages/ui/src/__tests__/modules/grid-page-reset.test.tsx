import '../setup/grid-modules'
import { describe, expect, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { GRID_SEARCH_DEBOUNCE_MS } from '../../modules/grid/engine/grid-constants'
import { renderUI, screen } from '../helpers'
import { it } from '../helpers/fake-clock'

type Row = { id: number; name: string }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
]

const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))

const getKey = (row: Row) => row.id

/**
 * A new search or filter gives a new set of rows. An uncontrolled page then
 * starts again at the first page. A controlled page is the consumer's to move.
 */
describe('Grid page reset on a search', () => {
	it('returns an uncontrolled page to the first page when the search changes', async ({
		clock,
	}) => {
		const { user } = clock

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{}}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		expect(screen.getByRole('button', { current: 'page' })).toHaveTextContent('3')

		// "Row 1" matches Row 1 and Row 10 to Row 19: eleven rows, three pages.
		await user.type(screen.getByRole('searchbox'), 'Row 1')

		// The search commits after its debounce.
		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		expect(screen.getByRole('button', { current: 'page' })).toHaveTextContent('1')
	})

	it('leaves a controlled page to the consumer', async ({ clock }) => {
		const { user } = clock

		const onValueChange = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{}}
				pagination={{ value: { pageIndex: 1, pageSize: 5 }, onValueChange }}
			/>,
		)

		await user.type(screen.getByRole('searchbox'), 'Row 1')

		// Page 2 shows Row 6 to Row 10 before the search commits, and the fifth to
		// the ninth match after it: Row 14 to Row 18. The clock moves past the
		// debounce in `act`, so the effects of the commit are done, and the check
		// below runs after the reset would have come.
		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		expect(screen.getByText('Row 14')).toBeInTheDocument()

		expect(screen.queryByText('Row 6')).not.toBeInTheDocument()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	const paged = { defaultValue: { pageIndex: 2, pageSize: 5 } }

	const page = () => screen.getByRole('button', { current: 'page' })

	it('returns the page to the first page for a search under client grouping, which shows no pages', async ({
		clock,
	}) => {
		const { user } = clock

		renderUI(
			<Grid
				columns={[{ ...(columns[0] as GridColumn<Row>), groupable: true }]}
				rows={rows}
				getKey={getKey}
				groupBy={{ defaultValue: 'name', groupButton: true }}
				search={{}}
				pagination={paged}
			/>,
		)

		// Each row matches, so the third page still exists after the search.
		await user.type(screen.getByRole('searchbox'), 'Row')

		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		await user.click(screen.getByRole('button', { name: 'Ungroup' }))

		expect(page()).toHaveTextContent('1')
	})

	it('keeps the page for a search that marks its matches and removes no row', async ({ clock }) => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{ mode: 'highlight' }}
				pagination={paged}
			/>,
		)

		await clock.user.type(screen.getByRole('searchbox'), 'Row')

		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		expect(document.querySelectorAll('mark')).toHaveLength(5)

		expect(page()).toHaveTextContent('3')
	})

	it('starts again at the first page for a server search that also marks its matches', async ({
		clock,
	}) => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows.slice(10, 15)}
				getKey={getKey}
				search={{ mode: 'highlight', manual: true }}
				pagination={{ ...paged, rowCount: 25, onValueChange }}
			/>,
		)

		await clock.user.type(screen.getByRole('searchbox'), 'Row')

		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		expect(onValueChange).toHaveBeenLastCalledWith({ pageIndex: 0, pageSize: 5 })
	})

	it('keeps the page on Enter in a search field whose query did not change', async ({ clock }) => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} search={{}} pagination={paged} />)

		await clock.user.type(screen.getByRole('searchbox'), '{Enter}')

		expect(page()).toHaveTextContent('3')
	})

	it('resets the page for a search that runs while the rows are grouped', async ({ clock }) => {
		renderUI(
			<Grid
				columns={[{ ...(columns[0] as GridColumn<Row>), groupable: true }]}
				rows={rows}
				getKey={getKey}
				search={{}}
				groupBy={{ groupButton: true }}
				pagination={paged}
			/>,
		)

		await clock.user.click(screen.getByRole('button', { name: 'Group by “Name”' }))

		await clock.user.type(screen.getByRole('searchbox'), 'Row')

		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		await clock.user.click(screen.getByRole('button', { name: 'Ungroup' }))

		expect(page()).toHaveTextContent('1')
	})
})
