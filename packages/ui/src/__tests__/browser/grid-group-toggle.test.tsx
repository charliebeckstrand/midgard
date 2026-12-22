import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { ariaTarget, frames, getSlot, present, renderUI, screen, waitFor } from '../helpers'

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
			await user.click(
				screen.getAllByText(row.team)[
					people.filter((p) => p.team === row.team).indexOf(row)
				] as HTMLElement,
			)

			await waitFor(() => expect(cursorRow()).toContain(row.name))

			rerender(<Harness grouped />)

			await waitFor(() => expect(cursorRow()).toContain(row.name))

			rerender(<Harness grouped={false} />)

			// A flat grid publishes no order, so its cursor clears as the groups go.
			await waitFor(() => {
				if (details) expect(cursorRow()).toContain(row.name)
				else expect(screen.getByRole('grid')).not.toHaveAttribute('aria-activedescendant')
			})
		}
	})

	const serverRows: Row[] = ['Amber', 'Blue'].flatMap((team, index) => [
		{ id: 10 + index, name: '', team, header: true },
		...people.filter((row) => row.team === team),
	])

	it.each([
		['a leaf', 'the button of its header', 'Ann', false],
		['a leaf', 'the table of a cursor grid', 'Ann', true],
		['a detail panel', 'the button of its header', 'Panel of Ann', false],
	])('gives the focus of %s to %s when the group closes', async (_, __, name, navigable) => {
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
						expandable={{
							defaultValue: new Set([1]),
							render: (row) => <button type="button">Panel of {row.name}</button>,
						}}
					/>
				</div>
			)
		}

		renderUI(<Harness />)

		screen.getByRole('button', { name }).focus()

		await userEvent.keyboard('{F8}')

		await waitFor(() =>
			expect(
				navigable ? screen.getByRole('treegrid') : screen.getByRole('button', { name: /^Blue/ }),
			).toHaveFocus(),
		)
	})

	it('gives the focus of a leaf to the table when the window drops the header at the close', async () => {
		const teams = ['Amber', 'Blue', 'Coral']

		const many: Row[] = teams.flatMap((team, group) => [
			{ id: 1000 + group, name: '', team, header: true },
			...Array.from({ length: 60 }, (_, index) => ({
				id: group * 100 + index + 1,
				name: `${team} ${index + 1}`,
				team,
			})),
		])

		// The first rows of the group are tall, and they go at once when it closes.
		// More rows then fit above the view, so the window drops the header.
		const tall: GridColumn<Row>[] = [
			{
				id: 'name',
				title: 'Name',
				cell: (row) => (
					<div style={{ height: row.id > 100 && row.id <= 103 ? 80 : undefined }}>
						<button type="button">{row.name}</button>
					</div>
				),
				value: (row) => row.name,
			},
		]

		const control: { close: () => void } = { close: () => {} }

		function Harness() {
			const [open, setOpen] = useState<Set<string | number>>(new Set(teams))

			control.close = () => setOpen(new Set(['Amber', 'Coral']))

			return (
				<Grid
					maxHeight="300px"
					columns={tall}
					rows={many}
					getKey={getKey}
					groupBy={{
						manual: true,
						value: 'team',
						groupRow: (row) => (row.header ? { key: row.team, value: row.team, count: 60 } : null),
						expanded: open,
					}}
				/>
			)
		}

		const { container } = renderUI(<Harness />)

		const scroll = getSlot(container, 'grid-scroll')

		const header = () => screen.queryByRole('button', { name: /^Blue \(/ })

		await waitFor(() => expect(screen.getByRole('button', { name: 'Amber 1' })).toBeVisible())

		scroll.scrollTop = scroll.scrollHeight / 3

		await waitFor(() => expect(header()).not.toBeNull())

		const view = scroll.getBoundingClientRect()

		// The header goes 480 px above the view, where the window still renders it.
		scroll.scrollTop += present(header(), 'the header').getBoundingClientRect().top - view.top + 480

		await frames()

		expect(header()).not.toBeNull()

		const leaf = present(
			screen
				.getAllByRole('button', { name: /^Blue \d+$/ })
				.filter((button) => button.getBoundingClientRect().bottom < view.bottom)
				.at(-1),
			'the last leaf in view',
		)

		leaf.focus({ preventScroll: true })

		control.close()

		await waitFor(() => expect(leaf.closest('tr')).toHaveAttribute('inert'))

		// The leaf stays in the DOM while the close plays, so the keep of the grid,
		// which acts on a removal, does not give the focus.
		expect(leaf).toBeInTheDocument()

		expect(container.querySelector('table')).toHaveFocus()
	})
})
