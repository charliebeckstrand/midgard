import { EllipsisVertical } from 'lucide-react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { IconButton } from '../../components/icon-button'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { ariaTarget, getSlot, present, renderUI, waitFor } from '../helpers'
import { HALF_PIXEL } from '../helpers/geometry/tolerance'

/**
 * The rows of `phoneColumns` at the width of a phone. The CSS sets the layout,
 * so the claims need a real browser.
 */
describe('Grid phoneColumns on a phone (real browser)', () => {
	beforeAll(() => page.viewport(390, 700))

	type Row = { id: number; name: string; city: string; count: number }

	const rows: Row[] = Array.from({ length: 6 }, (_, index) => ({
		id: index + 1,
		name: `A long name that does not fit beside the button of the row ${index + 1}`,
		city: 'Oslo',
		count: index,
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'city', title: 'City', value: (row) => row.city, cell: (row) => row.city },
		{ id: 'name', title: 'Name', value: (row) => row.name, cell: (row) => row.name },
		{ id: 'gap', title: 'Gap', cell: () => 'Gap' },
		{ id: 'id', title: 'Id', cell: (row) => `Id ${row.id}` },
		{
			id: 'count',
			title: 'Count',
			value: (row) => row.count,
			cell: (row) => <span className="inline-flex h-8 items-center">{row.count} visits</span>,
			className: 'text-[rgb(255,0,0)]',
		},
		{ id: 'last', title: 'Last', cell: () => 'Last' },
		{
			id: 'do',
			actions: () => <button type="button" className="inline-flex size-8" aria-label="Do" />,
		},
	]

	function renderPhone(props: Partial<GridProps<Row>> = {}) {
		const { container } = renderUI(
			<Grid<Row>
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				phoneColumns={['name', 'id', 'count']}
				pinning={{ defaultValue: { name: 'left' } }}
				{...props}
			/>,
		)

		const row = present(container.querySelector('tr[data-grid-row="2"]'), 'the row')

		const cell = (id: string) => present(row.querySelector(`[data-grid-col="${id}"]`), id)

		return { container, row, cell, table: present(container.querySelector('table'), 'the table') }
	}

	it('fits the width, with the title and the button over the values', () => {
		const { container, row, cell, table } = renderPhone()

		// The rows have no columns, so nothing measures them.
		expect(table.querySelectorAll('col[style*="width"]')).toHaveLength(0)

		const region = getSlot(container, 'table')

		expect(region.scrollWidth).toBe(region.clientWidth)

		expect(getComputedStyle(present(table.querySelector('thead'), 'the header')).display).toBe(
			'none',
		)

		expect(getComputedStyle(cell('city')).display).toBe('none')

		// The title is pinned. A fill on it would cover the values that move up to it.
		expect(getComputedStyle(cell('name')).backgroundColor).toBe('rgba(0, 0, 0, 0)')

		const ink = (id: string) => getComputedStyle(cell(id)).color

		// The values are muted, and the title is not. An ink of the column wins.
		expect(ink('id')).not.toBe(ink('name'))

		expect(ink('count')).toBe('rgb(255, 0, 0)')

		const title = cell('name').getBoundingClientRect()

		const button = present(row.querySelector('button'), 'the button').getBoundingClientRect()

		const [id, count] = [cell('id'), cell('count')].map((value) => value.getBoundingClientRect())

		expect(button.left).toBeGreaterThanOrEqual(title.right)

		// The button is on the center of the title line. The values, one of them higher
		// than the text beside it, are on one center too.
		expect(middle(present(row.querySelector('button'), 'the button'))).toBeCloseTo(
			middle(cell('name')),
			1,
		)

		const content = (id: string) =>
			middle(present(cell(id).querySelector('[data-grid-content]'), 'the content'))

		expect(content('id')).toBeCloseTo(content('count'), 1)

		expect(id?.left).toBe(title.left)

		expect(id?.top).toBeGreaterThan(title.top)

		expect(count?.left).toBeGreaterThanOrEqual(id?.right ?? Number.POSITIVE_INFINITY)
	})

	it('ends the icon of a flush button, and of the filter menu, at the edge of the rows', () => {
		const { container, row, table } = renderPhone({
			columns: columns.map((column) =>
				column.id === 'do'
					? {
							...column,
							actions: () => <IconButton variant="flush" icon={EllipsisVertical} aria-label="Do" />,
						}
					: { ...column, filterable: true },
			),
			columnFilters: { defaultValue: [] },
		})

		const iconEnd = (part: Element) => getSlot(part, 'icon').getBoundingClientRect().right

		const edge = table.getBoundingClientRect().right

		expect(iconEnd(present(row.querySelector('button'), 'the button'))).toBeNear(edge, HALF_PIXEL)

		expect(
			iconEnd(present(getSlot(container, 'grid-phone-menu').lastElementChild, 'menu')),
		).toBeNear(edge, HALF_PIXEL)
	})

	it('puts one gap between the search field, the sort icon, and the filter icon', () => {
		const { container } = renderPhone({
			columns: columns.map((column) =>
				column.id === 'city' ? { ...column, sortable: true, filterable: true } : column,
			),
			columnFilters: { defaultValue: [] },
			search: {},
		})

		const [sort, filter] = [
			...getSlot(container, 'grid-phone-menu').querySelectorAll('[data-slot="icon"]'),
		].map((icon) => icon.getBoundingClientRect()) as [DOMRect, DOMRect]

		const field = getSlot(container, 'control-frame').getBoundingClientRect()

		// The `lg` gap at the `md` step.
		expect(sort.left - field.right).toBeNear(16, HALF_PIXEL)

		expect(filter.left - sort.right).toBeNear(16, HALF_PIXEL)
	})

	it('puts the columns of a list at the end on a line of their own', () => {
		const { cell } = renderPhone({ phoneColumns: ['name', 'gap', 'id', ['count', 'last']] })

		const box = (id: string) => cell(id).getBoundingClientRect()

		// Each of the four values fits on one line, so only the break parts them.
		expect(box('id').top).toBeCloseTo(box('gap').top, 0)

		expect(box('count').top).toBeGreaterThan(box('id').top)

		expect(box('count').left).toBe(box('name').left)

		expect(middle(cell('last'))).toBeCloseTo(middle(cell('count')), 0)

		// The last line has the muted ink of a value.
		const ink = (id: string) => getComputedStyle(cell(id)).color

		expect(ink('last')).toBe(ink('gap'))

		expect(ink('last')).not.toBe(ink('name'))
	})

	const middle = (element: Element) => {
		const { top, height } = element.getBoundingClientRect()

		return top + height / 2
	}

	it.each<Pick<GridProps<Row>, 'phoneColumns' | 'phoneLeadSize'> & { size: number }>([
		{ phoneColumns: ['name'], size: 40 },
		{ phoneColumns: ['name', 'id', ['count']], size: 40 },
		{ phoneColumns: ['name', 'id'], phoneLeadSize: 'md', size: 60 },
		{ phoneColumns: ['name'], phoneLeadSize: 'lg', size: 80 },
	])(
		'puts a picture of $size px on the center of the row, beside $phoneColumns',
		({ size, ...props }) => {
			const { container, row, cell } = renderPhone({
				...props,
				phoneLead: () => <i data-testid="lead" className="size-full" />,
			})

			const picture = present(row.querySelector('[data-testid=lead]'), 'the picture')

			const box = picture.getBoundingClientRect()

			expect([box.width, box.height]).toEqual([size, size])

			// The rule of the row takes 1px of its height.
			expect(Math.abs(middle(picture) - middle(row))).toBeLessThanOrEqual(0.5)

			expect(box.left).toBe(row.getBoundingClientRect().left)

			// The title is pinned, and the picture is outside its clip.
			expect(present(picture.closest('td'), 'the cell')).not.toBe(cell('name'))

			// 12px is between the picture and the text of the title.
			const text = present(cell('name').querySelector('[data-grid-content]'), 'the title')

			expect(text.getBoundingClientRect().left - box.right).toBeCloseTo(12, 0)

			expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(size + 16)

			const region = getSlot(container, 'table')

			expect(region.scrollWidth).toBe(region.clientWidth)
		},
	)

	it('gives each column a line and centers the controls on the row beside a picture', () => {
		const { row, cell } = renderPhone({
			columns: [{ id: 'pick', selectable: true }, ...columns],
			phoneColumns: ['name', 'id', 'count'],
			phoneLead: () => <i data-testid="lead" />,
		})

		const box = (id: string) => cell(id).getBoundingClientRect()

		const button = present(row.querySelector('button[aria-label=Do]'), 'the button')

		const checkbox = getSlot(row, 'checkbox')

		for (const control of [button, checkbox]) {
			expect(Math.abs(middle(control) - middle(row))).toBeLessThanOrEqual(1)
		}

		// The lines are under each other, between the two controls.
		expect(box('id').top).toBeGreaterThan(box('name').top)

		expect(box('count').top).toBeGreaterThan(box('id').top)

		for (const id of ['name', 'id', 'count']) {
			expect(box(id).left).toBe(box('name').left)

			expect(box(id).left).toBeGreaterThanOrEqual(checkbox.getBoundingClientRect().right)

			expect(box(id).right).toBeLessThanOrEqual(button.getBoundingClientRect().left)
		}
	})

	it.each([
		{ place: 'first', columns: [{ id: 'pick', selectable: true }, ...columns] },
		{ place: 'last', columns: [...columns, { id: 'pick', selectable: true }] },
	])('puts a checkbox column that is $place before a picture, with even spaces', (props) => {
		const { row, cell } = renderPhone({
			columns: props.columns,
			// A pin would move the checkbox column to the front.
			pinning: undefined,
			phoneLead: () => <i data-testid="lead" className="size-full" />,
		})

		const box = (element: Element) => element.getBoundingClientRect()

		const picture = box(present(row.querySelector('[data-testid=lead]'), 'the picture'))

		const checkbox = box(getSlot(row, 'checkbox'))

		const title = box(present(cell('name').querySelector('[data-grid-content]'), 'the title'))

		// The table clips what goes past the row, and the focus ring takes 4px around the checkbox.
		expect(checkbox.left - box(row).left).toBeGreaterThanOrEqual(4)

		// The box of a checkbox has 1px around it.
		expect(picture.left - checkbox.right - 1).toBeCloseTo(12, 0)

		expect(title.left - picture.right).toBeCloseTo(12, 0)
	})

	it('leaves the wash of a striped row to the row, under its picture too', () => {
		const { container } = renderPhone({ striped: true, phoneLead: () => <i data-testid="lead" /> })

		const washes = [...container.querySelectorAll('[data-testid=lead]')].map((picture) =>
			getComputedStyle(present(picture.closest('td'), 'the cell')).getPropertyValue('--row-wash'),
		)

		expect(washes).toEqual(rows.map(() => ''))
	})

	it('centers the checkbox on the title line', () => {
		const { row, cell } = renderPhone({
			columns: [{ id: 'pick', selectable: true }, ...columns],
		})

		expect(middle(getSlot(row, 'checkbox'))).toBeCloseTo(middle(cell('name')), 0)
	})

	it('shows the rule of the row alone in an outline grid', () => {
		const { row, cell } = renderPhone({ outline: true })

		expect(getComputedStyle(cell('name')).borderBottomWidth).toBe('0px')

		expect(getComputedStyle(row).borderBottomWidth).toBe('1px')
	})

	it('moves the cursor over the cells on screen only', async () => {
		const { table } = renderPhone({ onRowClick: () => {} })

		const active = () => ariaTarget(table, 'aria-activedescendant').dataset.gridCol

		table.focus()

		// The first column is hidden, so the cursor starts at the next one.
		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(active()).toBe('name'))

		await userEvent.keyboard('{ArrowRight}')

		await waitFor(() => expect(active()).toBe('id'))

		// A hidden column is between the two, in each direction.
		await userEvent.keyboard('{ArrowLeft}')

		await waitFor(() => expect(active()).toBe('name'))

		await userEvent.keyboard('{Home}')

		await waitFor(() => expect(active()).toBe('name'))

		// The header row is hidden, so the cursor stays in the body.
		await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')

		await waitFor(() => expect(active()).toBe('name'))

		expect(ariaTarget(table, 'aria-activedescendant').closest('tbody')).not.toBeNull()
	})

	it.each<{ phoneColumns: GridProps<Row>['phoneColumns'] }>([
		{ phoneColumns: ['name', 'id', 'count'] },
		{ phoneColumns: ['name', 'id', ['count']] },
	])(
		'gives the free space of a loading row to its text cells: $phoneColumns',
		({ phoneColumns }) => {
			const { container } = renderUI(
				<Grid<Row>
					columns={columns}
					rows={[]}
					getKey={(row) => row.id}
					phoneColumns={phoneColumns}
					loading
				/>,
			)

			const cells = [...present(container.querySelector('tbody tr'), 'a loading row').children]

			// In the order of the columns. A hidden cell has no size to give.
			expect(
				cells
					.filter((cell) => getComputedStyle(cell).display !== 'none')
					.map((cell) => getComputedStyle(cell).flexGrow),
			).toEqual(['1', '1', '1', '0'])
		},
	)

	it('breaks a loading row before its last line, as the row that arrives', () => {
		const { container } = renderUI(
			<Grid<Row>
				columns={columns}
				rows={[]}
				getKey={(row) => row.id}
				phoneColumns={['name', 'id', ['count']]}
				loading
			/>,
		)

		const cells = present(container.querySelector('tbody tr'), 'a loading row').children

		const top = (id: string) =>
			present(cells[columns.findIndex((column) => column.id === id)], id).getBoundingClientRect()
				.top

		expect(top('count')).toBeGreaterThan(top('id'))
	})

	it('keeps the cursor on a shown column when the row is not mounted yet', async () => {
		const many = Array.from({ length: 400 }, (_, index) => ({
			id: index + 1,
			name: `Row ${index + 1}`,
			city: 'Oslo',
			count: index,
		}))

		const { table } = renderPhone({
			rows: many,
			columns: columns.filter((column) => !column.actions),
			maxHeight: '300px',
			onRowClick: () => {},
		})

		const active = () => ariaTarget(table, 'aria-activedescendant')

		table.focus()

		await userEvent.keyboard('{Control>}{End}{/Control}')

		await waitFor(() => expect(active().closest('tr')).toHaveTextContent('Row 400'))

		// The last column is hidden, so the end of the row is the one before it.
		expect(active().dataset.gridCol).toBe('count')

		// The first column is hidden, and the first row left the window.
		await userEvent.keyboard('{Control>}{Home}{/Control}')

		await waitFor(() => expect(active()).toHaveTextContent('Row 1'))

		expect(active().dataset.gridCol).toBe('name')
	})

	it('moves the focus to a control on screen when a batch action clears the selection', async () => {
		const { container } = renderUI(
			<Grid<Row>
				columns={[{ id: 'pick', selectable: true }, ...columns]}
				rows={rows}
				getKey={(row) => row.id}
				phoneColumns={['name']}
				selection={{
					defaultValue: new Set([1]),
					batchActions: ({ setSelection }) => (
						<button type="button" onClick={() => setSelection(new Set())}>
							Clear
						</button>
					),
				}}
			/>,
		)

		await userEvent.click(page.getByRole('button', { name: 'Clear' }))

		// The select-all checkbox comes first, but its header row is hidden.
		await waitFor(() => expect(document.activeElement?.closest('tbody')).not.toBeNull())

		expect(container).toContainElement(document.activeElement as HTMLElement)
	})
})
