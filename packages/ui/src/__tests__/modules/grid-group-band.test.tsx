import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridColumnGroup } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, present, renderUI, screen } from '../helpers'

/**
 * The column-group band row the Grid draws above its column headers: the band
 * spans its members, keeps grouped columns contiguous, and (when collapsible)
 * folds to its first member behind an expand toggle.
 */
describe('Grid column groups', () => {
	type Row = { id: number; first: string; last: string; email: string }

	const rows: Row[] = [
		{ id: 1, first: 'Ada', last: 'Byron', email: 'ada@example.com' },
		{ id: 2, first: 'Bo', last: 'Diddley', email: 'bo@example.com' },
	]

	const getKey = (row: Row) => row.id

	const columns: GridColumn<Row>[] = [
		{ id: 'first', title: 'First', cell: (row) => row.first },
		{ id: 'last', title: 'Last', cell: (row) => row.last },
		{ id: 'email', title: 'Email', cell: (row) => row.email },
	]

	const groups: GridColumnGroup[] = [{ id: 'name', title: 'Name', columns: ['first', 'last'] }]

	const colored: GridColumnGroup[] = [
		{ id: 'name', title: 'Name', color: 'blue', columns: ['first', 'last'] },
	]

	const bandCell = (root: HTMLElement) =>
		root.querySelector<HTMLTableCellElement>('thead th[data-group-band]')

	it('renders a band spanning its member columns', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={groups} />,
		)

		const band = bandCell(container)

		expect(band).not.toBeNull()

		expect(band?.textContent).toContain('Name')

		expect(band?.colSpan).toBe(2)
	})

	it('describes a band by its description, for the keyboard and a screen reader', () => {
		const described: GridColumnGroup[] = [
			{
				id: 'name',
				title: 'Name',
				description: 'Given and family name',
				columns: ['first', 'last'],
			},
		]

		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={described} />,
		)

		const band = present(bandCell(container), 'the band')

		expect(band).toHaveAccessibleDescription('Given and family name')

		// The description is not also part of the name, so it reads one time.
		expect(band).toHaveAccessibleName('Name')
	})

	it('names exactly its columns, and fills a column with no group with a data cell', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={groups} />,
		)

		// A `colgroup` scope reads a `<colgroup>`, not the span of the band.
		expect(bandCell(container)).toHaveAttribute('scope', 'col')

		const bandRow = present(bandCell(container)?.parentElement, 'the band row')

		// The Email column has no group: an empty spacer, not an empty header.
		expect([...bandRow.children].map((cell) => cell.tagName)).toEqual(['TH', 'TD'])
	})

	it('names a band by its title alone, not by its toggle, count, or description', () => {
		const folding: GridColumnGroup[] = [
			{
				id: 'name',
				title: 'Name',
				description: 'Given and family name',
				collapsible: true,
				columns: ['first', 'last'],
			},
		]

		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={folding} />,
		)

		const band = present(bandCell(container), 'the band')

		expect(band).toHaveAccessibleName('Name')

		fireEvent.click(screen.getByRole('button', { name: 'Name columns' }))

		expect(band).toHaveAccessibleName('Name')
	})

	it('renders no band row when no group is configured', () => {
		const { container } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(bandCell(container)).toBeNull()
	})

	const bandRule = (root: HTMLElement) =>
		root.querySelector<HTMLElement>('thead th[data-group-band] [data-slot="grid-group-rule"]')

	it('underlines a colored group’s band in its color', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={colored} />,
		)

		expect(bandRule(container)?.className).toContain('bg-blue-600')
	})

	it('draws a neutral band underline for a colorless group', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={groups} />,
		)

		// The rule stays (a colorless group keeps a gray underline, like a row rail),
		// just without a palette color.
		const rule = bandRule(container)

		expect(rule).not.toBeNull()

		expect(rule?.className).toContain('bg-zinc-950/10')

		expect(rule?.className).not.toContain('bg-blue-600')
	})

	it('keeps grouped columns contiguous despite declaration order', () => {
		const split: GridColumn<Row>[] = [
			{ id: 'first', title: 'First', cell: (row) => row.first },
			{ id: 'email', title: 'Email', cell: (row) => row.email },
			{ id: 'last', title: 'Last', cell: (row) => row.last },
		]

		const { container } = renderUI(
			<Grid columns={split} rows={rows} getKey={getKey} columnGroups={groups} />,
		)

		const headers = Array.from(
			container.querySelectorAll<HTMLElement>('thead th[data-grid-col]'),
		).map((th) => th.getAttribute('data-grid-col'))

		expect(headers).toEqual(['first', 'last', 'email'])
	})

	it('collapses a collapsible group to its anchor and expands again', () => {
		const collapsible: GridColumnGroup[] = [
			{ id: 'name', title: 'Name', columns: ['first', 'last'], collapsible: true },
		]

		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={collapsible} />,
		)

		const dataColHeaders = () =>
			Array.from(container.querySelectorAll<HTMLElement>('thead th[data-grid-col]')).map((th) =>
				th.getAttribute('data-grid-col'),
			)

		expect(dataColHeaders()).toEqual(['first', 'last', 'email'])

		// Scope to the header: the group-band collapse toggle lives there, apart
		// from the toolbar's (default-on) Export dropdown, which also carries
		// `aria-expanded`.
		const toggle = container.querySelector<HTMLButtonElement>('thead button[aria-expanded="true"]')

		expect(toggle).not.toBeNull()

		fireEvent.click(toggle as HTMLButtonElement)

		// Collapsed: the second member hides, the anchor stays.
		expect(dataColHeaders()).toEqual(['first', 'email'])

		const expand = container.querySelector<HTMLButtonElement>('thead button[aria-expanded="false"]')

		fireEvent.click(expand as HTMLButtonElement)

		expect(dataColHeaders()).toEqual(['first', 'last', 'email'])
	})

	const collapsedGroup: GridColumnGroup[] = [
		{
			id: 'name',
			title: 'Name',
			columns: ['first', 'last', 'email'],
			collapsible: true,
			defaultCollapsed: true,
		},
	]

	const headerIds = (root: HTMLElement) =>
		Array.from(root.querySelectorAll<HTMLElement>('thead th[data-grid-col]')).map((th) =>
			th.getAttribute('data-grid-col'),
		)

	it('promotes the next member to anchor when the reader hid the first', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnGroups={collapsedGroup}
				columnManager={{ defaultHidden: new Set(['first']) }}
			/>,
		)

		expect(headerIds(container)).toEqual(['last'])

		expect(bandCell(container)?.textContent).toContain('+1')
	})

	it('promotes the next member to anchor when the first is pinned', () => {
		const pinnedFirst: GridColumn<Row>[] = [
			{ id: 'first', title: 'First', cell: (row) => row.first, pinned: 'left' },
			...columns.slice(1),
		]

		const { container } = renderUI(
			<Grid columns={pinnedFirst} rows={rows} getKey={getKey} columnGroups={collapsedGroup} />,
		)

		expect(headerIds(container)).toEqual(['first', 'last'])

		expect(bandCell(container)?.textContent).toContain('+1')
	})

	it('counts a shared column in the band of the group that owns it only', () => {
		const shared: GridColumnGroup[] = [
			{ id: 'a', title: 'A', columns: ['first', 'last'] },
			{ id: 'b', title: 'B', columns: ['last', 'email', 'phone'] },
		].map((group) => ({ ...group, collapsible: true, defaultCollapsed: true }))

		const { container } = renderUI(
			<Grid
				columns={[...columns, { id: 'phone', title: 'Phone', cell: () => '1' }]}
				rows={rows}
				getKey={getKey}
				columnGroups={shared}
			/>,
		)

		const bands = [...container.querySelectorAll('thead th[data-group-band]')]

		expect(bands.map((band) => band.textContent)).toEqual([
			expect.stringContaining('+1'),
			expect.stringContaining('+1'),
		])
	})

	it('names a band with an empty title by the id of its group', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnGroups={[{ id: 'name', title: '', columns: ['first'], collapsible: true }]}
			/>,
		)

		expect(bandCell(container)).toHaveAccessibleName('name')

		expect(screen.getByRole('button', { name: 'name columns' })).toHaveAttribute(
			'data-slot',
			'icon-button',
		)
	})

	it('shows a caret-right toggle when expanded and caret-left when collapsed', () => {
		const collapsible: GridColumnGroup[] = [
			{ id: 'name', title: 'Name', columns: ['first', 'last'], collapsible: true },
		]

		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={collapsible} />,
		)

		const toggle = () => container.querySelector<HTMLButtonElement>('th[data-group-band] button')

		// Expanded → caret right.
		expect(toggle()?.querySelector('.lucide-chevron-right')).not.toBeNull()

		fireEvent.click(toggle() as HTMLButtonElement)

		// Collapsed → caret left.
		expect(toggle()?.querySelector('.lucide-chevron-left')).not.toBeNull()
	})

	it('keeps the name of the toggle and gives its state through aria-expanded', () => {
		const collapsible: GridColumnGroup[] = [
			{ id: 'name', title: 'Name', columns: ['first', 'last'], collapsible: true },
		]

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={collapsible} />)

		fireEvent.click(screen.getByRole('button', { name: 'Name columns', expanded: true }))

		expect(screen.getByRole('button', { name: 'Name columns', expanded: false })).toBeVisible()
	})

	it('offers Manage columns then Clear color (in that order) on a colored band', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={colored} />,
		)

		fireEvent.contextMenu(bandCell(container) as HTMLTableCellElement)

		// Manage columns leads; Clear color sits at the bottom.
		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Manage columns',
			'Clear color',
		])
	})

	it('names the band menu by its column group', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={colored} />,
		)

		fireEvent.contextMenu(bandCell(container) as HTMLTableCellElement)

		expect(screen.getByRole('menu', { name: 'Name group menu' })).toBeInTheDocument()
	})

	it('clears the band color when Clear color is chosen', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={colored} />,
		)

		expect(bandRule(container)?.className).toContain('bg-blue-600')

		fireEvent.contextMenu(bandCell(container) as HTMLTableCellElement)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Clear color' }))

		// The color is gone but the underline stays: now a neutral gray.
		const rule = bandRule(container)

		expect(rule?.className).not.toContain('bg-blue-600')

		expect(rule?.className).toContain('bg-zinc-950/10')
	})

	it('clears the color in the groups of the time that the item runs', () => {
		const onValueChange = vi.fn()

		const grid = (value: GridColumnGroup[]) => (
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={{ value, onValueChange }} />
		)

		const { container, rerender } = renderUI(grid(colored))

		fireEvent.contextMenu(bandCell(container) as HTMLTableCellElement)

		const contact: GridColumnGroup = { id: 'contact', title: 'Contact', columns: ['email'] }

		rerender(grid([...colored, contact]))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Clear color' }))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([
			{ ...colored[0], color: undefined },
			contact,
		])
	})

	it('omits Clear color for a colorless band', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnGroups={groups} />,
		)

		fireEvent.contextMenu(bandCell(container) as HTMLTableCellElement)

		expect(screen.queryByRole('menuitem', { name: 'Clear color' })).not.toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Manage columns' })).toBeInTheDocument()
	})

	// CONVENTIONS §7.3: a controlled binding that gives `undefined` later stays
	// controlled with no value. It must not fall back to its `defaultValue`.
	it('draws no band once a controlled binding clears its value', () => {
		const grid = (value: GridColumnGroup[] | undefined) => (
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnGroups={{ value, defaultValue: groups }}
			/>
		)

		const { container, rerender } = renderUI(grid(groups))

		expect(bandCell(container)).not.toBeNull()

		rerender(grid(undefined))

		expect(bandCell(container)).toBeNull()
	})
})

describe('Grid column-group onCollapsedChange', () => {
	type Row = { id: number; first: string; last: string; email: string }

	const rows: Row[] = [
		{ id: 1, first: 'Ada', last: 'Byron', email: 'ada@example.com' },
		{ id: 2, first: 'Bo', last: 'Diddley', email: 'bo@example.com' },
	]

	const getKey = (row: Row) => row.id

	const columns: GridColumn<Row>[] = [
		{ id: 'first', title: 'First', cell: (row) => row.first },
		{ id: 'last', title: 'Last', cell: (row) => row.last },
		{ id: 'email', title: 'Email', cell: (row) => row.email },
	]

	const collapsible: GridColumnGroup[] = [
		{ id: 'name', title: 'Name', columns: ['first', 'last'], collapsible: true },
	]

	const bandToggle = (container: HTMLElement, expanded: boolean) =>
		present<HTMLButtonElement>(
			container.querySelector(`thead button[aria-expanded="${String(expanded)}"]`),
			'the band toggle',
		)

	it('reports the collapsed band ids, and the set that reopening leaves', () => {
		const onCollapsedChange = vi.fn()

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnGroups={collapsible}
				onCollapsedChange={onCollapsedChange}
			/>,
		)

		// Every band starts open; that is the rest state.
		expect(onCollapsedChange).not.toHaveBeenCalled()

		fireEvent.click(bandToggle(container, true))

		expect(onCollapsedChange).toHaveBeenCalledExactlyOnceWith(new Set(['name']))

		fireEvent.click(bandToggle(container, false))

		expect(onCollapsedChange).toHaveBeenLastCalledWith(new Set())

		expect(onCollapsedChange).toHaveBeenCalledTimes(2)
	})

	// The seed is the mount's rest state however it was set, so a band that
	// mounts shut is not a transition either.
	it('says nothing for a band seeded collapsed', () => {
		const onCollapsedChange = vi.fn()

		const seeded: GridColumnGroup[] = [
			{
				id: 'name',
				title: 'Name',
				columns: ['first', 'last'],
				collapsible: true,
				defaultCollapsed: true,
			},
		]

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnGroups={seeded}
				onCollapsedChange={onCollapsedChange}
			/>,
		)

		expect(onCollapsedChange).not.toHaveBeenCalled()

		// It is genuinely collapsed, and reopening it reports.
		fireEvent.click(bandToggle(container, false))

		expect(onCollapsedChange).toHaveBeenCalledExactlyOnceWith(new Set())
	})

	it('reports only the ids of the bands that can collapse now', () => {
		const onCollapsedChange = vi.fn()

		const fixed: GridColumnGroup = {
			id: 'contact',
			title: 'Contact',
			columns: ['email'],
			defaultCollapsed: true,
		}

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnGroups={[...collapsible, fixed]}
				onCollapsedChange={onCollapsedChange}
			/>,
		)

		fireEvent.click(bandToggle(container, true))

		expect(onCollapsedChange).toHaveBeenCalledExactlyOnceWith(new Set(['name']))
	})
})
