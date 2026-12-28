import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { NEW_ROW_ADD_COLUMN_ID } from '../../modules/grid/engine/grid-new-row-column'
import type { GridPhone } from '../../modules/grid/engine/grid-phone'
import { phonePlace, samePhone, shownPhone } from '../../modules/grid/engine/grid-phone'
import { createGroup, createRule } from '../../modules/query/engine/query-node'
import { bySlot, getSlot, renderUI, screen, setupUser, within } from '../helpers'

type Row = { id: number; name: string; city: string; count: number }

const rows: Row[] = [
	{ id: 1, name: 'Bea', city: 'Oslo', count: 2 },
	{ id: 2, name: 'Abe', city: 'Rome', count: 1 },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', value: (row) => row.name, cell: (row) => row.name },
	{ id: 'city', title: 'City', value: (row) => row.city, cell: (row) => row.city },
	{ id: 'count', title: 'Count', value: (row) => row.count, cell: (row) => row.count },
	{ id: 'note', title: 'Note', sortable: false, cell: () => 'Note' },
]

function PhoneGrid(props: Partial<GridProps<Row>>) {
	return (
		<Grid<Row>
			columns={columns}
			rows={rows}
			getKey={(row) => row.id}
			phoneColumns={['name', 'count']}
			{...props}
		/>
	)
}

const names = () => screen.getAllByText(/^(Abe|Bea)$/).map((cell) => cell.textContent)

/** The sort button of the phone menu. The hidden header has a button of the same name. */
const sortButton = () =>
	within(getSlot(document.body, 'grid-phone-menu')).getByRole('button', { name: 'Sort by Name' })

/** A filter of one column that is on. */
const on = (id: string) => ({
	id,
	value: createGroup('and', [
		{ ...createRule({ name: id, label: id, type: 'text' }), operator: 'contains', value: 'o' },
	]),
})

describe('phonePlace', () => {
	it.each([
		[{ id: 'name' }, 'title'],
		[{ id: 7 }, 'value'],
		[{ id: 'badge' }, 'last'],
		[{ id: 'city' }, 'hidden'],
		[{ id: 'pick', selectable: true }, 'start'],
		[{ id: 'open', expander: true }, 'start'],
		[{ id: 'grip', handle: true }, 'start'],
		[{ id: 'do', actions: () => null }, 'end'],
		[{ id: NEW_ROW_ADD_COLUMN_ID, actions: () => null }, 'hidden'],
	])('puts %o at %s', (column, place) => {
		expect(
			phonePlace(column as GridColumn<Row>, {
				ids: ['name', '7', 'badge'],
				lastFrom: 2,
				leadSize: 'sm',
			}),
		).toBe(place)
	})
})

describe('phoneLead', () => {
	const lead = (row: Row) => <span data-testid="lead">{row.name[0]}</span>

	it('gives each row its picture, in a cell that no column owns', () => {
		renderUI(<PhoneGrid phoneLead={lead} />)

		const pictures = screen.getAllByTestId('lead')

		expect(pictures.map((picture) => picture.textContent)).toEqual(['B', 'A'])

		const cell = pictures[0]?.closest('td')

		expect(cell).toHaveRole('cell')

		expect(cell).not.toHaveAttribute('data-grid-col')

		// An outline table draws its start edge on the first cell.
		expect(cell?.parentElement?.lastElementChild).toBe(cell)
	})

	it('takes the role of the other cells of a grid with a cursor', () => {
		renderUI(<PhoneGrid phoneLead={lead} onRowClick={() => {}} />)

		expect(screen.getAllByTestId('lead')[0]?.closest('td')).toHaveRole('gridcell')
	})

	it('keeps the picture of a row while the row loads', () => {
		renderUI(<PhoneGrid phoneLead={lead} isRowLoading={(row) => row.id === 1} />)

		expect(screen.getAllByTestId('lead').map((picture) => picture.textContent)).toEqual(['B', 'A'])
	})

	it('shows no picture in a grid with no phone layout', () => {
		renderUI(<PhoneGrid phoneLead={lead} phoneColumns={undefined} />)

		expect(screen.queryByTestId('lead')).toBeNull()
	})

	it('shows the pictures of a new function', () => {
		const { rerender } = renderUI(<PhoneGrid phoneLead={lead} />)

		rerender(<PhoneGrid phoneLead={(row) => <i data-testid="lead">{row.city}</i>} />)

		expect(screen.getAllByTestId('lead').map((picture) => picture.textContent)).toEqual([
			'Oslo',
			'Rome',
		])
	})

	it('opens the row on a click of its picture', async () => {
		const onRowClick = vi.fn()

		renderUI(<PhoneGrid phoneLead={lead} onRowClick={onRowClick} />)

		await setupUser().click(screen.getAllByTestId('lead')[1] as HTMLElement)

		expect(onRowClick.mock.calls[0]?.[0]).toBe(rows[1])
	})
})

describe('shownPhone', () => {
	it('gives the place of a hidden title to the next column', () => {
		expect(shownPhone(['name', 7, 'city'], new Set(['name']))).toEqual({
			ids: ['7', 'city'],
			lastFrom: 2,
			leadSize: 'sm',
		})
	})

	it('starts the last line at the first shown column of the list at the end', () => {
		expect(shownPhone(['name', 'city', ['count', 7]], new Set(['city', 'count']))).toEqual({
			ids: ['name', '7'],
			lastFrom: 1,
			leadSize: 'sm',
		})
	})

	it('has no last line while the reader hides each of its columns', () => {
		expect(shownPhone(['name', 'city', ['count']], new Set(['count']))).toEqual({
			ids: ['name', 'city'],
			lastFrom: 2,
			leadSize: 'sm',
		})
	})

	it('is null while the reader hides each column', () => {
		expect(shownPhone(['name', ['count']], new Set(['name', 'count']))).toBeNull()
	})
})

describe('samePhone', () => {
	it('holds for the same columns on the same lines, beside a picture of the same size, only', () => {
		const phone: GridPhone = { ids: ['name', 'city'], lastFrom: 1, leadSize: 'sm' }

		expect(samePhone(phone, { ...phone, ids: ['name', 'city'] })).toBe(true)

		expect(samePhone(phone, { ...phone, lastFrom: 2 })).toBe(false)

		expect(samePhone(phone, { ...phone, ids: ['name', 'count'] })).toBe(false)

		expect(samePhone(phone, { ...phone, leadSize: 'lg' })).toBe(false)

		expect(samePhone(phone, null)).toBe(false)
	})
})

describe('Grid phoneColumns: the sort menu', () => {
	it('shows the direction as an icon, and sorts by the column that the reader picks', async () => {
		const user = setupUser()

		renderUI(<PhoneGrid sort={{ defaultValue: [{ column: 'name', direction: 'desc' }] }} />)

		expect(names()).toEqual(['Bea', 'Abe'])

		expect(sortButton().querySelector('.lucide-arrow-down')).toBeInTheDocument()

		expect(sortButton()).toHaveTextContent('')

		expect(sortButton()).toHaveAttribute('data-variant', 'flush')

		await user.click(sortButton())

		// A column that does not sort has no item.
		expect(screen.getAllByRole('menuitemcheckbox').map((item) => item.textContent)).toEqual([
			'Name',
			'City',
			'Count',
			'Sort ascending',
			'Sort descending',
		])

		// The menu says what it does, not the sort that is on.
		expect(screen.getByRole('menu', { name: 'Sort' })).toBeInTheDocument()

		expect(screen.getByRole('menuitemcheckbox', { name: 'Name' })).toBeChecked()

		expect(screen.getByRole('menuitemcheckbox', { name: 'Sort descending' })).toBeChecked()

		await user.click(screen.getByRole('menuitemcheckbox', { name: 'Sort ascending' }))

		expect(names()).toEqual(['Abe', 'Bea'])

		expect(sortButton().querySelector('.lucide-arrow-up')).toBeInTheDocument()
	})

	it('shows the title of the sorted column beside the icon without iconOnly', () => {
		renderUI(
			<PhoneGrid
				sort={{
					defaultValue: [{ column: 'name', direction: 'asc' }],
					toolbar: { iconOnly: false },
				}}
			/>,
		)

		expect(sortButton()).toHaveTextContent('Name')

		expect(sortButton().querySelector('.lucide-arrow-up')).toBeInTheDocument()
	})

	it('shows "Sort" beside the icon while nothing sorts', () => {
		renderUI(<PhoneGrid sort={{ toolbar: { iconOnly: false } }} />)

		const menu = within(getSlot(document.body, 'grid-phone-menu'))

		const button = menu.getByRole('button', { name: 'Sort' })

		expect(button).toHaveTextContent('Sort')

		expect(button.querySelector('.lucide-arrow-up-down')).toBeInTheDocument()
	})

	it('leaves the sort button out with toolbar={false}, and still sorts by a header', async () => {
		const user = setupUser()

		renderUI(<PhoneGrid sort={{ toolbar: false }} />)

		expect(bySlot(document.body, 'grid-toolbar')).toBeNull()

		await user.click(screen.getByRole('button', { name: 'Sort by Name' }))

		expect(names()).toEqual(['Abe', 'Bea'])
	})

	it('keeps the filter button with no sort button', () => {
		renderUI(
			<PhoneGrid
				sort={{ toolbar: false }}
				columns={columns.map((column) => ({ ...column, filterable: true }))}
			/>,
		)

		const menu = within(getSlot(document.body, 'grid-phone-menu'))

		expect(menu.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
			'Filter',
		])
	})

	it('keeps the direction when the column changes', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(<PhoneGrid sort={{ value: [{ column: 'name', direction: 'desc' }], onValueChange }} />)

		await user.click(sortButton())

		await user.click(screen.getByRole('menuitemcheckbox', { name: 'Count' }))

		expect(onValueChange).toHaveBeenCalledWith([{ column: 'count', direction: 'desc' }])
	})

	it('clears the sort', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(<PhoneGrid sort={{ value: [{ column: 'name', direction: 'asc' }], onValueChange }} />)

		await user.click(sortButton())

		await user.click(screen.getByRole('menuitem', { name: 'Clear sort' }))

		expect(onValueChange).toHaveBeenCalledWith([])
	})

	it('clears the sort of a grid with no sort options', async () => {
		const user = setupUser()

		renderUI(<PhoneGrid />)

		const menu = within(getSlot(document.body, 'grid-phone-menu'))

		await user.click(menu.getByRole('button', { name: 'Sort' }))

		await user.click(screen.getByRole('menuitemcheckbox', { name: 'Name' }))

		await user.click(sortButton())

		await user.click(screen.getByRole('menuitem', { name: 'Clear sort' }))

		expect(menu.getByRole('button', { name: 'Sort' })).toBeInTheDocument()
	})

	it('does not clear a sort that only toggles', async () => {
		const user = setupUser()

		renderUI(
			<PhoneGrid
				sort={{ defaultValue: [{ column: 'name', direction: 'asc' }], cycle: 'toggle' }}
			/>,
		)

		await user.click(sortButton())

		expect(screen.queryByRole('menuitem', { name: 'Clear sort' })).toBeNull()
	})

	it('offers no direction while nothing sorts', async () => {
		const user = setupUser()

		renderUI(<PhoneGrid />)

		await user.click(screen.getByRole('button', { name: 'Sort' }))

		expect(screen.queryByRole('menuitemcheckbox', { name: 'Sort ascending' })).toBeNull()
	})

	it('opens the filter of a column from the filter menu', async () => {
		const user = setupUser()

		renderUI(
			<PhoneGrid
				columns={columns.map((column) =>
					column.id === 'city' ? { ...column, filterable: true } : column,
				)}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Filter' }))

		await user.click(screen.getByRole('menuitemcheckbox', { name: 'City' }))

		expect(await screen.findByRole('dialog', { name: /City/ })).toBeInTheDocument()
	})

	it('shows one menu, beside the content of the toolbar', () => {
		renderUI(<PhoneGrid search={{}} toolbar={<button type="button">Region</button>} />)

		expect(screen.getAllByRole('button', { name: 'Sort' })).toHaveLength(1)
	})

	it('shows the menu beside the search when the toolbar renders nothing', () => {
		renderUI(<PhoneGrid search={{}} toolbar={false} />)

		expect(screen.getAllByRole('button', { name: 'Sort' })).toHaveLength(1)
	})

	it('keeps the search field and its focus as the toolbar gets content and loses it', () => {
		const region = <button type="button">Region</button>

		const { rerender } = renderUI(<PhoneGrid search={{}} toolbar={region} />)

		const field = screen.getByRole('searchbox')

		field.focus()

		rerender(<PhoneGrid search={{}} />)

		expect(screen.getByRole('searchbox')).toBe(field)

		expect(field).toHaveFocus()

		rerender(<PhoneGrid search={{}} toolbar={region} />)

		expect(screen.getByRole('searchbox')).toBe(field)

		expect(field).toHaveFocus()
	})

	it('has no line for the search of a grid with no search', () => {
		const { container } = renderUI(<PhoneGrid toolbar={<button type="button">Region</button>} />)

		expect(getSlot(container, 'grid-toolbar').firstElementChild?.children).toHaveLength(1)
	})

	it('sorts by one column when no other column sorts', () => {
		renderUI(
			<PhoneGrid
				columns={columns.map((column) => ({ ...column, sortable: column.id === 'name' }))}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Sort' })).toBeInTheDocument()
	})

	it('keeps the batch actions of a toolbar with no other row on a wide screen', () => {
		const props = { batchActions: () => <button type="button">Delete</button> }

		const { container, rerender } = renderUI(
			<PhoneGrid selection={{ value: new Set(), ...props }} />,
		)

		// The menus are the only content, so the toolbar leaves with them.
		expect(getSlot(container, 'grid-toolbar')).toHaveClass('sm:hidden')

		rerender(<PhoneGrid selection={{ value: new Set([1]), ...props }} />)

		const toolbar = getSlot(container, 'grid-toolbar')

		expect(toolbar).not.toHaveClass('sm:hidden')

		// The row of the menus leaves alone, so it adds no gap over the actions.
		expect(toolbar.firstElementChild).toHaveClass('sm:hidden')
	})

	it('has no filter menu when no column filters', () => {
		renderUI(<PhoneGrid />)

		expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull()
	})

	it('checks the column whose filter is on, and no other', async () => {
		const user = setupUser()

		renderUI(
			<PhoneGrid
				columns={columns.map((column) => ({ ...column, filterable: true }))}
				columnFilters={{ defaultValue: [on('city')] }}
			/>,
		)

		const menu = within(getSlot(document.body, 'grid-phone-menu'))

		await user.click(menu.getByRole('button', { name: 'Filter City, active' }))

		expect(
			screen.getAllByRole('menuitemcheckbox', { checked: true }).map((item) => item.textContent),
		).toEqual(['City'])
	})

	it('names each column whose filter is on, and checks it in the menu', async () => {
		const user = setupUser()

		renderUI(
			<PhoneGrid
				columns={columns.map((column) => ({ ...column, filterable: true }))}
				columnFilters={{
					// The blank filter of the third column filters nothing.
					defaultValue: [on('name'), on('city'), { id: 'count', value: createGroup('and', []) }],
				}}
			/>,
		)

		const menu = within(getSlot(document.body, 'grid-phone-menu'))

		const button = menu.getByRole('button', { name: 'Filter Name and City, active' })

		expect(button).toHaveAttribute('data-variant', 'flush')

		expect(button.className).toMatch(/text-blue/)

		// The shape states the filter too, not the color alone (WCAG 1.4.1).
		expect(button.querySelector('.lucide-list-filter-plus')).toBeInTheDocument()

		await user.click(button)

		expect(screen.getByRole('menu', { name: 'Filter' })).toBeInTheDocument()

		expect(
			screen.getAllByRole('menuitemcheckbox', { checked: true }).map((item) => item.textContent),
		).toEqual(['Name', 'City'])
	})

	it('clears the filters from the filter menu, which holds the button of the toolbar on a phone', async () => {
		const user = setupUser()

		renderUI(
			<PhoneGrid
				columns={columns.map((column) => ({ ...column, filterable: true }))}
				columnFilters={{ defaultValue: [on('city')] }}
			/>,
		)

		const menu = within(getSlot(document.body, 'grid-phone-menu'))

		expect(screen.getByRole('button', { name: 'Clear filters' })).toHaveClass(
			'hidden',
			'sm:inline-flex',
		)

		await user.click(menu.getByRole('button', { name: 'Filter City, active' }))

		await user.click(screen.getByRole('menuitem', { name: 'Clear filters' }))

		await user.click(menu.getByRole('button', { name: 'Filter' }))

		expect(screen.queryByRole('menuitem', { name: 'Clear filters' })).toBeNull()

		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
	})

	it('keeps "Clear filters" in the toolbar for a filter of a hidden column', () => {
		renderUI(
			<PhoneGrid
				columns={columns.map((column) => ({ ...column, filterable: true }))}
				columnFilters={{ defaultValue: [on('city')] }}
				columnManager={{ hidden: new Set(['city']) }}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Clear filters' })).not.toHaveClass('hidden')
	})

	it('renders no menu when no column sorts or filters', () => {
		const { container } = renderUI(
			<PhoneGrid columns={columns.map((column) => ({ ...column, sortable: false }))} />,
		)

		expect(bySlot(container, 'grid-toolbar')).toBeNull()
	})
})

describe('Grid phoneColumns: the table', () => {
	const phoneTable = (container: HTMLElement) => container.querySelector('table[data-grid-phone]')

	it('states the roles that a change of the display can drop', () => {
		const { container } = renderUI(<PhoneGrid />)

		expect(container.querySelectorAll('table[role="table"]')).toHaveLength(1)

		expect(container.querySelectorAll('tbody tr[role="row"]')).toHaveLength(2)

		expect(container.querySelectorAll('tbody td[role="cell"]')).toHaveLength(8)
	})

	it('keeps the gridcell role of a grid with a cursor', () => {
		const { container } = renderUI(<PhoneGrid onRowClick={() => {}} />)

		expect(phoneTable(container)).toHaveRole('grid')

		expect(container.querySelectorAll('tbody td[role="gridcell"]')).toHaveLength(8)
	})

	it('keeps the gridcell role in a grid whose columns move', () => {
		const { container } = renderUI(<PhoneGrid onRowClick={() => {}} columnReorder />)

		expect(container.querySelectorAll('tbody td[role="gridcell"]')).toHaveLength(8)
	})

	it('follows a new list of columns', () => {
		const { container, rerender } = renderUI(<PhoneGrid phoneColumns={['name', 'count']} />)

		const cell = (id: string) => container.querySelector(`tbody [data-grid-col="${id}"]`)

		expect(cell('city')).toHaveClass('[:where(&)]:hidden')

		rerender(<PhoneGrid phoneColumns={['name', 'city']} />)

		expect(cell('city')).not.toHaveClass('[:where(&)]:hidden')

		expect(cell('count')).toHaveClass('[:where(&)]:hidden')
	})

	it.each<[string, Partial<GridProps<Row>>]>([
		['each named column hidden', { preferences: { hidden: ['name', 'count'] } }],
		['no phoneColumns', { phoneColumns: undefined }],
		['expandable rows', { expandable: { render: () => 'Detail' } }],
		['editing', { editable: { rows: new Set(), onCommit: () => {} } }],
		['a grand total', { grandTotalRow: true }],
		['grouped rows', { groupBy: { defaultValue: 'city' } }],
	])('has no phone layout with %s', (_, props) => {
		const { container } = renderUI(<PhoneGrid {...props} />)

		expect(phoneTable(container)).toBeNull()

		expect(container.querySelector('table')).not.toHaveClass('block')

		expect(bySlot(container, 'grid-phone-menu')).toBeNull()
	})
})
