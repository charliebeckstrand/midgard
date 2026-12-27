import '../setup/grid-modules'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridColumnFilterState } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import type { QueryField, QueryGroup, QueryRule } from '../../modules/query'
import { createGroup, createRule, parseQuery, serializeQuery } from '../../modules/query'
import { PortalContext } from '../../primitives/portal/context'
import { DensityProvider } from '../../providers/density'
import { Box } from '../../structure/box'
import { createFixedStore } from '../../utilities/emitter'
import {
	act,
	ariaTarget,
	fireEvent,
	getAllSlots,
	readDensityStep,
	renderUI,
	screen,
	waitFor,
	within,
} from '../helpers'

// The filter sheet loads its code on the first open, so that open waits for the
// code. One open before the tests loads the code. Each test then opens the sheet
// synchronously. The browser suite covers the first open.
//
// The hook waits for the code in `act`. In an `act` scope, React shows the sheet
// when its code arrives. Outside one, React holds the reveal of a suspended
// boundary until 300 ms after its fallback showed. If the code arrives after
// the `act`, the `findByRole` waits for the sheet.
beforeAll(async () => {
	const columns: GridColumn<{ id: number; name: string }>[] = [
		{
			id: 'name',
			title: 'Name',
			cell: (row) => row.name,
			value: (row) => row.name,
			filterable: true,
		},
	]

	const { unmount } = renderUI(
		<Grid columns={columns} rows={[{ id: 1, name: 'Alice' }]} getKey={(row) => row.id} />,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Filter Name' }))

	await act(async () => {
		await import('../../modules/grid/grid-column-filter-sheet')
	})

	await screen.findByRole('button', { name: 'Add rule' })

	unmount()
})

describe('Grid per-column filters', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{
			id: 'name',
			title: 'Name',
			cell: (row) => row.name,
			value: (row) => row.name,
			filterable: true,
		},
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice', role: 'Developer' },
		{ id: 2, name: 'Bob', role: 'Designer' },
	]

	const getKey = (row: Row) => row.id

	const nameField: QueryField = { name: 'name', label: 'Name', type: 'text' }

	/** A query that keeps only rows whose name contains `text`. */
	const nameContains = (text: string) =>
		createGroup('and', [{ ...createRule(nameField), operator: 'contains', value: text }])

	/** A query holding one rule with no value: what a seeded or emptied builder leaves. */
	const blankRule = () =>
		createGroup('and', [{ ...createRule(nameField), operator: 'contains', value: '' }])

	/** A value-less "is Empty" rule: a real constraint that carries no value. */
	const nameIsEmpty = () =>
		createGroup('and', [{ ...createRule(nameField), operator: 'isEmpty', value: '' }])

	// The builder of the sheet has no groups, so it shows an "Add rule" button and no Add menu.
	const addRuleButton = () => screen.getByRole('button', { name: 'Add rule' })

	/** Opens the Name filter, sets `text` as the rule value, and applies the rule. */
	const applyNameFilter = (text: string) => {
		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
			target: { value: text },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
	}

	it('keeps the page when Apply does not change the filter, and resets it for a new filter', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={Array.from({ length: 25 }, (_, i) => ({ id: i, name: `Row ${i}`, role: '' }))}
				getKey={getKey}
				columnFilters={{ defaultValue: [{ id: 'name', value: nameContains('Row') }] }}
				pagination={{ defaultValue: { pageIndex: 2, pageSize: 5 } }}
			/>,
		)

		const page = () => screen.getByRole('button', { current: 'page' })

		const editFilter = () => {
			fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

			fireEvent.click(screen.getByRole('menuitem', { name: 'Edit filters' }))
		}

		editFilter()

		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

		expect(page()).toHaveTextContent('3')

		editFilter()

		fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
			target: { value: 'Row 1' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

		expect(page()).toHaveTextContent('1')
	})

	it('warns when the search and column filters request different filtering modes', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// Client-side search alongside server-side column filters can't coexist
		// (the engine filters both through one model) so the grid warns.
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{}}
				columnFilters={{ manual: true }}
			/>,
		)

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('table-wide filtering mode'))
	})

	it('does not warn when the two filter surfaces share a mode', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{ manual: true }}
				columnFilters={{ manual: true }}
			/>,
		)

		expect(warn).not.toHaveBeenCalled()
	})

	it('keeps a client search when columnFilters is manual but no column filters', () => {
		const plain = columns.map((col) => ({ ...col, filterable: false }))

		renderUI(
			<Grid
				columns={plain}
				rows={rows}
				getKey={getKey}
				search={{ defaultValue: 'Bob' }}
				columnFilters={{ manual: true }}
			/>,
		)

		// No column filters, so the manual flag of the column filters has nothing to
		// govern. The client search filters the rows.
		expect(screen.queryByText('Alice')).toBeNull()

		expect(screen.getByText('Bob')).toBeInTheDocument()
	})

	it('says No results when a search hides each row, and No items when there are no rows', () => {
		const { rerender } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} search={{ defaultValue: 'zzz' }} />,
		)

		const table = screen.getByRole('table')

		expect(table).toHaveTextContent('No results')

		expect(table).not.toHaveTextContent('No items')

		rerender(<Grid columns={columns} rows={[]} getKey={getKey} search={{ defaultValue: 'zzz' }} />)

		expect(screen.getByRole('table')).toHaveTextContent('No items')
	})

	it('says No results when a manual search matches no row', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={[]}
				getKey={getKey}
				search={{ manual: true, defaultValue: 'zzz' }}
				columnFilters={{ manual: true }}
			/>,
		)

		expect(screen.getByRole('table')).toHaveTextContent('No results')
	})

	it('keeps the empty content of the caller when a search hides each row', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{ defaultValue: 'zzz' }}
				empty="No people match"
			/>,
		)

		expect(screen.getByRole('table')).toHaveTextContent('No people match')
	})

	it('renders a filter button only for filterable columns', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(screen.getByRole('button', { name: /^Filter Name/ })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Filter Role' })).not.toBeInTheDocument()
	})

	it('renders no filter button when no column is filterable', () => {
		const plain = columns.map((col) => ({ ...col, filterable: false }))

		renderUI(<Grid columns={plain} rows={rows} getKey={getKey} />)

		expect(screen.queryByRole('button', { name: /^Filter / })).not.toBeInTheDocument()
	})

	it('opens a single-column query builder: rules only, no field selector or groups', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(addRuleButton()).toBeInTheDocument()

		// Scoped to the column: no field picker, no nested groups.
		expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()

		const labels = getAllSlots(document.body, 'listbox-button').map((el) =>
			el.getAttribute('aria-label'),
		)

		expect(labels).not.toContain('Field')
	})

	// The filter surface is the one grid-spawned overlay whose trigger lives inside
	// the table region, so it is the only one that can inherit the density scope
	// of the table. It must not: a sheet is a dialog-sized surface, not a cell.
	it("renders the filter sheet at the ambient density, not the grid's condensed step", () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} condensed />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(readDensityStep(screen.getByRole('button', { name: 'Apply' }))).toBe('md')

		expect(readDensityStep(screen.getByRole('button', { name: 'Cancel' }))).toBe('md')
	})

	it('follows a surrounding DensityProvider into the filter sheet', () => {
		renderUI(
			<DensityProvider density="loose">
				<Grid columns={columns} rows={rows} getKey={getKey} condensed />
			</DensityProvider>,
		)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(readDensityStep(screen.getByRole('button', { name: 'Apply' }))).toBe('lg')
	})

	// The applied-state menu is the other half of the filter surface, and it takes the
	// same step as the sheet: the step around the grid, not the condensed step of the
	// cells. An `xl` scope reaches the panel as `xl`, with no clamp.
	it('renders the filter menu at the step around the grid, not the condensed step', () => {
		renderUI(
			<Box density="xl">
				<Grid columns={columns} rows={rows} getKey={getKey} condensed />
			</Box>,
		)

		// A filter must be applied before the trigger becomes a menu.
		applyNameFilter('Bob')

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(readDensityStep(screen.getByRole('menuitem', { name: 'Edit filters' }))).toBe('xl')
	})

	it('keeps the focus where it is on a press of Cancel in the filter sheet', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		const cancel = screen.getByRole('button', { name: 'Cancel' })

		// A press starts with a pointer down, which ends the hold of the mouse events
		// of the press that opened the overlay (`useOverlayAbsorb`).
		fireEvent.pointerDown(cancel)

		// `fireEvent` returns `false` when a handler cancels the default action.
		expect(fireEvent.mouseDown(cancel)).toBe(false)
	})

	it('hides the remove control while a single rule remains, restoring it past one', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		// The lone seeded rule can't be removed (the filter keeps one), so no control.
		expect(screen.queryByRole('button', { name: 'Remove rule' })).not.toBeInTheDocument()

		fireEvent.click(addRuleButton())

		// Two rules now: each can be removed.
		expect(screen.getAllByRole('button', { name: 'Remove rule' })).toHaveLength(2)

		// Removing one returns to a single, again-unremovable rule.
		fireEvent.click(screen.getAllByRole('button', { name: 'Remove rule' })[0] as HTMLElement)

		expect(screen.queryByRole('button', { name: 'Remove rule' })).not.toBeInTheDocument()
	})

	it('accents the filter button via the color prop while a filter is active', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: nameContains('Bob') }] }}
			/>,
		)

		const button = screen.getByRole('button', { name: /^Filter Name/ })

		expect(button).toHaveAttribute('data-active')

		// The Button's `color="blue"` tints the text (not just the always-blue
		// focus ring); the resting muted tint drops.
		expect(button.className).toMatch(/text-blue/)

		expect(button.className).not.toMatch(/text-zinc-500/)

		// The icon also swaps to the "+" variant, so the applied state reads by shape,
		// not the accent color alone (WCAG 1.4.1).
		expect(button.querySelector('.lucide-list-filter-plus')).toBeInTheDocument()
	})

	it('leaves the filter button unaccented when no filter is active', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		const button = screen.getByRole('button', { name: /^Filter Name/ })

		expect(button).not.toHaveAttribute('data-active')

		expect(button.className).not.toMatch(/text-blue/)

		// Idle keeps the plain filter icon, not the active "+" variant.
		expect(button.querySelector('.lucide-list-filter')).toBeInTheDocument()

		expect(button.querySelector('.lucide-list-filter-plus')).not.toBeInTheDocument()
	})

	it('counts no filter on a column that cannot filter', () => {
		const roleField: QueryField = { name: 'role', label: 'Role', type: 'text' }

		const roleIs = createGroup('and', [
			{ ...createRule(roleField), operator: 'contains', value: 'Designer' },
		])

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{}}
				columnFilters={{ value: [{ id: 'role', value: roleIs }] }}
			/>,
		)

		// The rule filters no row, so the toolbar offers nothing to clear.
		expect(screen.getByText('Alice')).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
	})

	it('submits no form around the grid on Apply in the filter sheet', () => {
		const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

		// The sheet portals to the body, as it does in a browser, so its form is
		// not in the form around the grid. React still bubbles the submit through
		// the portal.
		renderUI(
			<PortalContext value={createFixedStore(document.body)}>
				<form onSubmit={onSubmit}>
					<Grid columns={columns} rows={rows} getKey={getKey} />
				</form>
			</PortalContext>,
		)

		applyNameFilter('Bob')

		expect(onSubmit).not.toHaveBeenCalled()

		expect(screen.queryByText('Alice')).not.toBeInTheDocument()
	})

	it('leaves the button unaccented when a rule carries no value', () => {
		// A rule with no value (added then emptied, or the freshly seeded rule)
		// constrains nothing, so the button must read as inactive.
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: blankRule() }] }}
			/>,
		)

		const button = screen.getByRole('button', { name: /^Filter Name/ })

		expect(button).not.toHaveAttribute('data-active')

		expect(button.className).not.toMatch(/text-blue/)
	})

	it('activates only after Apply settles a valued rule, and clears on Apply', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		// The sheet opens on a seeded, value-less rule: still inactive.
		expect(screen.getByRole('button', { name: /^Filter Name/ })).not.toHaveAttribute('data-active')

		fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
			target: { value: 'Bob' },
		})

		// The edit is a draft: nothing reaches the engine, so the button stays inactive.
		expect(screen.getByRole('button', { name: /^Filter Name/ })).not.toHaveAttribute('data-active')

		// Apply settles it: now the button accents.
		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

		expect(screen.getByRole('button', { name: /^Filter Name/ })).toHaveAttribute('data-active')

		// The active button is now a menu; "Edit filters" reopens the sheet on the
		// applied query. Empty the value and apply: the cleared rule deactivates it.
		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Edit filters' }))

		fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
			target: { value: '' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

		expect(screen.getByRole('button', { name: /^Filter Name/ })).not.toHaveAttribute('data-active')
	})

	it('settles the draft when the query form is submitted, as Enter does in a rule input', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		const value = screen.getByRole('textbox', { name: 'Name value' })

		fireEvent.change(value, { target: { value: 'Bob' } })

		// Submitting the form (the Apply button is `type="submit"`, so Enter in a
		// rule input reaches it) settles the draft without a mouse press on Apply.
		const form = value.closest('form')

		if (!form) throw new Error('expected the query builder to be wrapped in a form')

		fireEvent.submit(form)

		expect(screen.getByRole('button', { name: /^Filter Name/ })).toHaveAttribute('data-active')

		// The applied query constrains the rows: Alice drops, Bob stays.
		expect(screen.queryByText('Alice')).not.toBeInTheDocument()

		expect(screen.getByText('Bob')).toBeInTheDocument()
	})

	it('turns the filter button into a menu only while a filter is applied', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		// Inactive: the button opens the sheet directly, with no menu affordance.
		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(screen.queryByRole('menuitem', { name: 'Edit filters' })).not.toBeInTheDocument()

		// The sheet's builder is shown: its "Add rule" button is present.
		expect(addRuleButton()).toBeInTheDocument()

		fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
			target: { value: 'Bob' },
		})

		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

		// Applied: the same button now opens a menu of "Edit filters" / "Clear filters".
		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(screen.getByRole('menuitem', { name: 'Edit filters' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Clear filters' })).toBeInTheDocument()
	})

	it('lifts an applied filter from the header menu, restoring the hidden rows', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		applyNameFilter('Bob')

		// "name contains Bob" hides Alice.
		expect(screen.queryByText('Alice')).not.toBeInTheDocument()

		// The active button opens a menu; "Clear filters" lifts the applied filter.
		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Clear filters' }))

		// The filter lifts: the button deactivates and the hidden row returns.
		expect(screen.getByRole('button', { name: /^Filter Name/ })).not.toHaveAttribute('data-active')

		expect(screen.getByText('Alice')).toBeInTheDocument()
	})

	it('stamps data-open on the resting funnel while its sheet is open', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		const funnel = screen.getByRole('button', { name: 'Filter Name' })

		expect(funnel).not.toHaveAttribute('data-open')

		fireEvent.click(funnel)

		expect(funnel).toBeExpanded()

		expect(funnel).toHaveAttribute('data-open')
	})

	it('keeps focus on the filter trigger across Apply and Clear', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		const funnel = screen.getByRole('button', { name: 'Filter Name' })

		funnel.focus()

		// Apply swaps the funnel for the menu trigger of an applied filter.
		applyNameFilter('Bob')

		const active = screen.getByRole('button', { name: 'Filter Name, active' })

		await waitFor(() => expect(active).toHaveFocus())

		fireEvent.click(active)

		// Clear swaps it back.
		fireEvent.click(screen.getByRole('menuitem', { name: 'Clear filters' }))

		await waitFor(() => expect(screen.getByRole('button', { name: 'Filter Name' })).toHaveFocus())
	})

	it('leaves the focus alone when the owner applies a filter after it refused one', async () => {
		const grid = (value: GridColumnFilterState[]) => (
			<>
				<button type="button">Preset</button>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnFilters={{ value, onValueChange: () => {} }}
				/>
			</>
		)

		const { rerender } = renderUI(grid([]))

		applyNameFilter('Ali')

		await waitFor(() => expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull())

		const preset = screen.getByRole('button', { name: 'Preset' })

		act(() => preset.focus())

		rerender(grid([{ id: 'name', value: nameContains('Ali') }]))

		expect(screen.getByRole('button', { name: 'Filter Name, active' })).toBeInTheDocument()

		expect(preset).toHaveFocus()
	})

	// A refetch can clear the rows, and the header then shows no resting button.
	it('keeps the open sheet and its draft while the rows are gone', () => {
		const ui = (data: Row[]) => <Grid columns={columns} rows={data} getKey={getKey} />

		const { rerender } = renderUI(ui(rows))

		fireEvent.click(screen.getByRole('button', { name: 'Filter Name' }))

		const value = () => within(screen.getByRole('dialog')).getAllByRole('textbox').at(-1)

		fireEvent.change(value() as HTMLElement, { target: { value: 'Ali' } })

		rerender(ui([]))

		expect(value()).toHaveValue('Ali')

		expect(
			screen.queryByRole('button', { name: 'Filter Name', hidden: true }),
		).not.toBeInTheDocument()

		rerender(ui(rows))

		expect(value()).toHaveValue('Ali')
	})

	it('discards a draft when the filter sheet is dismissed without applying', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
			target: { value: 'Bob' },
		})

		// Cancel discards the draft: the filter never engaged.
		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		expect(screen.getByRole('button', { name: /^Filter Name/ })).not.toHaveAttribute('data-active')

		// Reopening starts from the applied (empty) state, not the discarded draft.
		fireEvent.click(screen.getByRole('button', { name: /^Filter Name/ }))

		expect(screen.getByRole('textbox', { name: 'Name value' })).toHaveValue('')
	})

	it('accents the button for a value-less operator (is Empty)', () => {
		// "is Empty" filters without a value; it is a real constraint, so the
		// button reads as active even though the rule has no value.
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: nameIsEmpty() }] }}
			/>,
		)

		const button = screen.getByRole('button', { name: /^Filter Name/ })

		expect(button).toHaveAttribute('data-active')

		expect(button.className).toMatch(/text-blue/)

		// The applied state is in the accessible name too, not conveyed by color alone.
		expect(button).toHaveAccessibleName('Filter Name, active')
	})

	it('keeps the filter and sort affordances reachable when a filter empties the grid', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: nameContains('no-such-name') }] }}
			/>,
		)

		// No row matches, so the body is empty...
		expect(screen.getByText('No results')).toBeInTheDocument()

		// ...but the source still has rows, so the header stays live: the filter
		// button is reachable to clear the filter, and the column stays sortable.
		expect(screen.getByRole('button', { name: /^Filter Name/ })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument()
	})

	it('drops the filter button of an empty grid when the column holds only a blank rule', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={[]}
				getKey={getKey}
				columnFilters={{ defaultValue: [{ id: 'name', value: blankRule() }] }}
			/>,
		)

		expect(screen.queryByRole('button', { name: /Filter/ })).not.toBeInTheDocument()
	})

	it('says No items when a client search has no rows, and only the unused columnFilters is manual', () => {
		renderUI(
			<Grid
				columns={columns.map((column) => ({ ...column, filterable: false }))}
				rows={[]}
				getKey={getKey}
				search={{ defaultValue: 'zzz' }}
				columnFilters={{ manual: true }}
			/>,
		)

		expect(screen.getByRole('table')).toHaveTextContent('No items')
	})

	it('does not warn when a highlight search, which filters no row, meets manual column filters', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{ mode: 'highlight' }}
				columnFilters={{ manual: true }}
			/>,
		)

		expect(warn).not.toHaveBeenCalled()
	})

	it('applies a controlled column query client-side', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: nameContains('Bob') }] }}
			/>,
		)

		expect(screen.getByText('Bob')).toBeInTheDocument()

		expect(screen.queryByText('Alice')).not.toBeInTheDocument()
	})

	it('applies a column query that made a round trip through the URL form', () => {
		// A saved view restores through `parseQuery`, which gives new ids. The filter
		// guard checks the full tree, so the restored tree must still pass it.
		const { value } = parseQuery(serializeQuery(nameContains('Bob')), { fields: [nameField] })

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={value ? { value: [{ id: 'name', value }] } : undefined}
			/>,
		)

		expect(screen.getByText('Bob')).toBeInTheDocument()

		expect(screen.queryByText('Alice')).not.toBeInTheDocument()
	})

	it('reads a malformed column query as no filter', () => {
		// A group whose rule has no field is not a query tree, so the grid keeps every row.
		const malformed = {
			id: 'root',
			type: 'group',
			children: [{ id: 'r', type: 'rule', operator: 'contains', value: 'Bob' }],
		} as unknown as QueryGroup

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: malformed }] }}
			/>,
		)

		expect(screen.getByText('Alice')).toBeInTheDocument()

		expect(screen.getByText('Bob')).toBeInTheDocument()
	})

	it('does not filter client-side in manual (server) mode', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: nameContains('Bob') }], manual: true }}
			/>,
		)

		// The engine leaves rows untouched; the consumer filters server-side.
		expect(screen.getByText('Bob')).toBeInTheDocument()

		expect(screen.getByText('Alice')).toBeInTheDocument()
	})

	it('shows an amber "Clear filters" toolbar button only while a filter constrains rows', () => {
		const { rerender } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		// No active filter: no toolbar clear affordance.
		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()

		// A seeded-but-blank rule constrains nothing, so the button stays hidden:
		// the same active test the header accent reads.
		rerender(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: blankRule() }] }}
			/>,
		)

		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()

		// A real constraint surfaces it, in the amber soft palette.
		rerender(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'name', value: nameContains('Bob') }] }}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Clear filters' }).className).toMatch(/amber/)
	})

	it('clears every active filter from the toolbar button, restoring hidden rows', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ defaultValue: [{ id: 'name', value: nameContains('Bob') }] }}
			/>,
		)

		// The filter hides Alice.
		expect(screen.queryByText('Alice')).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

		// Every filter lifts: the hidden row returns and the button drops.
		expect(screen.getByText('Alice')).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
	})

	it('moves focus to the search field when the toolbar button clears the filters', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{}}
				columnFilters={{ defaultValue: [{ id: 'name', value: nameContains('Bob') }] }}
			/>,
		)

		const clear = screen.getByRole('button', { name: 'Clear filters' })

		clear.focus()

		fireEvent.click(clear)

		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()

		expect(document.activeElement).toBe(screen.getByRole('searchbox'))
	})

	it('moves focus to the Tab stop of the table when the toolbar has no search field', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable
				columnFilters={{ defaultValue: [{ id: 'name', value: nameContains('Bob') }] }}
			/>,
		)

		const clear = screen.getByRole('button', { name: 'Clear filters' })

		clear.focus()

		fireEvent.click(clear)

		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()

		expect(document.activeElement).toBe(screen.getByRole('grid'))
	})
	describe("affordance: 'menu'", () => {
		/** The Name header, found by text: its accessible name carries the sort/filter chrome too. */
		const nameHeader = () => {
			const header = screen
				.getAllByRole('columnheader')
				.find((element) => element.textContent?.includes('Name'))

			if (!header) throw new Error('no Name columnheader')

			return header
		}

		it('drops the resting header funnel, so the column keeps its full width', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnFilters={{ affordance: 'menu' }}
				/>,
			)

			expect(screen.queryByRole('button', { name: 'Filter Name' })).toBeNull()
		})

		it('keeps the funnel of a column with no sort button, the one keyboard path to its filter', () => {
			renderUI(
				<Grid
					columns={[{ ...(columns[0] as GridColumn<Row>), sortable: false }, ...columns.slice(1)]}
					rows={rows}
					getKey={getKey}
					columnFilters={{ affordance: 'menu' }}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Filter Name' })).toBeInTheDocument()
		})

		it("keeps the funnel under the default 'header' affordance", () => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} columnFilters={{}} />)

			expect(screen.getByRole('button', { name: 'Filter Name' })).toBeInTheDocument()
		})

		it('returns the funnel once a filter is applied, as the edit/clear affordance', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnFilters={{
						affordance: 'menu',
						value: [{ id: 'name', value: nameContains('Ali') }],
					}}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Filter Name, active' })).toBeInTheDocument()
		})

		it("offers the filter from the column's right-click menu instead", () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					contextMenu={{ column: true }}
					columnFilters={{ affordance: 'menu' }}
				/>,
			)

			fireEvent.contextMenu(nameHeader())

			// The column name is quoted, so the row reads as the column being filtered
			// rather than as part of the item's own wording.
			expect(screen.getByRole('menuitem', { name: 'Filter “Name”' })).toBeInTheDocument()

			// Role declares no `filterable`, so its menu offers no filter row.
			expect(screen.queryByRole('menuitem', { name: 'Filter “Role”' })).toBeNull()
		})

		it('does not open a dismissed sheet again when the rows go and return', () => {
			const grid = (data: Row[]) => (
				<Grid
					columns={columns}
					rows={data}
					getKey={getKey}
					contextMenu={{ column: true }}
					columnFilters={{ affordance: 'menu' }}
				/>
			)

			const { rerender } = renderUI(grid(rows))

			fireEvent.contextMenu(nameHeader())

			fireEvent.click(screen.getByRole('menuitem', { name: 'Filter “Name”' }))

			expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument()

			rerender(grid([]))

			fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

			rerender(grid(rows))

			expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument()
		})

		it('moves focus to the sort button of the column when Clear unmounts the trigger', async () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnFilters={{
						affordance: 'menu',
						defaultValue: [{ id: 'name', value: nameContains('Ali') }],
					}}
				/>,
			)

			const active = screen.getByRole('button', { name: 'Filter Name, active' })

			active.focus()

			fireEvent.click(active)

			// Under 'menu' no resting funnel takes the place of the trigger.
			fireEvent.click(screen.getByRole('menuitem', { name: 'Clear filters' }))

			await waitFor(() =>
				expect(screen.getByRole('button', { name: 'Sort by Name' })).toHaveFocus(),
			)
		})

		it('moves focus to the sort button of the column when Apply of a blank draft unmounts the trigger', async () => {
			renderUI(
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnFilters={{
						affordance: 'menu',
						defaultValue: [{ id: 'name', value: nameContains('Ali') }],
					}}
				/>,
			)

			const active = screen.getByRole('button', { name: 'Filter Name, active' })

			active.focus()

			fireEvent.click(active)

			fireEvent.click(screen.getByRole('menuitem', { name: 'Edit filters' }))

			fireEvent.change(screen.getByRole('textbox', { name: 'Name value' }), {
				target: { value: '' },
			})

			fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

			await waitFor(() =>
				expect(screen.getByRole('button', { name: 'Sort by Name' })).toHaveFocus(),
			)
		})

		it("withholds the menu row under the 'header' affordance, where the funnel already offers it", () => {
			renderUI(
				<Grid columns={columns} rows={rows} getKey={getKey} contextMenu={{ column: true }} />,
			)

			fireEvent.contextMenu(nameHeader())

			expect(screen.queryByRole('menuitem', { name: 'Filter “Name”' })).toBeNull()
		})
	})
	describe('a server-side filter that empties the grid', () => {
		/**
		 * What a `manual` consumer hands back once its rule matches nothing: the
		 * filtered set, which is empty. The rule the user has to reach to recover the
		 * rows is in the header, so the header can't stand down here: under client
		 * filtering `rows` still held the source, so this case never arose.
		 */
		const emptied = (
			<Grid
				columns={columns}
				rows={[]}
				getKey={getKey}
				columnFilters={{ manual: true, value: [{ id: 'name', value: nameContains('zzz') }] }}
			/>
		)

		it('keeps the filtered column’s funnel, as the edit and clear affordance', () => {
			renderUI(emptied)

			expect(screen.getByRole('button', { name: /^Filter Name/ })).toBeInTheDocument()
		})

		it('keeps the header sortable, so the view is still steerable', () => {
			renderUI(emptied)

			// The title is a sort button only while the header is interactive; standing it
			// down left an empty grid the user could neither re-sort nor unfilter.
			expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument()
		})

		it('keeps the header’s right-click menu reachable', () => {
			renderUI(emptied)

			fireEvent.contextMenu(screen.getByRole('columnheader', { name: /Name/ }))

			expect(screen.getByRole('menu')).toBeInTheDocument()
		})

		it('moves focus to the column header when Clear unmounts the filter button', async () => {
			renderUI(
				<Grid
					columns={columns}
					rows={[]}
					getKey={getKey}
					columnFilters={{
						manual: true,
						defaultValue: [{ id: 'name', value: nameContains('zzz') }],
					}}
				/>,
			)

			const active = screen.getByRole('button', { name: 'Filter Name, active' })

			active.focus()

			fireEvent.click(active)

			fireEvent.click(screen.getByRole('menuitem', { name: 'Clear filters' }))

			// The cleared grid is empty, so the header stands down: no filter button and
			// no sort button stay to take focus.
			expect(screen.queryByRole('button', { name: /^Filter Name/ })).toBeNull()

			expect(screen.queryByRole('button', { name: 'Sort by Name' })).toBeNull()

			const header = screen.getByRole('columnheader', { name: /Name/ })

			await waitFor(() => expect(header).toHaveFocus())

			// The header leaves the tab order again once focus leaves it.
			act(() => header.blur())

			expect(header).not.toHaveAttribute('tabindex')
		})
	})
})

describe('Grid date and boolean filters', () => {
	type Task = { id: number; title: string; due: string; done: boolean }

	const tasks: Task[] = [
		{ id: 1, title: 'Alpha', due: '2026-01-10', done: true },
		{ id: 2, title: 'Beta', due: '2026-03-20', done: false },
	]

	const getKey = (task: Task) => task.id

	const dueField: QueryField = { name: 'due', label: 'Due', type: 'date' }

	const doneField: QueryField = { name: 'done', label: 'Done', type: 'boolean' }

	const columns: GridColumn<Task>[] = [
		{ id: 'title', title: 'Title', cell: (task) => task.title, value: (task) => task.title },
		{
			id: 'due',
			title: 'Due',
			cell: (task) => task.due,
			value: (task) => task.due,
			filterable: { type: 'date' },
		},
		{
			id: 'done',
			title: 'Done',
			cell: (task) => (task.done ? 'yes' : 'no'),
			value: (task) => task.done,
			filterable: { type: 'boolean' },
		},
	]

	it('opens a date-picker value editor for a date filter', () => {
		renderUI(<Grid columns={columns} rows={tasks} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: 'Filter Due' }))

		// The date branch threads the column title through the DatePicker's aria-label.
		expect(screen.getByRole('combobox', { name: 'Due value' })).toBeInTheDocument()
	})

	it('filters rows by a date comparison (before)', () => {
		const before = createGroup('and', [
			{ ...createRule(dueField), operator: 'before', value: '2026-02-01' },
		])

		renderUI(
			<Grid
				columns={columns}
				rows={tasks}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'due', value: before }] }}
			/>,
		)

		expect(screen.getByText('Alpha')).toBeInTheDocument()

		expect(screen.queryByText('Beta')).not.toBeInTheDocument()
	})

	it('offers a value-less is-true / is-false operator for a boolean filter', () => {
		renderUI(<Grid columns={columns} rows={tasks} getKey={getKey} />)

		fireEvent.click(screen.getByRole('button', { name: 'Filter Done' }))

		// The operator select shows, but a value-less operator suppresses the value
		// editor entirely (no input of any kind labeled for the field).
		expect(screen.getByRole('combobox', { name: 'Operator' })).toBeInTheDocument()

		expect(screen.queryByLabelText('Done value')).toBeNull()
	})

	it('filters rows by a boolean (is true)', () => {
		const isTrue = createGroup('and', [
			{ ...createRule(doneField), operator: 'isTrue', value: null },
		])

		renderUI(
			<Grid
				columns={columns}
				rows={tasks}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'done', value: isTrue }] }}
			/>,
		)

		expect(screen.getByText('Alpha')).toBeInTheDocument()

		expect(screen.queryByText('Beta')).not.toBeInTheDocument()
	})
})

describe('Grid numeric range filter', () => {
	type Item = { id: number; name: string; price: number }

	const items: Item[] = [
		{ id: 1, name: 'Cheap', price: 10 },
		{ id: 2, name: 'Mid', price: 50 },
		{ id: 3, name: 'Pricey', price: 100 },
	]

	const getKey = (item: Item) => item.id

	const priceField: QueryField = { name: 'price', label: 'Price', type: 'number' }

	const columns: GridColumn<Item>[] = [
		{ id: 'name', title: 'Name', cell: (item) => item.name, value: (item) => item.name },
		{
			id: 'price',
			title: 'Price',
			cell: (item) => item.price,
			value: (item) => item.price,
			filterable: { type: 'number' },
		},
	]

	const priceBetween = (lo: number | '', hi: number | '') =>
		createGroup('and', [{ ...createRule(priceField), operator: 'between', value: [lo, hi] }])

	it('renders two bound inputs for the between operator', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={items}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'price', value: priceBetween('', '') }] }}
			/>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Filter Price' }))

		expect(screen.getByRole('spinbutton', { name: 'Price minimum' })).toBeInTheDocument()

		expect(screen.getByRole('spinbutton', { name: 'Price maximum' })).toBeInTheDocument()
	})

	it('keeps only rows within the range, inclusive of the bounds', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={items}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'price', value: priceBetween(20, 100) }] }}
			/>,
		)

		expect(screen.queryByText('Cheap')).not.toBeInTheDocument()

		expect(screen.getByText('Mid')).toBeInTheDocument()

		expect(screen.getByText('Pricey')).toBeInTheDocument()
	})

	it('applies a one-sided range when a bound is left blank', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={items}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'price', value: priceBetween('', 50) }] }}
			/>,
		)

		expect(screen.getByText('Cheap')).toBeInTheDocument()

		expect(screen.getByText('Mid')).toBeInTheDocument()

		expect(screen.queryByText('Pricey')).not.toBeInTheDocument()
	})
})

describe('Grid select filter checklist', () => {
	type Row = { id: number; name: string; role: string; team: string }

	const getKey = (row: Row) => row.id

	const rows: Row[] = [
		{ id: 1, name: 'Alice', role: 'Developer', team: 'Web' },
		{ id: 2, name: 'Bob', role: 'Designer', team: 'Web' },
		{ id: 3, name: 'Cara', role: 'Developer', team: 'App' },
		{ id: 4, name: 'Dan', role: 'Manager', team: 'App' },
	]

	const name: GridColumn<Row> = {
		id: 'name',
		title: 'Name',
		cell: (row) => row.name,
		value: (row) => row.name,
	}

	const role: GridColumn<Row> = {
		id: 'role',
		title: 'Role',
		cell: (row) => row.role,
		value: (row) => row.role,
		filterable: { type: 'select' },
	}

	const team: GridColumn<Row> = {
		id: 'team',
		title: 'Team',
		cell: (row) => row.team,
		value: (row) => row.team,
		filterable: { type: 'select' },
	}

	const roleRule = (operator: string, value: QueryRule['value']) => ({
		...createRule({ name: 'role', label: 'Role', type: 'select' }),
		operator,
		value,
	})

	/** The name and the row count of each checkbox of the open sheet, in order. */
	const listed = () =>
		within(screen.getByRole('dialog'))
			.queryAllByRole('checkbox')
			.map((box) => [box.getAttribute('aria-label'), describedText(box)])

	/** The names of the checked boxes of the open sheet. */
	const checked = () =>
		within(screen.getByRole('dialog'))
			.queryAllByRole('checkbox', { checked: true })
			.map((box) => box.getAttribute('aria-label'))

	/** The text that a screen reader reads after the name of `el`. */
	const describedText = (el: HTMLElement) =>
		el.hasAttribute('aria-describedby')
			? ariaTarget(el, 'aria-describedby').querySelector('.sr-only')?.textContent
			: undefined

	/** The count of the checked values, above the list. */
	const summary = () => within(screen.getByRole('dialog')).getAllByRole('status')[0]?.textContent

	const names = () =>
		screen
			.getAllByRole('row', { hidden: true })
			.slice(1)
			.map((row) => within(row).getAllByRole('cell', { hidden: true })[0]?.textContent)

	const open = (column: string) =>
		fireEvent.click(screen.getByRole('button', { name: `Filter ${column}` }))

	const edit = (column: string) => {
		fireEvent.click(screen.getByRole('button', { name: `Filter ${column}, active` }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Edit filters' }))
	}

	const tick = (value: string) => fireEvent.click(screen.getByRole('checkbox', { name: value }))

	const apply = () => fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

	it('lists each value of the column with the number of its rows, and no query builder', () => {
		renderUI(<Grid columns={[name, role]} rows={rows} getKey={getKey} />)

		open('Role')

		expect(listed()).toEqual([
			['Designer', '1 row'],
			['Developer', '2 rows'],
			['Manager', '1 row'],
		])

		expect(checked()).toEqual([])

		expect(summary()).toBe('0 of 3 selected')

		expect(screen.queryByRole('button', { name: 'Add rule' })).toBeNull()
	})

	it('keeps the rows of every checked value on Apply, as one `in` rule in list order', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid columns={[name, role]} rows={rows} getKey={getKey} columnFilters={{ onValueChange }} />,
		)

		open('Role')

		tick('Manager')

		tick('Designer')

		expect(summary()).toBe('2 of 3 selected')

		// The ticks are a draft until Apply.
		expect(names()).toEqual(['Alice', 'Bob', 'Cara', 'Dan'])

		apply()

		expect(names()).toEqual(['Bob', 'Dan'])

		expect(onValueChange.mock.lastCall?.[0]).toMatchObject([
			{
				id: 'role',
				value: { children: [{ field: 'role', operator: 'in', value: ['Designer', 'Manager'] }] },
			},
		])
	})

	it('reopens on the applied values, and clears the filter with no value checked', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid columns={[name, role]} rows={rows} getKey={getKey} columnFilters={{ onValueChange }} />,
		)

		open('Role')

		tick('Developer')

		apply()

		edit('Role')

		expect(checked()).toEqual(['Developer'])

		// The column's own filter does not take values off its list.
		expect(listed()).toHaveLength(3)

		fireEvent.click(screen.getByRole('button', { name: 'Clear' }))

		expect(checked()).toEqual([])

		apply()

		expect(names()).toHaveLength(4)

		expect(onValueChange).toHaveBeenLastCalledWith([])
	})

	it('applies no filter for a sheet with no value checked', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid columns={[name, role]} rows={rows} getKey={getKey} columnFilters={{ onValueChange }} />,
		)

		open('Role')

		apply()

		expect(onValueChange.mock.calls.flat(2)).toEqual([])
	})

	it('checks the values that an applied query of another shape keeps', () => {
		renderUI(
			<Grid
				columns={[name, role]}
				rows={rows}
				getKey={getKey}
				columnFilters={{
					defaultValue: [
						{ id: 'role', value: createGroup('and', [roleRule('notEquals', 'Developer')]) },
					],
				}}
			/>,
		)

		edit('Role')

		expect(checked()).toEqual(['Designer', 'Manager'])
	})

	it('shows only the values that match the search, and keeps the hidden checks', () => {
		renderUI(<Grid columns={[name, role]} rows={rows} getKey={getKey} />)

		open('Role')

		tick('Manager')

		const search = screen.getByRole('searchbox', { name: 'Find a value' })

		fireEvent.change(search, { target: { value: ' DES ' } })

		expect(listed()).toEqual([['Designer', '1 row']])

		tick('Designer')

		expect(summary()).toBe('2 of 3 selected')

		fireEvent.change(search, { target: { value: 'zzz' } })

		expect(listed()).toEqual([])

		expect(screen.getByText('No results')).toBeInTheDocument()

		apply()

		expect(names()).toEqual(['Bob', 'Dan'])
	})

	it('does not apply the filter on Enter in the search field', () => {
		renderUI(<Grid columns={[name, role]} rows={rows} getKey={getKey} />)

		open('Role')

		const search = screen.getByRole('searchbox', { name: 'Find a value' })

		// `fireEvent` returns `false` when a handler cancels the default action.
		expect(fireEvent.keyDown(search, { key: 'Enter' })).toBe(false)

		expect(fireEvent.keyDown(search, { key: 'a' })).toBe(true)
	})

	it('counts the rows that the other filters leave, and keeps an applied value with none', () => {
		renderUI(
			<Grid
				columns={[name, role, team]}
				rows={rows}
				getKey={getKey}
				columnFilters={{
					defaultValue: [
						{ id: 'role', value: createGroup('and', [roleRule('in', ['Developer', 'Manager'])]) },
					],
				}}
			/>,
		)

		open('Team')

		tick('Web')

		apply()

		edit('Role')

		expect(listed()).toEqual([
			['Designer', '1 row'],
			['Developer', '1 row'],
			['Manager', '0 rows'],
		])

		expect(checked()).toEqual(['Developer', 'Manager'])
	})

	it('shows a value as its cell, which takes no press and does not name the checkbox', () => {
		const linked: GridColumn<Row> = {
			...role,
			cell: (row) => <a href={`#${row.id}`}>{`Open ${row.role}`}</a>,
		}

		renderUI(<Grid columns={[name, linked]} rows={rows} getKey={getKey} />)

		open('Role')

		const link = within(screen.getByRole('dialog')).getByText('Open Developer')

		expect(link).toHaveAttribute('href', '#1')

		expect(link.closest('[inert]')).not.toBeNull()

		expect(screen.getByRole('checkbox', { name: 'Developer' })).toBeInTheDocument()
	})

	it('shows the text of a value whose column has no cell', () => {
		renderUI(<Grid columns={[name, { ...role, cell: undefined }]} rows={rows} getKey={getKey} />)

		open('Role')

		expect(within(screen.getByRole('dialog')).getByText('Developer')).toBeInTheDocument()
	})

	it('shows the text of a value whose column has no cell in a grid with a cursor', async () => {
		renderUI(
			<Grid columns={[name, { ...role, cell: undefined }]} rows={rows} getKey={getKey} navigable />,
		)

		// A grid with a cursor also sets state after the event that opens the sheet.
		await act(async () => open('Role'))

		expect(within(screen.getByRole('dialog')).getByText('Developer')).toBeInTheDocument()
	})

	it('reopens the sheet on the applied spelling of a value that the facets fold', () => {
		renderUI(
			<Grid
				columns={[name, role]}
				rows={[
					{ id: 1, name: 'A', role: 'Café', team: '' },
					{ id: 2, name: 'B', role: 'cafe', team: '' },
				]}
				getKey={getKey}
				columnFilters={{
					defaultValue: [{ id: 'role', value: createGroup('and', [roleRule('equals', 'cafe')]) }],
				}}
			/>,
		)

		edit('Role')

		expect(listed()).toEqual([['cafe', '2 rows']])

		expect(checked()).toEqual(['cafe'])
	})

	it('lists declared options by their labels, in their order, over the values of the rows', () => {
		const declared: GridColumn<Row> = {
			...role,
			filterable: {
				type: 'select',
				options: [
					{ label: 'Runs a team', value: 'Manager' },
					{ label: 'Tests', value: 'Tester' },
					{ label: 'Draws', value: 'Designer' },
				],
			},
		}

		renderUI(<Grid columns={[name, declared]} rows={rows} getKey={getKey} />)

		open('Role')

		expect(listed()).toEqual([
			['Runs a team', '1 row'],
			['Tests', '0 rows'],
			['Draws', '1 row'],
		])

		tick('Runs a team')

		apply()

		expect(names()).toEqual(['Dan'])
	})

	it('shows no counts when the consumer filters', () => {
		const declared: GridColumn<Row> = {
			...role,
			filterable: { type: 'select', options: [{ label: 'Manager', value: 'Manager' }] },
		}

		renderUI(
			<Grid
				columns={[name, declared]}
				rows={rows}
				getKey={getKey}
				columnFilters={{ manual: true }}
			/>,
		)

		open('Role')

		expect(listed()).toEqual([['Manager', undefined]])
	})

	it('shows declared options that arrive while the sheet is open, and names an applied value', () => {
		const grid = (options: { label: string; value: string }[]) => (
			<Grid
				columns={[name, { ...role, filterable: { type: 'select', options } }]}
				rows={rows}
				getKey={getKey}
				columnFilters={{
					manual: true,
					defaultValue: [{ id: 'role', value: createGroup('and', [roleRule('in', ['Manager'])]) }],
				}}
			/>
		)

		const { rerender } = renderUI(grid([]))

		edit('Role')

		expect(listed()).toEqual([['Manager', undefined]])

		rerender(
			grid([
				{ label: 'Draws', value: 'Designer' },
				{ label: 'Runs a team', value: 'Manager' },
			]),
		)

		expect(listed()).toEqual([
			['Draws', undefined],
			['Runs a team', undefined],
		])

		expect(checked()).toEqual(['Runs a team'])
	})

	it('keeps a checked value in the list when new options do not hold it', () => {
		const onValueChange = vi.fn()

		const grid = (options?: { label: string; value: string }[]) => (
			<Grid
				columns={[name, { ...role, filterable: { type: 'select', ...(options && { options }) } }]}
				rows={rows}
				getKey={getKey}
				columnFilters={{ onValueChange }}
			/>
		)

		const { rerender } = renderUI(grid())

		open('Role')

		tick('Developer')

		rerender(grid([{ label: 'Runs a team', value: 'Manager' }]))

		expect(listed()).toEqual([
			['Runs a team', '1 row'],
			['Developer', '2 rows'],
		])

		expect(checked()).toEqual(['Developer'])

		tick('Runs a team')

		apply()

		expect(onValueChange.mock.lastCall?.[0]).toMatchObject([
			{ id: 'role', value: { children: [{ operator: 'in', value: ['Manager', 'Developer'] }] } },
		])
	})

	it('drops a value that new options do not hold when the reader clears it, and keeps the focus in the list', async () => {
		const grid = (value: string) => (
			<Grid
				columns={[
					name,
					{ ...role, filterable: { type: 'select', options: [{ label: value, value }] } },
				]}
				rows={rows}
				getKey={getKey}
			/>
		)

		const { rerender } = renderUI(grid('Developer'))

		open('Role')

		tick('Developer')

		rerender(grid('Manager'))

		expect(checked()).toEqual(['Developer'])

		act(() => screen.getByRole('checkbox', { name: 'Developer' }).focus())

		tick('Developer')

		expect(listed()).toEqual([['Manager', '1 row']])

		await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Manager' })).toHaveFocus())
	})

	it('keeps the value that a sheet opened on in the list, checked or not, when the owner lifts the filter', () => {
		const grid = (value: GridColumnFilterState[]) => (
			<Grid
				columns={[name, { ...role, filterable: { type: 'select', options: [] } }]}
				rows={rows}
				getKey={getKey}
				columnFilters={{ manual: true, value }}
			/>
		)

		const { rerender } = renderUI(
			grid([{ id: 'role', value: createGroup('and', [roleRule('in', ['Manager'])]) }]),
		)

		edit('Role')

		rerender(grid([]))

		expect(checked()).toEqual(['Manager'])

		tick('Manager')

		expect(checked()).toEqual([])

		expect(listed()).toEqual([['Manager', undefined]])
	})

	it('shows no counts in a grouped grid while infinite scroll has more rows', () => {
		renderUI(
			<Grid
				columns={[name, role, team]}
				rows={rows}
				getKey={getKey}
				groupBy={{ value: 'team' }}
				infiniteScroll={{ hasMore: true, onLoadMore: () => {} }}
			/>,
		)

		open('Role')

		expect(listed()).toEqual([
			['Designer', undefined],
			['Developer', undefined],
			['Manager', undefined],
		])
	})

	it('shows no counts while infinite scroll has more rows, and shows them at the end', () => {
		const grid = (hasMore: boolean) => (
			<Grid
				columns={[name, role]}
				rows={rows}
				getKey={getKey}
				infiniteScroll={{ hasMore, onLoadMore: () => {} }}
			/>
		)

		const { rerender } = renderUI(grid(true))

		open('Role')

		expect(listed()).toEqual([
			['Designer', undefined],
			['Developer', undefined],
			['Manager', undefined],
		])

		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		rerender(grid(false))

		open('Role')

		expect(listed()).toEqual([
			['Designer', '1 row'],
			['Developer', '2 rows'],
			['Manager', '1 row'],
		])
	})
})

describe('Grid faceted number span', () => {
	type Row = { id: number; age: number | null }

	const ageField: QueryField = { name: 'age', label: 'Age', type: 'number' }

	const getKey = (row: Row) => row.id

	const rows: Row[] = [
		{ id: 1, age: 34 },
		{ id: 2, age: 19 },
		{ id: 3, age: null },
		{ id: 4, age: 52 },
	]

	const columns: GridColumn<Row>[] = [
		{
			id: 'age',
			title: 'Age',
			cell: (row) => String(row.age ?? ''),
			value: (row) => row.age,
			filterable: { type: 'number' },
		},
	]

	const between = (): QueryGroup =>
		createGroup('and', [{ ...createRule(ageField), operator: 'between', value: [20, ''] }])

	it('clamps a between rule to the column span, and a blank cell does not pull it to 0', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'age', value: between() }] }}
			/>,
		)

		// The applied filter makes the button a menu; "Edit filters" opens the sheet.
		fireEvent.click(screen.getByRole('button', { name: /^Filter Age/ }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Edit filters' }))

		const min = screen.getByRole('spinbutton', { name: 'Age minimum' })

		const max = screen.getByRole('spinbutton', { name: 'Age maximum' })

		expect(min).toHaveAttribute('placeholder', '19')

		expect(max).toHaveAttribute('placeholder', '52')

		// The span covers every row: a column's facets leave out its own filter.
		expect(min).toHaveAttribute('min', '19')

		expect(max).toHaveAttribute('max', '52')
	})

	it('does not clamp to the loaded rows while infinite scroll has more', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnFilters={{ value: [{ id: 'age', value: between() }] }}
				infiniteScroll={{ hasMore: true, onLoadMore: () => {} }}
			/>,
		)

		fireEvent.click(screen.getByRole('button', { name: /^Filter Age/ }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Edit filters' }))

		expect(screen.getByRole('spinbutton', { name: 'Age minimum' })).not.toHaveAttribute('min')

		expect(screen.getByRole('spinbutton', { name: 'Age maximum' })).not.toHaveAttribute('max')
	})
})
