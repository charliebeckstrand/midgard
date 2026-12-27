import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { ariaTarget, getSlot, present, renderUI, waitFor } from '../helpers'

/**
 * A grid with `phoneColumns` on a wide screen is the same table as a grid with
 * none. Each class of the phone layout goes back from the `sm` breakpoint, so
 * the computed style of each part must be equal.
 */
describe('Grid phoneColumns on a wide screen (real browser)', () => {
	beforeAll(() => page.viewport(1100, 700))

	type Row = { id: number; name: string; city: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'pick', selectable: true },
		{ id: 'name', title: 'Name', className: 'font-bold', width: 200, cell: (row) => row.name },
		{
			id: 'city',
			title: 'City',
			cell: (row) => row.city,
			// A style of the column wins over the style that the phone layout gives.
			className: 'min-w-40 text-xs text-red-600',
		},
		{ id: 'hidden', title: 'Hidden', cell: (row) => row.id },
		{ id: 'do', className: 'w-24', actions: () => <button type="button">Do</button> },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Bea', city: 'Oslo' },
		{ id: 2, name: 'Abe', city: 'Rome' },
	]

	/** The computed style of the table and each part of it, by property. */
	function styles(props: Pick<GridProps<Row>, 'phoneColumns' | 'phoneLead'>, outline: boolean) {
		const { container, unmount } = renderUI(
			<Grid<Row>
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				pinning={{ defaultValue: { name: 'left' } }}
				striped
				outline={outline}
				{...props}
			/>,
		)

		const table = present(getSlot(container, 'table').querySelector('table'), 'the table')

		// The cell of the picture of a phone row is not on screen, so it is no part.
		const parts = [
			table,
			...table.querySelectorAll<HTMLElement>('colgroup, thead, tbody, tr, td, td *'),
		].filter((part) => part.getClientRects().length > 0 || !part.closest('td'))

		const read = parts.map((part) => {
			const style = getComputedStyle(part)

			// A custom property and an `order` have no effect on a table cell.
			return Object.fromEntries([
				...[...style]
					.filter((name) => !name.startsWith('--'))
					.map((name) => [name, style.getPropertyValue(name)]),
				// The line breaks of a phone row are the pseudo-elements of the row.
				...(part.matches('tr') ? ['::before', '::after'] : []).map((pseudo) => [
					pseudo,
					getComputedStyle(part, pseudo).content,
				]),
			])
		})

		unmount()

		return read
	}

	/**
	 * The flex, alignment, and margin properties, which a table part does not read, and the
	 * border color of a row, whose border has no width.
	 */
	const INERT =
		/^(?:border-.*color$|order|flex-|grid-|align-self|align-items|align-content$|margin-|clip-path|contain$)/

	it.each([
		{ outline: false, phoneColumns: ['name', 'city'] },
		{ outline: true, phoneColumns: ['name', 'city'] },
		{ outline: false, phoneColumns: ['name', ['city']] },
		{ outline: false, phoneColumns: ['name', 'city'], phoneLead: () => 'Picture' },
		{ outline: true, phoneColumns: ['name', 'city'], phoneLead: () => 'Picture' },
	] satisfies Pick<GridProps<Row>, 'outline' | 'phoneColumns' | 'phoneLead'>[])(
		'has the style of a grid with none: %o',
		({ outline, ...layout }) => {
			const plain = styles({}, outline)

			const phone = styles(layout, outline)

			expect(phone).toHaveLength(plain.length)

			const moved = phone.flatMap((style, part) =>
				Object.keys(style)
					.filter((name) => !INERT.test(name) && style[name] !== plain[part]?.[name])
					.map((name) => `${part} ${name}: ${plain[part]?.[name]} -> ${style[name]}`),
			)

			expect(moved).toEqual([])
		},
	)

	it('moves the cursor over each column and to the header', async () => {
		const { container } = renderUI(
			<Grid<Row>
				columns={columns.filter((column) => column.title)}
				rows={rows}
				getKey={(row) => row.id}
				phoneColumns={['name']}
				onRowClick={() => {}}
			/>,
		)

		const table = present(container.querySelector('table'), 'the table')

		const active = () => ariaTarget(table, 'aria-activedescendant')

		table.focus()

		await userEvent.keyboard('{ArrowDown}{Home}{ArrowRight}')

		await waitFor(() => expect(active()).toHaveTextContent(/Oslo|Rome/))

		await userEvent.keyboard('{ArrowUp}{ArrowUp}')

		await waitFor(() => expect(active().closest('thead')).not.toBeNull())
	})
})
