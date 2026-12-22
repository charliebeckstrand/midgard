import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import { Grid } from '../../modules/grid'
import { ControlScope } from '../../primitives/control/context'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { DensityProvider } from '../../providers/density'
import {
	bySlot,
	fireEvent,
	getSlot,
	readDensityStep,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
} from '../helpers'

describe('Grid', () => {
	type Row = { name: string; age: number }

	const columns = [
		{ id: 'name', title: 'Name', cell: (row: Row) => row.name },
		{ id: 'age', title: 'Age', cell: (row: Row) => row.age },
	]

	const rows: Row[] = [
		{ name: 'Alice', age: 30 },
		{ name: 'Bob', age: 25 },
	]

	const getKey = (row: Row) => row.name

	it('takes a readonly rows array, and sorts and totals it with no change to it', () => {
		const frozen: readonly Row[] = Object.freeze([...rows])

		// A consumer callback typed with a mutable array still compiles.
		const oldest = (list: Row[]) => Math.max(...list.map((row) => row.age))

		renderUI(
			<Grid
				columns={[
					{
						id: 'name',
						title: 'Name',
						cell: (row: Row) => row.name,
						value: (row: Row) => row.name,
						sortable: true,
					},
					{
						id: 'age',
						title: 'Age',
						cell: (row: Row) => row.age,
						value: (row: Row) => row.age,
						aggregate: oldest,
					},
				]}
				rows={frozen}
				getKey={getKey}
				sort={{ defaultValue: [{ column: 'name', direction: 'desc' }] }}
				grandTotalRow
			/>,
		)

		const names = screen.getAllByText(/^(Alice|Bob)$/).map((node) => node.textContent)

		expect(names).toEqual(['Bob', 'Alice'])

		expect(frozen.map((row) => row.name)).toEqual(['Alice', 'Bob'])

		// The age of Alice, and the grand total that `oldest` gives.
		expect(screen.getAllByText('30')).toHaveLength(2)
	})

	it('marks the table aria-busy while loading and clears it otherwise', () => {
		const { rerender } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} loading />)

		expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')

		rerender(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(screen.getByRole('table')).not.toHaveAttribute('aria-busy')
	})

	it('renders a default empty state when there are no rows', () => {
		renderUI(<Grid columns={columns} rows={[]} getKey={getKey} />)

		expect(screen.getByText('No items')).toBeInTheDocument()
	})

	it('renders custom empty content when `empty` is provided', () => {
		renderUI(<Grid columns={columns} rows={[]} getKey={getKey} empty="No people match" />)

		expect(screen.getByText('No people match')).toBeInTheDocument()
	})

	it('prefers the loading skeleton over the empty state', () => {
		renderUI(<Grid columns={columns} rows={[]} getKey={getKey} loading />)

		expect(screen.queryByText('No items')).not.toBeInTheDocument()
	})

	it('draws a single skeleton row in the loading state', () => {
		const { container } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} loading />)

		// One loading row, with a skeleton cell per column.
		expect(container.querySelectorAll('tbody tr')).toHaveLength(1)

		expect(container.querySelectorAll('tbody [data-slot="placeholder"]')).toHaveLength(
			columns.length,
		)
	})

	it('renders a selection checkbox column when a column declares selectable', () => {
		const selectColumns = [{ id: 'select', selectable: true }, ...columns]

		renderUI(<Grid columns={selectColumns} rows={rows} getKey={getKey} />)

		const checkboxes = screen.getAllByRole('checkbox', { name: /Select row/ })

		expect(checkboxes.length).toBe(rows.length)
	})

	it('renders custom actions cells when a column declares actions', () => {
		const actionsColumns = [
			...columns,
			{
				id: 'actions',
				actions: (row: { name: string }) => <button type="button">Edit {row.name}</button>,
			},
		]

		renderUI(<Grid columns={actionsColumns} rows={rows} getKey={getKey} />)

		expect(screen.getByRole('button', { name: 'Edit Alice' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Edit Bob' })).toBeInTheDocument()
	})

	it('spreads per-row props from cellProps onto the cell', () => {
		const cellPropsColumns = [
			{
				id: 'name',
				title: 'Name',
				cell: (row: { name: string }) => row.name,
				cellProps: (row: { name: string }) => ({
					'data-row-name': row.name,
					className: 'extra-cell',
				}),
			},
		]

		const { container } = renderUI(<Grid columns={cellPropsColumns} rows={rows} getKey={getKey} />)

		const cells = container.querySelectorAll('tbody td')

		const aliceCell = Array.from(cells).find((c) => c.getAttribute('data-row-name') === 'Alice')

		expect(aliceCell).toBeDefined()

		expect(aliceCell?.className).toContain('extra-cell')
	})

	it('renders an empty cell when a column has no cell renderer', () => {
		const sparseColumns = [{ id: 'empty', title: 'Empty' }]

		const { container } = renderUI(<Grid columns={sparseColumns} rows={rows} getKey={getKey} />)

		const cells = container.querySelectorAll('tbody td')

		expect(cells.length).toBe(rows.length)

		for (const cell of cells) {
			expect(cell.textContent).toBe('')
		}
	})

	describe('sortable columns', () => {
		const sortableColumns = [
			{
				id: 'name',
				title: 'Name',
				cell: (row: { name: string }) => row.name,
				sortable: true,
			},
			{
				id: 'age',
				title: 'Age',
				cell: (row: { age: number }) => row.age,
				sortable: true,
			},
		]

		it('renders a sort button for sortable columns', () => {
			renderUI(<Grid columns={sortableColumns} rows={rows} getKey={getKey} />)

			expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument()
		})

		it('exposes the current sort direction via aria-sort', () => {
			renderUI(
				<Grid
					columns={sortableColumns}
					rows={rows}
					getKey={getKey}
					sort={{ defaultValue: [{ column: 'name', direction: 'asc' }] }}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Sort by Name' }).closest('th')).toHaveAttribute(
				'aria-sort',
				'ascending',
			)

			// An unsorted but sortable column reports "none".
			expect(screen.getByRole('button', { name: 'Sort by Age' }).closest('th')).toHaveAttribute(
				'aria-sort',
				'none',
			)
		})

		const nameAsc = { column: 'name', direction: 'asc' } as const

		const nameDesc = { column: 'name', direction: 'desc' } as const

		const ageAsc = { column: 'age', direction: 'asc' } as const

		it.each([
			['sorts a fresh column ascending', [], 'Name', false, [nameAsc]],
			// Starting at desc, the next click completes asc → desc → unsorted, the empty list.
			['clears the sort on the third click of a column', [nameDesc], 'Name', false, []],
			['adds a column to the sort on Shift-click', [nameAsc], 'Age', true, [nameAsc, ageAsc]],
		] as const)('%s', (_, defaultValue, title, shiftKey, expected) => {
			const onValueChange = vi.fn()

			renderUI(
				<Grid
					columns={sortableColumns}
					rows={rows}
					getKey={getKey}
					sort={{ defaultValue: [...defaultValue], onValueChange }}
				/>,
			)

			fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Sort by ${title}`) }), {
				shiftKey,
			})

			expect(onValueChange).toHaveBeenLastCalledWith(expected)
		})

		it.for([
			['asc', '.lucide-arrow-up'],
			['desc', '.lucide-arrow-down'],
		] as const)('renders the %s icon on the active sorted column', ([direction, icon]) => {
			renderUI(
				<Grid
					columns={sortableColumns}
					rows={rows}
					getKey={getKey}
					sort={{ value: [{ column: 'name', direction }] }}
				/>,
			)

			const sortButton = screen.getByRole('button', { name: 'Sort by Name' })

			expect(sortButton.querySelector(icon)).not.toHaveClass('invisible')

			// The non-active column holds a hidden arrow, so its header floor includes the arrow.
			const ageButton = screen.getByRole('button', { name: 'Sort by Age' })

			expect(ageButton.querySelector('svg')).toHaveClass('invisible')
		})

		it('falls back to the column id in the aria-label when title is not a string', () => {
			const richColumns = [
				{
					id: 'name',
					title: <span>Name</span>,
					cell: (row: { name: string }) => row.name,
					sortable: true,
				},
			]

			renderUI(<Grid columns={richColumns} rows={rows} getKey={getKey} />)

			expect(screen.getByRole('button', { name: 'Sort by name' })).toBeInTheDocument()
		})

		it('opts a column out of sorting with sortable: false while others default in', () => {
			const mixedColumns = [
				{
					id: 'name',
					title: 'Name',
					cell: (row: { name: string }) => row.name,
					sortable: false,
				},
				{ id: 'age', title: 'Age', cell: (row: { age: number }) => row.age },
			]

			renderUI(<Grid columns={mixedColumns} rows={rows} getKey={getKey} />)

			// The opted-out column has no sort control.
			expect(screen.queryByRole('button', { name: 'Sort by Name' })).not.toBeInTheDocument()

			// A column that declares nothing sorts by default.
			expect(screen.getByRole('button', { name: 'Sort by Age' })).toBeInTheDocument()
		})

		it('resolves engine row ids when an index-based getKey sorts client-side', async () => {
			const user = setupUser()

			// Duplicate ids force the key to fold in the row index: the docs "Sticky
			// header" pattern. A client sort reorders the rows while their engine ids
			// stay pinned to the original order, so a lookup key taken from the
			// rendered index used to miss `table.getRow` and throw "could not find
			// row with ID".
			type Dup = { id: number; label: string }

			const duplicateColumns = [
				{ id: 'label', title: 'Label', cell: (row: Dup) => row.label, sortable: true },
			]

			const duplicateRows: Dup[] = [
				{ id: 1, label: 'Charlie' },
				{ id: 2, label: 'Alice' },
				{ id: 1, label: 'Charlie' },
				{ id: 2, label: 'Alice' },
			]

			const { container } = renderUI(
				<Grid
					columns={duplicateColumns}
					rows={duplicateRows}
					getKey={(row, i) => `${row.id}-${i}`}
				/>,
			)

			const labels = () =>
				Array.from(container.querySelectorAll('tbody td')).map((td) => td.textContent)

			expect(labels()).toEqual(['Charlie', 'Alice', 'Charlie', 'Alice'])

			// The client sort reorders without a `getRow` miss; the rows land alphabetical.
			await user.click(screen.getByRole('button', { name: 'Sort by Label' }))

			expect(labels()).toEqual(['Alice', 'Alice', 'Charlie', 'Charlie'])
		})
	})

	describe('header customization', () => {
		it('applies headerClassName and width to sortable and selectable headers', () => {
			const columnsWithChrome = [
				{ id: 'select', selectable: true, headerClassName: 'sel-head', width: '40px' },
				{
					id: 'name',
					title: 'Name',
					cell: (row: { name: string }) => row.name,
					headerClassName: 'name-head',
					width: '200px',
					sortable: true,
				},
			]

			const { container } = renderUI(
				<Grid columns={columnsWithChrome} rows={rows} getKey={getKey} />,
			)

			const headers = container.querySelectorAll('thead th')

			expect((headers[0] as HTMLElement).className).toContain('sel-head')

			expect((headers[0] as HTMLElement).style.width).toBe('40px')

			expect((headers[1] as HTMLElement).className).toContain('name-head')

			// The automatic layout keeps a data column's `width` on its `<col>`.
			const cols = container.querySelectorAll<HTMLElement>('colgroup col')

			expect(cols[1]?.style.width).toBe('200px')
		})

		it('adds sticky-header chrome when header position is sticky', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					header={{ position: 'sticky' }}
					maxHeight="200px"
				/>,
			)

			// Sticky header forces the scroll wrapper to render.
			expect(container.querySelector('[style*="max-height"]')).toBeInTheDocument()
		})

		it('paints the sticky header with the surface fill, else the page ground', () => {
			// Regression: a fixed fill matched only one surface. A plain `bg.surface`
			// stood out on the mobile page, and the content-host fill stood out in a
			// mobile card. The header now reads `--surface-fill` from the surface that
			// holds it. The content host of the sidebar layout sets the fill of its flat
			// or card value. With no surface at all, it falls back to the page ground.
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					header={{ position: 'sticky' }}
					maxHeight="200px"
				/>,
			)

			const header = container.querySelector<HTMLElement>('thead th')

			expect(header).toHaveClass(
				'bg-(--surface-fill,var(--color-white))',
				'dark:bg-(--surface-fill,var(--color-zinc-950))',
			)
		})
	})

	describe('selection', () => {
		it('hides the select-all header checkbox when there are no rows', () => {
			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(<Grid columns={selectColumns} rows={[]} getKey={getKey} />)

			expect(screen.queryByRole('checkbox', { name: 'Select all rows' })).not.toBeInTheDocument()

			// The header still names its column, so no column header is empty.
			expect(screen.getByRole('columnheader', { name: 'Selection' })).toBeInTheDocument()
		})

		it('renders an active select-all checkbox header that toggles every row', async () => {
			const onValueChange = vi.fn()

			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(
				<Grid columns={selectColumns} rows={rows} getKey={getKey} selection={{ onValueChange }} />,
			)

			const user = setupUser()

			await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }))

			expect(onValueChange).toHaveBeenCalledOnce()

			const next = onValueChange.mock.calls[0]?.[0] as Set<string | number>

			expect(next.size).toBe(rows.length)
		})

		it('marks the select-all checkbox as indeterminate when only some rows are selected', () => {
			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(
				<Grid
					columns={selectColumns}
					rows={rows}
					getKey={getKey}
					selection={{ value: new Set(['Alice']) }}
				/>,
			)

			const checkbox = screen.getByRole('checkbox', { name: 'Select all rows' }) as HTMLInputElement

			expect(checkbox.indeterminate).toBe(true)
		})

		it('renders batchActions in a toolbar when there is a selection', () => {
			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(
				<Grid
					columns={selectColumns}
					rows={rows}
					getKey={getKey}
					selection={{
						value: new Set(['Alice']),
						batchActions: ({ selection }) => <button type="button">Delete {selection.size}</button>,
					}}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Delete 1' })).toBeInTheDocument()
		})

		// The batch row unmounts with an empty selection, and the focused action in it.
		it('moves focus out of the batch row before an action clears the selection', () => {
			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(
				<Grid
					columns={selectColumns}
					rows={rows}
					getKey={getKey}
					selection={{
						defaultValue: new Set(['Alice']),
						batchActions: ({ setSelection }) => (
							<button type="button" onClick={() => setSelection(new Set())}>
								Clear
							</button>
						),
					}}
				/>,
			)

			const clear = screen.getByRole('button', { name: 'Clear' })

			clear.focus()

			fireEvent.click(clear)

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()

			expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: /select all/i }))
		})

		it('hides the batch action button when no rows are selected', () => {
			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(
				<Grid
					columns={selectColumns}
					rows={rows}
					getKey={getKey}
					selection={{
						batchActions: ({ selection }) => <button type="button">Delete {selection.size}</button>,
					}}
				/>,
			)

			expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
		})

		it('fires toggleRow when an individual row checkbox is clicked', () => {
			const onValueChange = vi.fn()

			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			renderUI(
				<Grid columns={selectColumns} rows={rows} getKey={getKey} selection={{ onValueChange }} />,
			)

			fireEvent.click(screen.getByRole('checkbox', { name: 'Select row Alice' }))

			expect(onValueChange).toHaveBeenCalledOnce()
		})

		it('renders a row in the selected state when its rowKey is in the selection', () => {
			const selectColumns = [{ id: 'select', selectable: true }, ...columns]

			const { container } = renderUI(
				<Grid
					columns={selectColumns}
					rows={rows}
					getKey={getKey}
					selection={{ value: new Set(['Alice']) }}
				/>,
			)

			const selectedRow = container.querySelector('tbody tr[data-selected]')

			expect(selectedRow).toBeInTheDocument()
		})
	})

	describe('row loading', () => {
		it('emits loading chrome on individual rows', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					isRowLoading={(row) => row.name === 'Alice'}
				/>,
			)

			// The flag marks only the row that it reads. That row pulses (`hannou.busy`).
			expect(screen.getByText('Alice').closest('tr')).toHaveClass(
				'motion-safe:animate-pulse',
				'motion-reduce:opacity-50',
			)

			expect(screen.getByText('Bob').closest('tr')).not.toHaveClass('motion-safe:animate-pulse')
		})
	})

	describe('column manager', () => {
		it('renders the toolbar button when toolbar is set', () => {
			renderUI(
				<Grid columns={columns} rows={rows} getKey={getKey} columnManager={{ toolbar: true }} />,
			)

			expect(screen.getByRole('button', { name: 'Manage columns' })).toBeInTheDocument()
		})

		it('hides the toolbar button by default (context-menu only)', () => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

			expect(screen.queryByRole('button', { name: 'Manage columns' })).not.toBeInTheDocument()
		})

		it('hides the toolbar button when the manager is off', () => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} columnManager={false} />)

			// `columnManager={false}` is the master switch: no button, no menu item.
			expect(screen.queryByRole('button', { name: 'Manage columns' })).not.toBeInTheDocument()
		})

		it('keeps the manager to the toolbar when its context-menu surface is off', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnManager={{ toolbar: true, contextMenu: false }}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Manage columns' })).toBeInTheDocument()

			const header = screen.getAllByRole('columnheader')[0]

			if (!header) throw new Error('no column header')

			fireEvent.contextMenu(header)

			expect(screen.queryByRole('menuitem', { name: 'Manage columns' })).not.toBeInTheDocument()
		})

		it('opens the dialog from an item of a menu builder when its context-menu surface is off', async () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnManager={{ toolbar: true, contextMenu: false }}
					contextMenu={{
						column: (context) => [
							{ key: 'layout', label: 'Edit layout', onAction: context.chooseColumns },
						],
					}}
				/>,
			)

			fireEvent.contextMenu(screen.getAllByRole('columnheader')[0] as HTMLElement)

			fireEvent.click(screen.getByRole('menuitem', { name: 'Edit layout' }))

			expect(await screen.findByRole('dialog', { name: 'Manage columns' })).toBeInTheDocument()
		})

		it('mounts the dialog for a bound open state with both surfaces off', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnManager={{ contextMenu: false, open: true }}
				/>,
			)

			// Neither surface offers the manager, so the `open` binding is the only
			// way in: the dialog has to mount for it, or the binding is inert.
			expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
		})

		it('honors a custom label on the toolbar button', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnManager={{ toolbar: true, label: 'Manage' }}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Manage' })).toBeInTheDocument()

			expect(screen.queryByRole('button', { name: 'Manage columns' })).not.toBeInTheDocument()
		})

		it('drops hidden columns from the rendered header', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnManager={{ defaultHidden: new Set(['age']) }}
				/>,
			)

			expect(screen.queryByText('Age')).not.toBeInTheDocument()

			expect(screen.getByText('Name')).toBeInTheDocument()
		})

		it('reorders columns when columnOrder.value is provided', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnOrder={{ value: ['age', 'name'] }}
				/>,
			)

			const headers = Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent)

			expect(headers).toEqual(['Age', 'Name'])
		})

		it('keeps selectable and actions columns visible even when listed as hidden', () => {
			const selectColumns = [
				{ id: 'select', selectable: true },
				{ id: 'name', title: 'Name', cell: (row: { name: string }) => row.name },
				{
					id: 'actions',
					actions: (row: { name: string }) => <button type="button">Edit {row.name}</button>,
				},
			]

			renderUI(
				<Grid
					columns={selectColumns}
					rows={rows}
					getKey={getKey}
					columnManager={{
						defaultHidden: new Set(['select', 'actions', 'name']),
					}}
				/>,
			)

			// Select column survives: the checkbox column header still renders.
			expect(screen.getByRole('checkbox', { name: 'Select all rows' })).toBeInTheDocument()

			// Actions column survives: buttons still render in body.
			expect(screen.getByRole('button', { name: 'Edit Alice' })).toBeInTheDocument()

			// Regular hideable column is dropped.
			expect(screen.queryByText('Name')).not.toBeInTheDocument()
		})

		it('appends columns added after mount that are not in the stored order', () => {
			const { rerender, container } = renderUI(
				<Grid
					columns={[columns[0] as (typeof columns)[number]]}
					rows={rows}
					getKey={getKey}
					columnOrder={{ defaultValue: ['name'] }}
				/>,
			)

			expect(container.querySelectorAll('thead th')).toHaveLength(1)

			rerender(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnOrder={{ defaultValue: ['name'] }}
				/>,
			)

			const headers = Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent)

			expect(headers).toContain('Age')
		})

		it('forwards onHiddenChange to the manager dialog', async () => {
			const onHiddenChange = vi.fn()

			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnManager={{ toolbar: true, onHiddenChange }}
				/>,
			)

			const user = setupUser()

			await user.click(screen.getByRole('button', { name: 'Manage columns' }))

			await user.click(screen.getByRole('checkbox', { name: 'Show Age' }))

			expect(onHiddenChange).toHaveBeenLastCalledWith(new Set(['age']))
		})
	})

	describe('reorder', () => {
		// The dnd-kit drag lifecycle is a third-party async seam (testing rule
		// 10.3); these assert the rendered handle affordances, while the splice
		// that a committed drag produces is covered in use-grid-column-view.

		it('renders a reorder handle on every data column when reorder is set', () => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} columnReorder />)

			expect(screen.getByRole('button', { name: 'Reorder Name' })).toBeInTheDocument()

			expect(screen.getByRole('button', { name: 'Reorder Age' })).toBeInTheDocument()
		})

		it('renders no reorder handles when reorder is unset', () => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

			expect(screen.queryByRole('button', { name: /^Reorder / })).not.toBeInTheDocument()
		})

		it('skips the selection and actions columns', () => {
			const mixed = [
				{ id: 'select', selectable: true },
				...columns,
				{
					id: 'actions',
					actions: (row: Row) => <button type="button">Edit {row.name}</button>,
				},
			]

			renderUI(<Grid columns={mixed} rows={rows} getKey={getKey} columnReorder />)

			// Only the two data columns are draggable; select/actions get no handle.
			expect(screen.getAllByRole('button', { name: /^Reorder / })).toHaveLength(2)
		})

		it('skips pinned columns', () => {
			const pinnedColumns = [
				{ id: 'name', title: 'Name', cell: (row: Row) => row.name, pinned: true },
				{ id: 'age', title: 'Age', cell: (row: Row) => row.age },
				{ id: 'role', title: 'Role', cell: () => 'Member' },
			]

			renderUI(<Grid columns={pinnedColumns} rows={rows} getKey={getKey} columnReorder />)

			// Two non-pinned data columns remain draggable; the pinned one is held.
			expect(screen.queryByRole('button', { name: 'Reorder Name' })).not.toBeInTheDocument()

			expect(screen.getByRole('button', { name: 'Reorder Age' })).toBeInTheDocument()

			expect(screen.getByRole('button', { name: 'Reorder Role' })).toBeInTheDocument()
		})

		it('renders no handles when fewer than two columns are reorderable', () => {
			const single = [{ id: 'name', title: 'Name', cell: (row: Row) => row.name }]

			renderUI(<Grid columns={single} rows={rows} getKey={getKey} columnReorder />)

			expect(screen.queryByRole('button', { name: /^Reorder / })).not.toBeInTheDocument()

			// The header itself still renders.
			expect(screen.getByText('Name')).toBeInTheDocument()
		})

		it('still renders body cell content for reorderable columns (drag-along cells)', () => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} columnReorder />)

			// Each non-pinned data cell registers against the column sortable; its
			// content must keep rendering through that wrapper.
			expect(screen.getByText('Alice')).toBeInTheDocument()

			expect(screen.getByText('30')).toBeInTheDocument()
		})

		it('keeps the sort button alongside the reorder handle on a sortable column', () => {
			const sortable = [
				{ id: 'name', title: 'Name', cell: (row: Row) => row.name, sortable: true },
				{ id: 'age', title: 'Age', cell: (row: Row) => row.age },
			]

			renderUI(<Grid columns={sortable} rows={rows} getKey={getKey} columnReorder />)

			expect(screen.getByRole('button', { name: 'Reorder Name' })).toBeInTheDocument()

			expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument()
		})

		it('drives the grip grabbing cursor off the drag state, not :active', () => {
			// A right-click presses the grip into `:active` like any button; with the
			// context menu eating the pointerup, an `active:cursor-grabbing` cue would
			// stay stuck as if the column were held. The cue tracks `data-[dragging]`,
			// which dnd-kit never sets for a right-click, so it cannot stick.
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} columnReorder />)

			const handle = screen.getByRole('button', { name: 'Reorder Name' })

			expect(handle.className).toContain('data-dragging:cursor-grabbing')

			expect(handle.className).not.toContain('active:cursor-grabbing')
		})
	})

	describe('window', () => {
		const manyRows = Array.from({ length: 500 }, (_, i) => ({
			name: `Person ${i}`,
			age: i,
		}))

		/** A windowed grid renders no data row in jsdom (see the skeleton case below). */
		const dataRows = (container: HTMLElement) =>
			container.querySelectorAll('tbody tr[data-grid-row]').length

		it('windows a long grid in a scroll region, and caps the grid at the screen', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} maxHeight="300px" />,
			)

			expect(bySlot(container, 'grid-scroll')).toHaveStyle({ maxHeight: '300px' })

			expect(bySlot(container, 'grid')).toHaveClass('max-h-dvh')

			expect(dataRows(container)).toBe(0)

			// A print renders each row, so the grid and its region drop each cap and
			// the scroll.
			expect(bySlot(container, 'grid')).toHaveClass('print:max-h-none')

			expect(bySlot(container, 'grid-scroll')).toHaveClass(
				'print:overflow-visible',
				'print:max-h-none!',
			)
		})

		it('renders a grid of WINDOW_ABOVE rows whole in its scroll region', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows.slice(0, WINDOW_ABOVE)}
					getKey={getKey}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-scroll')).toHaveStyle({ maxHeight: '300px' })

			expect(bySlot(container, 'grid')).not.toHaveClass('max-h-dvh')

			expect(dataRows(container)).toBe(WINDOW_ABOVE)
		})

		it('renders a long grid whole without maxHeight', () => {
			const { container } = renderUI(<Grid columns={columns} rows={manyRows} getKey={getKey} />)

			expect(dataRows(container)).toBe(manyRows.length)
		})

		it('renders a long grid whole under a sticky header without maxHeight', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} header={{ position: 'sticky' }} />,
			)

			expect(bySlot(container, 'grid-scroll')).toBeInTheDocument()

			expect(dataRows(container)).toBe(manyRows.length)
		})

		it('renders a long grid whole while it prints', () => {
			stubMatchMedia((query) => query === 'print')

			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} maxHeight="300px" />,
			)

			expect(dataRows(container)).toBe(manyRows.length)
		})

		it('renders a long grid whole under row reorder, which drags past each row', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					maxHeight="300px"
					rowReorder={{ onReorder: vi.fn() }}
				/>,
			)

			expect(dataRows(container)).toBe(manyRows.length)
		})

		it('windows a long client-grouped grid under maxHeight="fill", which drops the pages', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					groupBy={{ value: 'age' }}
					maxHeight="fill"
				/>,
			)

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()

			expect(dataRows(container)).toBe(0)
		})

		it('windows a grid with infinite scroll under row reorder', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows.slice(0, 20)}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn() }}
					rowReorder={{ onReorder: vi.fn() }}
				/>,
			)

			expect(dataRows(container)).toBe(0)
		})

		it('fills the box of its parent under infinite scroll with no maxHeight', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows.slice(0, 20)}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn() }}
				/>,
			)

			expect(bySlot(container, 'grid-scroll')).toHaveClass('flex-1')

			expect(bySlot(container, 'grid')).toHaveClass('h-full', 'max-h-dvh', 'print:h-auto')
		})

		it('renders a page whole', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					maxHeight="300px"
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 25 } }}
				/>,
			)

			expect(dataRows(container)).toBe(25)
		})

		/** jsdom lays out nothing, so no row measures, and the window never mounts. */
		it('holds the skeleton until a row measures', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} maxHeight="300px" />,
			)

			expect(container.querySelector('tbody tr[data-grid-placeholder]')).toBeInTheDocument()

			expect(container.querySelector('tbody tr[data-grid-row]')).toBeNull()
		})

		it('reports the full row count and indexes rows despite windowing', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} maxHeight="300px" />,
			)

			const table = container.querySelector('table')

			// Header (row 1) + 500 data rows.
			expect(table).toHaveAttribute('aria-rowcount', '501')

			const headerRow = container.querySelector('thead tr')

			// jsdom reports a zero-size viewport; the window renders no data rows.
			// Asserts the table-level row count and the header's 1-based aria-rowindex.
			expect(headerRow).toHaveAttribute('aria-rowindex', '1')
		})

		it('keeps the native table role and no row or column count when not virtualized', () => {
			// A grid without a scroll region renders each row, so a slice keeps the
			// many-rows contrast without rendering all 500 rows.
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows.slice(0, 40)} getKey={getKey} />,
			)

			const table = container.querySelector('table')

			expect(table).not.toHaveAttribute('role', 'grid')

			expect(table).not.toHaveAttribute('aria-rowcount')

			expect(table).not.toHaveAttribute('aria-colcount')
		})

		it('emits aria-rowcount=-1 for a server feed paginating by pageCount alone', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					pagination={{ value: { pageIndex: 0, pageSize: 5 }, pageCount: 5 }}
				/>,
			)

			// Only a page count, no known total: advertise ARIA's indeterminate
			// sentinel rather than misreporting the current page as the whole set.
			expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '-1')
		})

		it('withholds the row/column counts over an empty placeholder', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={[]}
					getKey={getKey}
					pagination={{ value: { pageIndex: 0, pageSize: 5 }, rowCount: 0 }}
				/>,
			)

			// No data rows render (a single spanning cell stands in), so the counts
			// that would advertise a full structure are withheld.
			const table = container.querySelector('table')

			expect(table).not.toHaveAttribute('aria-rowcount')

			expect(table).not.toHaveAttribute('aria-colcount')
		})

		it('withholds the counts while loading but keeps aria-busy', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} loading maxHeight="300px" />,
			)

			const table = container.querySelector('table')

			expect(table).toHaveAttribute('aria-busy', 'true')

			expect(table).not.toHaveAttribute('aria-rowcount')
		})

		it('exposes windowed table semantics so the row/col index scheme is honored', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={manyRows} getKey={getKey} maxHeight="300px" />,
			)

			const table = container.querySelector('table')

			// A windowed but non-navigable grid stays role="table" (no keyboard cursor
			// backs role="grid"); aria-rowcount/colcount/colindex are valid on table
			// and convey the full extent despite the DOM holding only the window.
			expect(table).toHaveRole('table')

			expect(table).toHaveAttribute('aria-colcount', String(columns.length))

			const headers = container.querySelectorAll('thead th')

			expect(headers[0]).toHaveAttribute('aria-colindex', '1')

			expect(headers[headers.length - 1]).toHaveAttribute('aria-colindex', String(columns.length))
		})

		it('emits the row/column counts and indices on a plain navigable grid', () => {
			const { container } = renderUI(
				<Grid columns={columns} rows={rows} getKey={getKey} navigable />,
			)

			const table = container.querySelector('table')

			// A navigable grid is role="grid" even fully rendered, so it carries the
			// counts and per-cell indices the role implies (KEYB-07), not only when
			// windowed by virtualization or pagination.
			expect(table).toHaveRole('grid')

			expect(table).toHaveAttribute('aria-rowcount', String(rows.length + 1))

			expect(table).toHaveAttribute('aria-colcount', String(columns.length))

			const headers = container.querySelectorAll('thead th')

			expect(headers[0]).toHaveAttribute('aria-colindex', '1')
		})
	})

	describe('infinite scroll', () => {
		const manyRows: Row[] = Array.from({ length: 60 }, (_, i) => ({
			name: `Person ${i}`,
			age: i,
		}))

		it('throws when combined with master-detail', () => {
			expect(() =>
				renderUI(
					<Grid
						columns={columns}
						rows={manyRows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore: vi.fn() }}
						expandable={{ render: (row) => row.name }}
					/>,
				),
			).toThrow(/either `expandable` or `infiniteScroll`/)
		})

		it('throws when combined with pagination', () => {
			expect(() =>
				renderUI(
					<Grid
						columns={columns}
						rows={manyRows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore: vi.fn() }}
						maxHeight="300px"
						pagination={{ defaultValue: { pageIndex: 0, pageSize: 10 } }}
					/>,
				),
			).toThrow(/either `pagination` or `infiniteScroll`/)
		})

		it('keeps the loading indicator off by default while a batch loads', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), loadingMore: true }}
					maxHeight="300px"
				/>,
			)

			// The indicator is presence-implied (`loadingIndicator`); a batch loads silently.
			expect(bySlot(container, 'grid-loading-more')).toBeNull()
		})

		it('fills the trailing skeleton row with one placeholder cell per column', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), loadingMore: true, loadingIndicator: true }}
					maxHeight="300px"
				/>,
			)

			const row = bySlot(container, 'grid-loading-more')

			// One skeleton cell per visible column (mirroring the initial loading
			// skeleton), rather than a single cell spanning them all.
			expect(row?.querySelectorAll('td')).toHaveLength(columns.length)

			expect(row?.querySelectorAll('[data-slot="placeholder"]')).toHaveLength(columns.length)
		})

		it('spans the trailing row with a single cell for a custom `loadingIndicator`', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{
						onLoadMore: vi.fn(),
						loadingMore: true,
						loadingIndicator: <span data-slot="custom-loading">Loading…</span>,
					}}
					maxHeight="300px"
				/>,
			)

			const cells = bySlot(container, 'grid-loading-more')?.querySelectorAll('td')

			expect(cells).toHaveLength(1)

			expect(cells?.[0]).toHaveAttribute('colspan', String(columns.length))

			expect(bySlot(container, 'custom-loading')).toBeInTheDocument()
		})

		it('shows no trailing indicator when no load is in flight', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), loadingIndicator: true }}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-loading-more')).toBeNull()
		})

		it('shows a muted end message once no more rows remain', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), hasMore: false, endMessage: 'No more results' }}
					maxHeight="300px"
				/>,
			)

			const end = bySlot(container, 'grid-load-end')

			expect(end).toBeInTheDocument()

			expect(end).toHaveTextContent('No more results')

			// A muted Text, spanning every column.
			expect(end?.querySelector('[data-slot="text"]')).toBeInTheDocument()

			expect(end?.querySelector('td')).toHaveAttribute('colspan', String(columns.length))
		})

		it('counts and indexes the end message as the last row', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), hasMore: false, endMessage: 'No more results' }}
					maxHeight="300px"
				/>,
			)

			// The column header, the rows, and the end message.
			const count = manyRows.length + 2

			expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', String(count))

			expect(bySlot(container, 'grid-load-end')).toHaveAttribute('aria-rowindex', String(count))
		})

		it('leaves an error row out of the count while more rows remain', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{
						onLoadMore: vi.fn(),
						rowCount: 1000,
						error: 'Could not load more',
					}}
					maxHeight="300px"
				/>,
			)

			expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '1001')

			expect(bySlot(container, 'grid-load-error')).not.toHaveAttribute('aria-rowindex')
		})

		it('holds the end message back while rows may still load', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), hasMore: true, endMessage: 'No more results' }}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-load-end')).toBeNull()
		})

		it('shows an error message on a failed load, superseding the other trailing states', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{
						onLoadMore: vi.fn(),
						loadingMore: true,
						loadingIndicator: true,
						hasMore: false,
						endMessage: 'No more results',
						error: 'Could not load more',
					}}
					maxHeight="300px"
				/>,
			)

			const errorRow = bySlot(container, 'grid-load-error')

			expect(errorRow).toBeInTheDocument()

			expect(errorRow).toHaveTextContent('Could not load more')

			// Error pre-empts the loading indicator and the end message.
			expect(bySlot(container, 'grid-loading-more')).toBeNull()

			expect(bySlot(container, 'grid-load-end')).toBeNull()
		})

		it('shows the default error message for `error: true`', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), hasMore: true, error: true }}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-load-error')).toHaveTextContent("Couldn't load data")
		})

		it.each([true, 'Could not load more'])('loads more from the Retry button of %s', (error) => {
			const onLoadMore = vi.fn()

			const grid = (loadingMore: boolean) => (
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore, loadingMore, error }}
					maxHeight="300px"
				/>
			)

			const { rerender } = renderUI(grid(false))

			fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

			expect(onLoadMore.mock.calls).toEqual([[]])

			// A consumer can keep the error until the new load settles.
			rerender(grid(true))

			fireEvent.click(screen.getByRole('button', { name: /Retry/ }))

			expect(onLoadMore).toHaveBeenCalledTimes(1)
		})

		// A retry writes no field, so the lock of a form does not hold it.
		it('keeps the Retry button live in a locked scope', () => {
			const onLoadMore = vi.fn()

			renderUI(
				<ControlScope locked>
					<Grid
						columns={columns}
						rows={manyRows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore, error: true }}
						maxHeight="300px"
					/>
				</ControlScope>,
			)

			fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

			expect(onLoadMore).toHaveBeenCalledTimes(1)
		})

		it.each([
			['an element', { error: <strong>Offline</strong> }],
			['the last row', { error: true, hasMore: false }],
		])('shows no Retry button for %s', (_, options) => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), ...options }}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-load-error')).toBeInTheDocument()

			expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
		})

		it('shows the error of a failed first load in place of the empty slot', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={[]}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), error: true }}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-load-error')).toHaveTextContent("Couldn't load data")

			expect(screen.queryByText('No items')).toBeNull()
		})

		it('shows the error of a failed load below the empty slot of a search with no match', () => {
			const { container } = renderUI(
				<Grid
					columns={[
						{
							id: 'name',
							title: 'Name',
							cell: (row: Row) => row.name,
							value: (row: Row) => row.name,
						},
					]}
					rows={manyRows}
					getKey={getKey}
					search={{ value: 'no such row' }}
					infiniteScroll={{ onLoadMore: vi.fn(), error: true }}
					maxHeight="300px"
				/>,
			)

			expect(screen.getByText('No results')).toBeInTheDocument()

			expect(bySlot(container, 'grid-load-error')).toHaveTextContent("Couldn't load data")
		})

		it('shows a loadingIndicator of 0 in the trailing row', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), loadingMore: true, loadingIndicator: 0 }}
					maxHeight="300px"
				/>,
			)

			expect(bySlot(container, 'grid-loading-more')).toHaveTextContent('0')
		})

		it('reports an indeterminate aria-rowcount while more rows may load', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), hasMore: true }}
					maxHeight="300px"
				/>,
			)

			// The loaded window isn't the whole set, so the count is ARIA-indeterminate.
			expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '-1')
		})

		it('reports the loaded count + 1 once no more rows remain', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), hasMore: false }}
					maxHeight="300px"
				/>,
			)

			// hasMore is false: the loaded set is the whole set, 60 rows + the header.
			expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '61')
		})

		it('reports a determinate aria-rowcount from rowCount while more rows load', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), rowCount: 500 }}
					maxHeight="300px"
				/>,
			)

			// The server total is stated, so the count is the real set + the header
			// rather than the indeterminate -1 (60 of 500 loaded).
			expect(container.querySelector('table')).toHaveAttribute('aria-rowcount', '501')
		})

		it('reports rowCount through the footer rowTotal instead of the loaded extent', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={manyRows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore: vi.fn(), rowCount: 500 }}
					maxHeight="300px"
					footer={{ rowTotal: true }}
				/>,
			)

			expect(bySlot(container, 'grid-footer')).toHaveTextContent('500')
		})

		it('sizes the scroll region by flexing under maxHeight="fill"', () => {
			const { container } = renderUI(
				<div style={{ height: '400px' }}>
					<Grid
						columns={columns}
						rows={manyRows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore: vi.fn() }}
						maxHeight="fill"
					/>
				</div>,
			)

			const scroll = bySlot(container, 'grid-scroll')

			// Fill mode carries no inline max-height cap: the scroll region flexes
			// into the parent's box instead (jsdom does no layout; the class-level
			// behavior is exercised in the browser project).
			expect(scroll?.style.maxHeight).toBe('')

			expect(scroll?.className).toContain('flex-1')

			expect(bySlot(container, 'grid')?.className).toContain('h-full')
		})
	})

	describe('density', () => {
		it('writes no scope and takes md outside each scope', () => {
			const { container } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

			const table = getSlot(container, 'table')

			expect(table).not.toHaveAttribute('data-density')

			expect(readDensityStep(table)).toBe('md')
		})

		it('follows an enclosing DensityProvider when no density prop is given', () => {
			const { container } = renderUI(
				<DensityProvider density="compact">
					<Grid columns={columns} rows={rows} getKey={getKey} />
				</DensityProvider>,
			)

			const table = getSlot(container, 'table')

			expect(table).not.toHaveAttribute('data-density')

			expect(readDensityStep(table)).toBe('sm')
		})

		it('an explicit density prop overrides the ambient DensityProvider', () => {
			const { container } = renderUI(
				<DensityProvider density="compact">
					<Grid columns={columns} rows={rows} getKey={getKey} size="lg" />
				</DensityProvider>,
			)

			expect(container.querySelector('table')?.closest('[data-slot="table"]')).toHaveAttribute(
				'data-density',
				'lg',
			)
		})
	})

	it('labels selection checkboxes with rowLabel instead of the raw key', () => {
		const selectColumns = [{ id: 'select', selectable: true }, ...columns]

		renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				rowLabel={(row) => `${row.name}, age ${row.age}`}
			/>,
		)

		expect(screen.getByRole('checkbox', { name: 'Select Alice, age 30' })).toBeInTheDocument()
	})
})
