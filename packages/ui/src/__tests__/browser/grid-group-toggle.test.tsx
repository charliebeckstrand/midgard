import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { ariaTarget, present, renderUI, screen, waitFor } from '../helpers'

/**
 * The cursor and the focus of a grid while its grouping changes. The order of
 * the layout effects and the loss of the focus at `inert` need a real browser.
 */
describe('grid grouping, cursor and focus (real browser)', () => {
	type Row = { id: number; name: string; team: string; header?: boolean }

	const people: Row[] = [
		{ id: 1, name: 'Ann', team: 'Blue' },
		{ id: 2, name: 'Bo', team: 'Amber' },
		{ id: 3, name: 'Cy', team: 'Blue' },
		{ id: 4, name: 'Di', team: 'Amber' },
	]

	const columns: GridColumn<Row>[] = [
		{
			id: 'name',
			title: 'Name',
			cell: (row) => <button type="button">{row.name}</button>,
			value: (row) => row.name,
		},
		{ id: 'team', title: 'Team', cell: (row) => row.team, value: (row) => row.team },
	]

	const getKey = (row: Row) => row.id

	/** The text of the row that holds the cursor. */
	function cursorRow() {
		const table = present(document.querySelector('table'), 'the table')

		return ariaTarget(table, 'aria-activedescendant').closest('tr')?.textContent
	}

	it.each([
		['a flat grid', false],
		['a master-detail grid', true],
	])('keeps the cursor on its row when %s groups its rows', async (_, details) => {
		const user = userEvent.setup()

		function Harness({ grouped }: { grouped: boolean }) {
			return (
				<Grid
					navigable
					columns={columns}
					rows={people}
					getKey={getKey}
					groupBy={{ value: grouped ? 'team' : null }}
					expandable={details ? { render: (row) => row.name } : undefined}
				/>
			)
		}

		const { rerender } = renderUI(<Harness grouped={false} />)

		for (const row of people) {
			rerender(<Harness grouped={false} />)

			await user.click(
				screen.getAllByText(row.team)[
					people.filter((p) => p.team === row.team).indexOf(row)
				] as HTMLElement,
			)

			await waitFor(() => expect(cursorRow()).toContain(row.name))

			rerender(<Harness grouped />)

			await waitFor(() => expect(cursorRow()).toContain(row.name))
		}
	})

	const serverRows: Row[] = ['Amber', 'Blue'].flatMap((team, index) => [
		{ id: 10 + index, name: '', team, header: true },
		...people.filter((row) => row.team === team),
	])

	it.each([
		['the button of its header', false, () => screen.getByRole('button', { name: /^Blue/ })],
		['the table of a cursor grid', true, () => screen.getByRole('treegrid')],
	])('gives the focus of a leaf to %s when the group closes', async (_, navigable, target) => {
		function Harness() {
			const [open, setOpen] = useState<Set<string | number>>(new Set(['Amber', 'Blue']))

			// F8 stands in for a consumer that closes the group.
			return (
				<div role="none" onKeyDown={(event) => event.key === 'F8' && setOpen(new Set())}>
					<Grid
						navigable={navigable}
						columns={columns}
						rows={serverRows}
						getKey={getKey}
						groupBy={{
							manual: true,
							value: 'team',
							groupRow: (row) => (row.header ? { key: row.team, value: row.team, count: 2 } : null),
							expanded: open,
						}}
					/>
				</div>
			)
		}

		renderUI(<Harness />)

		screen.getByRole('button', { name: 'Ann' }).focus()

		await userEvent.keyboard('{F8}')

		await waitFor(() => expect(target()).toHaveFocus())
	})
})
