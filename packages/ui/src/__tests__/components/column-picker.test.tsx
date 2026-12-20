import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ColumnPickerCheckState, ColumnPickerProps } from '../../components/column-picker'
import { ColumnPicker, ColumnPickerLayout } from '../../components/column-picker'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import {
	act,
	allBySlot,
	bySlot,
	fireEvent,
	getSlot,
	renderUI,
	screen,
	setupUser,
	within,
} from '../helpers'

type Node = { id: string; label: string; children?: Node[] }

const TREE: Node[] = [
	{
		id: 'acme',
		label: 'Acme Foods',
		children: [
			{
				id: 'acme-east',
				label: 'East',
				children: [
					{ id: 'acme-east-1', label: 'AF-101 · Boston' },
					{ id: 'acme-east-2', label: 'AF-102 · Albany' },
				],
			},
			{ id: 'acme-west', label: 'West', children: [{ id: 'acme-west-1', label: 'AF-201 · Reno' }] },
		],
	},
	{ id: 'bluepeak', label: 'Bluepeak Packaging', children: [] },
	{ id: 'cedar', label: 'Cedar Supply', children: [] },
]

const LEVELS = [{ label: 'Companies' }, { label: 'Divisions' }, { label: 'Accounts' }]

type Overrides = Partial<ColumnPickerProps<Node>>

function renderPicker(overrides: Overrides = {}) {
	const onToggle = vi.fn()

	const onToggleMany = vi.fn()

	const onPathChange = vi.fn()

	const view = renderUI(
		<ColumnPicker<Node>
			aria-label="Account access"
			items={TREE}
			levels={LEVELS}
			getKey={(node) => node.id}
			getLabel={(node) => node.label}
			getChildren={(node) => node.children}
			getState={() => 'unchecked'}
			onToggle={onToggle}
			onToggleMany={onToggleMany}
			onPathChange={onPathChange}
			{...overrides}
		/>,
	)

	return { ...view, onToggle, onToggleMany, onPathChange }
}

const columns = (container: HTMLElement) => allBySlot(container, 'column-picker-column')

const getRows = (column: Element | undefined) =>
	column ? Array.from(column.querySelectorAll<HTMLElement>('[data-slot="column-picker-row"]')) : []

const checkbox = (name: string) => screen.getByRole('checkbox', { name })

describe('ColumnPicker', () => {
	it('heads a column with its title and no row count', async () => {
		const user = setupUser()

		const { container } = renderPicker()

		const header = () => getSlot(columns(container)[0] as HTMLElement, 'column-picker-header')

		expect(header().firstElementChild).toBe(screen.getByRole('heading', { name: 'Companies' }))

		expect(header()).not.toHaveTextContent(/\d/)

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'blue')

		expect(header()).not.toHaveTextContent(/\d/)
	})

	it('renders a named group with one column per level, prompting the columns with no parent opened', () => {
		const { container } = renderPicker()

		expect(bySlot(container, 'column-picker')).toHaveRole('group')

		expect(screen.getByRole('group', { name: 'Account access' })).toBeInTheDocument()

		const [first, second, third] = columns(container)

		expect(columns(container)).toHaveLength(3)

		expect(getRows(first).map((row) => row.textContent)).toEqual([
			'Acme Foods',
			'Bluepeak Packaging',
			'Cedar Supply',
		])

		expect(
			within(first as HTMLElement).getByRole('heading', { name: 'Companies' }),
		).toBeInTheDocument()

		expect(second).toHaveTextContent('Select a row in the previous column.')

		expect(third).toHaveTextContent('Select a row in the previous column.')
	})

	it('renders each column title at the titleLevel', () => {
		renderPicker({ titleLevel: 2 })

		expect(screen.getByRole('heading', { name: 'Companies', level: 2 })).toBeInTheDocument()
	})

	it("shows a level's own prompt while no parent is open", () => {
		const { container } = renderPicker({
			levels: [
				{ label: 'Companies' },
				{ label: 'Divisions', prompt: 'Select a company to see its divisions.' },
				{ label: 'Accounts' },
			],
		})

		expect(columns(container)[1]).toHaveTextContent('Select a company to see its divisions.')
	})

	it("opens a row's children in the next column when its label is pressed", async () => {
		const user = setupUser()

		const { container, onPathChange } = renderPicker()

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])

		const second = columns(container)[1]

		expect(
			within(second as HTMLElement).getByRole('heading', { name: 'Acme Foods' }),
		).toBeInTheDocument()

		expect(getRows(second).map((row) => row.textContent)).toEqual(['East', 'West'])

		expect(screen.getByRole('button', { name: 'Acme Foods' })).toBeExpanded()

		expect(getRows(columns(container)[0])[0]).toHaveAttribute('data-current')

		// The viewed row holds the one mark of its column.
		expect(getRows(columns(container)[0]).map((row) => bySlot(row, 'mark') !== null)).toEqual([
			true,
			false,
			false,
		])

		await user.click(screen.getByRole('button', { name: 'East' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['acme', 'acme-east'])

		expect(getRows(columns(container)[2]).map((row) => row.textContent)).toEqual([
			'AF-101 · Boston',
			'AF-102 · Albany',
		])
	})

	// The check that skips a press on a checkbox reads only the cell of the
	// checkbox, so a control slot around the picker does not stop the open.
	it('opens a row when an ancestor of the picker is a control slot', async () => {
		const user = setupUser()

		const onPathChange = vi.fn()

		renderUI(
			<div data-slot="control">
				<ColumnPicker<Node>
					aria-label="Account access"
					items={TREE}
					levels={LEVELS}
					getKey={(node) => node.id}
					getLabel={(node) => node.label}
					getChildren={(node) => node.children}
					getState={() => 'unchecked'}
					onToggle={() => {}}
					onToggleMany={() => {}}
					onPathChange={onPathChange}
				/>
			</div>,
		)

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])
	})

	it('replaces the deeper path when a different row is opened', async () => {
		const user = setupUser()

		const { onPathChange } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		await user.click(screen.getByRole('button', { name: 'Bluepeak Packaging' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['bluepeak'])
	})

	it('closes the open row and the columns after it when its label is pressed again', async () => {
		const user = setupUser()

		const { container, onPathChange } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		await user.click(screen.getByRole('button', { name: 'East' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])

		expect(screen.getByRole('button', { name: 'East' })).toBeCollapsed()

		expect(checkbox('East')).toHaveFocus()

		expect(getRows(columns(container)[2])).toHaveLength(0)

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(onPathChange).toHaveBeenLastCalledWith([])

		expect(getRows(columns(container)[1])).toHaveLength(0)
	})

	it('closes the open row of a column and the columns after it when its search hides the row, and keeps the checks', async () => {
		const user = setupUser()

		const { container, onPathChange, onToggle } = renderPicker({
			defaultPath: ['acme', 'acme-east'],
			getState: (node) => (node.id === 'acme' ? 'checked' : 'unchecked'),
		})

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'b')

		expect(onPathChange).toHaveBeenLastCalledWith([])

		expect(getRows(columns(container)[1])).toHaveLength(0)

		expect(getRows(columns(container)[2])).toHaveLength(0)

		await user.clear(screen.getByRole('searchbox', { name: 'Search Companies' }))

		expect(checkbox('Acme Foods')).toBeChecked()

		expect(onToggle).not.toHaveBeenCalled()
	})

	it('keeps the open rows of the columns before the one that is searched', async () => {
		const user = setupUser()

		const { onPathChange } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		await user.type(screen.getByRole('searchbox', { name: 'Search Divisions' }), 'w')

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])

		expect(screen.getByRole('button', { name: 'Acme Foods' })).toBeExpanded()
	})

	it('does not change the path when a search with no open row changes', async () => {
		const user = setupUser()

		const { onPathChange } = renderPicker()

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'blue')

		expect(onPathChange).not.toHaveBeenCalled()
	})

	it('keeps the open row and the columns after it while the search still finds the row', async () => {
		const user = setupUser()

		const { container, onPathChange } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'acme')

		expect(onPathChange).not.toHaveBeenCalled()

		expect(screen.getByRole('button', { name: 'Acme Foods' })).toBeExpanded()

		expect(getRows(columns(container)[2])).toHaveLength(2)
	})

	it('waits for the commit of an input method to close the open row', () => {
		const { onPathChange } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		const search = screen.getByRole('searchbox', { name: 'Search Companies' })

		// A step of the composition does not find the row, but the committed text does.
		fireEvent.compositionStart(search)

		fireEvent.change(search, { target: { value: 'あ' } })

		fireEvent.change(search, { target: { value: 'a' } })

		fireEvent.compositionEnd(search)

		expect(onPathChange).not.toHaveBeenCalled()

		fireEvent.compositionStart(search)

		fireEvent.change(search, { target: { value: 'ab' } })

		expect(onPathChange).not.toHaveBeenCalled()

		fireEvent.compositionEnd(search)

		expect(onPathChange).toHaveBeenLastCalledWith([])
	})

	it("filters a column's rows by its search", async () => {
		const user = setupUser()

		const { container } = renderPicker()

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'blue')

		const first = columns(container)[0]

		expect(getRows(first).map((row) => row.textContent)).toEqual(['Bluepeak Packaging'])
	})

	it('shows a no-match message when the search matches nothing', async () => {
		const user = setupUser()

		const { container } = renderPicker()

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'zzz')

		expect(bySlot(columns(container)[0] as HTMLElement, 'column-picker-empty')).toHaveTextContent(
			'No results',
		)
	})

	it("Select all hands onToggleMany the column's filtered, enabled rows", async () => {
		const user = setupUser()

		// A partly checked row leaves something to select and something to deselect.
		const { onToggleMany } = renderPicker({
			isDisabled: (node) => node.id === 'cedar',
			getState: (node) => (node.id === 'bluepeak' ? 'indeterminate' : 'unchecked'),
		})

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'p')

		await user.click(screen.getAllByRole('button', { name: 'Select all' })[0] as HTMLElement)

		// "p" matches Bluepeak Packaging and Cedar Supply; Cedar is disabled.
		expect(onToggleMany).toHaveBeenCalledWith(
			[expect.objectContaining({ id: 'bluepeak' })],
			true,
			0,
		)

		await user.click(screen.getAllByRole('button', { name: 'Deselect all' })[0] as HTMLElement)

		expect(onToggleMany).toHaveBeenLastCalledWith(
			[expect.objectContaining({ id: 'bluepeak' })],
			false,
			0,
		)
	})

	it('renders each row in the state getState reports, indeterminate included', () => {
		const states: Record<string, ColumnPickerCheckState> = {
			acme: 'indeterminate',
			bluepeak: 'checked',
			cedar: 'unchecked',
		}

		renderPicker({ getState: (node) => states[node.id] ?? 'unchecked' })

		const acme = checkbox('Acme Foods') as HTMLInputElement

		expect(acme.indeterminate).toBe(true)

		expect(acme.checked).toBe(false)

		expect(checkbox('Bluepeak Packaging')).toBeChecked()

		expect(checkbox('Cedar Supply')).toBeUnchecked()
	})

	it('asks for the opposite state when a checkbox is clicked, and the whole node when indeterminate', async () => {
		const user = setupUser()

		const { onToggle } = renderPicker({
			getState: (node) => (node.id === 'acme' ? 'indeterminate' : 'checked'),
		})

		await user.click(checkbox('Acme Foods'))

		expect(onToggle).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'acme' }), true, 0)

		await user.click(checkbox('Cedar Supply'))

		expect(onToggle).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'cedar' }), false, 0)
	})

	it('disables Select all and Deselect all when every listed row is disabled', () => {
		renderPicker({
			defaultPath: ['acme'],
			isDisabled: (_node, level) => level === 1,
		})

		const divisions = screen
			.getByRole('heading', { name: 'Acme Foods' })
			.closest('[data-slot="column-picker-column"]') as HTMLElement

		expect(within(divisions).getByRole('button', { name: 'Select all' })).toBeDisabled()

		expect(within(divisions).getByRole('button', { name: 'Deselect all' })).toBeDisabled()

		const companies = screen
			.getByRole('heading', { name: 'Companies' })
			.closest('[data-slot="column-picker-column"]') as HTMLElement

		expect(within(companies).getByRole('button', { name: 'Select all' })).toBeEnabled()
	})

	it('disables Select all while each enabled row is checked, and Deselect all while each one is unchecked', async () => {
		const user = setupUser()

		const states: Record<string, ColumnPickerCheckState> = { acme: 'checked', bluepeak: 'checked' }

		const { container, rerender } = renderPicker({
			isDisabled: (node) => node.id === 'cedar',
			getState: (node) => states[node.id] ?? 'unchecked',
		})

		const companies = columns(container)[0] as HTMLElement

		const selectAll = within(companies).getByRole('button', { name: 'Select all' })

		const deselectAll = within(companies).getByRole('button', { name: 'Deselect all' })

		// Cedar Supply is unchecked, but it is disabled, so Select all has nothing to check.
		expect(selectAll).toBeDisabled()

		expect(deselectAll).toBeEnabled()

		// The search narrows the rows that the buttons act on.
		await user.type(within(companies).getByRole('searchbox'), 'acme')

		expect(selectAll).toBeDisabled()

		await user.clear(within(companies).getByRole('searchbox'))

		const next = (state: (node: Node) => ColumnPickerCheckState) =>
			rerender(
				<ColumnPicker<Node>
					aria-label="Account access"
					items={TREE}
					levels={LEVELS}
					getKey={(node) => node.id}
					getLabel={(node) => node.label}
					getChildren={(node) => node.children}
					isDisabled={(node) => node.id === 'cedar'}
					getState={state}
					onToggle={vi.fn()}
					onToggleMany={vi.fn()}
				/>,
			)

		next(() => 'unchecked')

		expect(selectAll).toBeEnabled()

		expect(deselectAll).toBeDisabled()

		// A partly checked row has checks to clear and checks to add.
		next((node) => (node.id === 'acme' ? 'indeterminate' : 'checked'))

		expect(selectAll).toBeEnabled()

		expect(deselectAll).toBeEnabled()
	})

	it('hides the search of each column when search is false', () => {
		renderPicker({ search: false })

		expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()

		expect(screen.getAllByRole('button', { name: 'Select all' })).toHaveLength(3)
	})

	it('drops the query of a column when search turns off', async () => {
		const user = setupUser()

		const { container, rerender } = renderPicker()

		await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'acme')

		expect(getRows(columns(container)[0])).toHaveLength(1)

		rerender(
			<ColumnPicker<Node>
				aria-label="Account access"
				items={TREE}
				levels={LEVELS}
				getKey={(node) => node.id}
				getLabel={(node) => node.label}
				getChildren={(node) => node.children}
				getState={() => 'unchecked'}
				onToggle={vi.fn()}
				onToggleMany={vi.fn()}
				search={false}
			/>,
		)

		expect(getRows(columns(container)[0])).toHaveLength(3)

		const props = {
			'aria-label': 'Account access',
			items: TREE,
			levels: LEVELS,
			getKey: (node: Node) => node.id,
			getLabel: (node: Node) => node.label,
			getChildren: (node: Node) => node.children,
			getState: (): ColumnPickerCheckState => 'unchecked',
			onToggle: vi.fn(),
			onToggleMany: vi.fn(),
		}

		rerender(<ColumnPicker<Node> {...props} search />)

		// The query does not come back with the search box.
		expect(screen.getByRole('searchbox', { name: 'Search Companies' })).toHaveValue('')

		expect(getRows(columns(container)[0])).toHaveLength(3)
	})

	it('hides Select all and Deselect all of each column when selectAll is false', () => {
		renderPicker({ selectAll: false })

		expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Deselect all' })).not.toBeInTheDocument()

		expect(screen.getAllByRole('searchbox')).toHaveLength(3)
	})

	it('keeps a disabled row focusable and openable but never toggles it', async () => {
		const user = setupUser()

		const { container, onToggle, onPathChange } = renderPicker({
			isDisabled: (node) => node.id === 'acme',
		})

		const acme = checkbox('Acme Foods')

		expect(acme).toHaveAttribute('aria-disabled', 'true')

		expect(acme).not.toBeDisabled()

		await user.click(acme)

		expect(onToggle).not.toHaveBeenCalled()

		expect(getRows(columns(container)[0])[0]).toHaveAttribute('data-disabled')

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])
	})

	it('roves one Tab stop per column with the arrow keys and toggles with Space', async () => {
		const user = setupUser()

		const { onToggle } = renderPicker()

		expect(checkbox('Acme Foods')).toHaveAttribute('tabindex', '0')

		expect(checkbox('Bluepeak Packaging')).toHaveAttribute('tabindex', '-1')

		// The column's search and Select all come before its one row stop. Deselect
		// all is disabled, because no row is checked.
		await user.tab()
		await user.tab()
		await user.tab()
		// jsdom loads no stylesheet, so the hidden clear button of the empty search
		// takes a Tab stop too.
		await user.tab()

		expect(checkbox('Acme Foods')).toHaveFocus()

		await user.keyboard('{ArrowDown}')

		expect(checkbox('Bluepeak Packaging')).toHaveFocus()

		expect(checkbox('Bluepeak Packaging')).toHaveAttribute('tabindex', '0')

		await user.keyboard('{End}')

		expect(checkbox('Cedar Supply')).toHaveFocus()

		await user.keyboard(' ')

		expect(onToggle).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'cedar' }), true, 0)

		await user.keyboard('{Home}')

		expect(checkbox('Acme Foods')).toHaveFocus()
	})

	it('opens a row with Enter, moves focus into the next column, and returns with ArrowLeft', async () => {
		const user = setupUser()

		const { onPathChange } = renderPicker()

		// The column's search and Select all come before its one row stop. Deselect
		// all is disabled, because no row is checked.
		await user.tab()
		await user.tab()
		await user.tab()
		// jsdom loads no stylesheet, so the hidden clear button of the empty search
		// takes a Tab stop too.
		await user.tab()

		await user.keyboard('{Enter}')

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])

		expect(checkbox('East')).toHaveFocus()

		await user.keyboard('{ArrowRight}')

		expect(onPathChange).toHaveBeenLastCalledWith(['acme', 'acme-east'])

		expect(checkbox('AF-101 · Boston')).toHaveFocus()

		await user.keyboard('{ArrowLeft}')

		expect(checkbox('East')).toHaveFocus()

		await user.keyboard('{ArrowLeft}')

		expect(checkbox('Acme Foods')).toHaveFocus()
	})

	it('keeps the deeper path when the open row opens again from the keyboard', async () => {
		const user = setupUser()

		const { onPathChange } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(onPathChange).toHaveBeenLastCalledWith(['acme'])

		await user.click(screen.getByRole('button', { name: 'East' }))

		act(() => checkbox('Acme Foods').focus())

		await user.keyboard('{ArrowRight}')

		expect(onPathChange).toHaveBeenLastCalledWith(['acme', 'acme-east'])

		expect(checkbox('AF-101 · Boston')).toBeInTheDocument()
	})

	it('drops a request for focus when a pointer opens another row', async () => {
		const user = setupUser()

		renderPicker({
			getChildren: (node) => (node.id === 'acme' ? undefined : node.children),
		})

		act(() => checkbox('Acme Foods').focus())

		await user.keyboard('{Enter}')

		await user.click(screen.getByRole('button', { name: 'Bluepeak Packaging' }))

		expect(checkbox('Bluepeak Packaging')).toHaveFocus()
	})

	it('renders the level slot with the opened parent', async () => {
		const user = setupUser()

		const slot = vi.fn((parent: Node | undefined) => <span>Mode for {parent?.label}</span>)

		const { container } = renderPicker({
			levels: [{ label: 'Companies' }, { label: 'Divisions', slot }, { label: 'Accounts' }],
		})

		expect(bySlot(container, 'column-picker-slot')).not.toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(bySlot(container, 'column-picker-slot')).toHaveTextContent('Mode for Acme Foods')
	})

	it('shows skeleton rows while loading', () => {
		const { container } = renderPicker({ loading: true })

		const list = bySlot(columns(container)[0] as HTMLElement, 'column-picker-list')

		expect(list).toHaveAttribute('aria-busy', 'true')

		expect(allBySlot(list as HTMLElement, 'column-picker-skeleton').length).toBeGreaterThan(0)

		expect(screen.getByRole('searchbox', { name: 'Search Companies' })).toBeDisabled()
	})

	it('shows skeleton rows in the next column while its children load', async () => {
		const user = setupUser()

		const { container } = renderPicker({ getChildren: () => undefined })

		await user.click(screen.getByRole('button', { name: 'Acme Foods' }))

		expect(
			allBySlot(columns(container)[1] as HTMLElement, 'column-picker-skeleton').length,
		).toBeGreaterThan(0)
	})

	it('does not take the focus back when the rows load after the focus left the picker', async () => {
		const user = setupUser()

		const props = {
			'aria-label': 'Account access',
			items: TREE,
			levels: LEVELS,
			getKey: (node: Node) => node.id,
			getLabel: (node: Node) => node.label,
			getState: (): ColumnPickerCheckState => 'unchecked',
			onToggle: () => {},
			onToggleMany: () => {},
		}

		const { rerender } = renderUI(
			<>
				<ColumnPicker<Node> {...props} getChildren={() => undefined} />
				<input aria-label="Outside" />
			</>,
		)

		// Deselect all is disabled, because no row is checked.
		await user.tab()
		await user.tab()
		await user.tab()
		// jsdom loads no stylesheet, so the hidden clear button of the empty search
		// takes a Tab stop too.
		await user.tab()

		await user.keyboard('{Enter}')

		await user.click(screen.getByRole('textbox', { name: 'Outside' }))

		rerender(
			<>
				<ColumnPicker<Node> {...props} getChildren={(node) => node.children} />
				<input aria-label="Outside" />
			</>,
		)

		expect(checkbox('East')).toBeInTheDocument()

		expect(screen.getByRole('textbox', { name: 'Outside' })).toHaveFocus()
	})

	it('shows the empty state of a column with no rows', async () => {
		const user = setupUser()

		const { container } = renderPicker({
			levels: [
				{ label: 'Companies' },
				{ label: 'Divisions', empty: 'No divisions yet' },
				{ label: 'Accounts' },
			],
		})

		await user.click(screen.getByRole('button', { name: 'Cedar Supply' }))

		expect(bySlot(columns(container)[1] as HTMLElement, 'column-picker-empty')).toHaveTextContent(
			'No divisions yet',
		)

		expect(screen.getAllByRole('button', { name: 'Select all' })[1]).toBeDisabled()
	})

	it('treats last-level rows as leaves whose label toggles the checkbox', async () => {
		const user = setupUser()

		const { onToggle } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

		expect(screen.queryByRole('button', { name: 'AF-101 · Boston' })).not.toBeInTheDocument()

		await user.click(screen.getByText('AF-101 · Boston'))

		expect(onToggle).toHaveBeenLastCalledWith(
			expect.objectContaining({ id: 'acme-east-1' }),
			true,
			2,
		)
	})

	it('renders per-row meta', () => {
		renderPicker({ meta: (node) => (node.id === 'acme' ? '3 of 7' : null) })

		expect(screen.getByText('3 of 7')).toHaveAttribute('data-slot', 'column-picker-row-meta')
	})

	it('renders each row of a column of WINDOW_ABOVE rows', () => {
		const items = Array.from({ length: WINDOW_ABOVE }, (_, index) => ({
			id: `row-${index}`,
			label: `Row ${index}`,
		}))

		const { container } = renderPicker({ items, levels: [{ label: 'Rows' }] })

		expect(getRows(columns(container)[0])).toHaveLength(WINDOW_ABOVE)
	})

	describe('narrow layout', () => {
		beforeEach(() => {
			// jsdom lays nothing out; 300px is under three 176px columns.
			vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
		})

		// The query starts half a pixel early, where `clientWidth` first reads three 176px columns.
		it('shows only the first column below the client width of its levels, before the measure', () => {
			const { container } = renderPicker()

			const columns = '[data-wide-width="528"]>[data-slot=column-picker-columns]'

			expect(container.querySelector('style')?.textContent).toBe(
				`@container column-picker (width < 527.5px){${columns}{grid-template-columns:1fr;--column-picker-open-mark:none;--column-picker-open-weight:normal}${columns}>:not(:first-child){display:none}}`,
			)
		})

		it('shows one column at a time, with a crumb for each column before it', async () => {
			const user = setupUser()

			const { container } = renderPicker()

			expect(columns(container)).toHaveLength(1)

			expect(bySlot(container, 'column-picker')).toHaveAttribute('data-narrow')

			fireEvent.click(screen.getByRole('button', { name: 'Acme Foods' }))

			expect(columns(container)).toHaveLength(1)

			expect(screen.getByRole('heading', { name: 'Acme Foods' })).toBeInTheDocument()

			expect(checkbox('East')).toHaveFocus()

			await user.click(screen.getByRole('button', { name: 'Companies' }))

			expect(screen.getByRole('heading', { name: 'Companies' })).toBeInTheDocument()

			expect(checkbox('Acme Foods')).toHaveFocus()
		})

		it('shows the heading as the last crumb of a trail, and a crumb shows its column again', async () => {
			const user = setupUser()

			const { container } = renderPicker({ defaultPath: ['acme', 'acme-east'] })

			// Companies holds no trail: its heading is the first column.
			expect(screen.queryByRole('navigation')).not.toBeInTheDocument()

			fireEvent.click(screen.getByRole('button', { name: 'Acme Foods' }))

			fireEvent.click(screen.getByRole('button', { name: 'East' }))

			// A name of its own, so the landmark list tells it apart from the breadcrumb of the page.
			const trail = screen.getByRole('navigation', { name: 'Column path' })

			expect(
				within(trail)
					.getAllByRole('listitem')
					.map((item) => item.textContent),
			).toEqual(['Companies', 'Acme Foods', 'East'])

			expect(within(trail).getByRole('heading', { name: 'East' })).toHaveAttribute(
				'aria-current',
				'location',
			)

			expect(
				within(trail)
					.getAllByRole('button')
					.map((crumb) => crumb.textContent),
			).toEqual(['Companies', 'Acme Foods'])

			await user.click(within(trail).getByRole('button', { name: 'Companies' }))

			expect(columns(container)).toHaveLength(1)

			expect(screen.getByRole('heading', { name: 'Companies' })).toBeInTheDocument()

			expect(checkbox('Acme Foods')).toHaveFocus()
		})

		it('does not mark the open row of a column that shows again', async () => {
			const user = setupUser()

			const { container } = renderPicker()

			fireEvent.click(screen.getByRole('button', { name: 'Acme Foods' }))

			await user.click(screen.getByRole('button', { name: 'Companies' }))

			const [acme] = getRows(columns(container)[0])

			expect(acme).not.toHaveAttribute('data-current')

			expect(bySlot(acme as HTMLElement, 'mark')).toBeNull()

			expect(screen.getByRole('button', { name: 'Acme Foods' })).toBeCollapsed()

			// The open row keeps the Tab stop, so the keyboard returns to where it was.
			expect(checkbox('Acme Foods')).toHaveFocus()
		})

		it('moves the focus to the last crumb when a column with no rows and no search shows', () => {
			renderPicker({ search: false })

			fireEvent.click(screen.getByRole('button', { name: 'Bluepeak Packaging' }))

			expect(screen.getByRole('heading', { name: 'Bluepeak Packaging' })).toBeInTheDocument()

			expect(screen.getByRole('button', { name: 'Companies' })).toHaveFocus()
		})

		it('opens the open row again rather than closing it', () => {
			const { onPathChange } = renderPicker({ defaultPath: ['acme'] })

			fireEvent.click(screen.getByRole('button', { name: 'Acme Foods' }))

			expect(onPathChange).not.toHaveBeenCalled()

			expect(screen.getByRole('heading', { name: 'Acme Foods' })).toBeInTheDocument()
		})

		it('closes the open row when the search of its column hides it', async () => {
			const user = setupUser()

			const { onPathChange } = renderPicker({ defaultPath: ['acme'] })

			await user.type(screen.getByRole('searchbox', { name: 'Search Companies' }), 'b')

			expect(onPathChange).toHaveBeenLastCalledWith([])
		})
	})
})

describe('ColumnPickerLayout', () => {
	it('renders its children inside a layout slot', () => {
		const { container } = renderUI(
			<ColumnPickerLayout>
				<span>picker</span>
				<span>summary</span>
			</ColumnPickerLayout>,
		)

		expect(bySlot(container, 'column-picker-layout')).toHaveTextContent('pickersummary')
	})
})

describe('ColumnPicker inside a form', () => {
	it('never submits the form from its Select all or Deselect all', async () => {
		const user = setupUser()

		const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

		const onToggleMany = vi.fn()

		renderUI(
			<form onSubmit={onSubmit}>
				<ColumnPicker<Node>
					aria-label="Account access"
					items={TREE}
					levels={LEVELS}
					getKey={(node) => node.id}
					getLabel={(node) => node.label}
					getChildren={(node) => node.children}
					getState={(node) => (node.id === 'acme' ? 'checked' : 'unchecked')}
					onToggle={vi.fn()}
					onToggleMany={onToggleMany}
				/>
			</form>,
		)

		const [selectAll] = screen.getAllByRole('button', { name: 'Select all' })
		const [deselectAll] = screen.getAllByRole('button', { name: 'Deselect all' })

		await user.click(selectAll as HTMLElement)
		await user.click(deselectAll as HTMLElement)

		expect(onToggleMany).toHaveBeenCalledTimes(2)

		expect(onSubmit).not.toHaveBeenCalled()
	})
})
