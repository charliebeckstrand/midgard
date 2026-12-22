import { describe, expect, it } from 'vitest'
import type { GridColumn, GridSortState } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { present, renderUI, screen } from '../helpers'

/**
 * The priority digit of a multi-column sort. It takes no width, so a title that
 * fits beside the arrow of one sort also fits when a second column sorts. Only
 * a real browser gives the title its width.
 */
describe('grid sort priority digit (real browser)', () => {
	type Row = { id: number; team: string; rank: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'team', title: 'Team', sortable: true, width: 90, value: (row) => row.team },
		{ id: 'rank', title: 'Rank', sortable: true, width: 90, value: (row) => row.rank },
	]

	const rows: Row[] = [{ id: 1, team: 'North', rank: 1 }]

	/** The width that the Team title gets under `sort`. */
	function titleWidth(sort: GridSortState[]) {
		const { unmount } = renderUI(
			<Grid columns={columns} rows={rows} getKey={(row) => row.id} sort={{ value: sort }} />,
		)

		const { width } = screen.getByText('Team').getBoundingClientRect()

		const digit = document.querySelector('[data-priority]')

		unmount()

		return { width, digit }
	}

	it('keeps the width of a title when a second column sorts', () => {
		const one = titleWidth([{ column: 'team', direction: 'asc' }])

		const two = titleWidth([
			{ column: 'team', direction: 'asc' },
			{ column: 'rank', direction: 'desc' },
		])

		expect(one.digit).toBeNull()

		present(two.digit, 'the digit')

		expect(two.width).toBeCloseTo(one.width, 1)
	})
})
