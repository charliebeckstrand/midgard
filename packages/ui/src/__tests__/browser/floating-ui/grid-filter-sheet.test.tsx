import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { fireEvent, renderUI, screen, waitFor, within } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'

/**
 * Per-column filter Sheet against the real floating engine. A filterable
 * column's header button opens a right-side modal `Sheet` hosting a single-field
 * `QueryBuilder`, or a checklist for a `select` column. Edits stay in a draft
 * until Apply settles them onto the engine. The rule's operator `Select` (and a `date` column's calendar) portal
 * into their own floating-ui portals, outside the sheet's DOM subtree: a press
 * inside one must not register as an outside dismiss, and the surface must layer
 * above the sheet rather than behind its backdrop. The jsdom suite mocks
 * `@floating-ui/react` away (overlays render inline, no real stacking), so only
 * this suite exercises the real overlay/floating interplay.
 */
describe('grid column filter sheet (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{
			id: 'name',
			title: 'Name',
			cell: (row) => row.name,
			value: (row) => row.name,
			filterable: true,
		},
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	const getKey = (row: Row) => row.id

	/** Renders the grid and presses the filter button of the Name column. */
	async function openFilter() {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		await userEvent.click(screen.getByRole('button', { name: 'Filter Name' }))
	}

	it('keeps the sheet open when picking from the nested operator select', async () => {
		await openFilter()

		// The sheet is open: its single-column query builder shows the "Add rule" button.
		await screen.findByRole('button', { name: 'Add rule' })

		// The operator listbox teleports to its own floating portal, outside the
		// sheet. Opening it and picking an option must not dismiss the sheet.
		const operator = screen.getByRole('combobox', { name: 'Operator' })

		await userEvent.click(operator)

		// "Starts with", not the operator's raw `starts with` label: the select
		// family first-word-capitalizes option labels and the trigger's display
		// string alike, so both surfaces read capitalized here.
		await userEvent.click(await screen.findByRole('option', { name: 'Starts with' }))

		// The sheet stands, and the pick committed to the draft's operator trigger.
		await waitFor(() => expect(operator).toHaveTextContent('Starts with'))

		expect(screen.getByRole('button', { name: 'Add rule' })).toBeInTheDocument()
	})

	it('closes the operator listbox on a press elsewhere in the sheet', async () => {
		await openFilter()

		await screen.findByRole('button', { name: 'Add rule' })

		await userEvent.click(screen.getByRole('combobox', { name: 'Operator' }))

		await screen.findByRole('listbox')

		// Press "Add rule": inside the sheet, outside the listbox. The open listbox
		// overlays the row, so dispatch the pointerdown the dismiss listens for
		// directly rather than via a click Playwright would block as covered.
		// A pointerdown does not add a rule (the button acts on click).
		fireEvent.pointerDown(screen.getByRole('button', { name: 'Add rule' }))

		// The listbox dismisses; the sheet stays open.
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

		expect(screen.getByRole('button', { name: 'Add rule' })).toBeInTheDocument()
	})

	// The sheet loads its code on the first open, and mounts open when the code
	// arrives. The focus must still go into the sheet, and Tab must reach the
	// query builder, not only the footer buttons.
	it('moves focus into the sheet when it opens, and Tab reaches the query builder', async () => {
		await openFilter()

		const operator = await screen.findByRole('combobox', { name: 'Operator' })

		await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus())

		await userEvent.keyboard('{Tab}')

		await waitFor(() => expect(operator).toHaveFocus())
	})

	it('settles the filter only on Apply', async () => {
		await openFilter()

		await userEvent.type(await screen.findByRole('textbox', { name: 'Name value' }), 'Bob')

		// While the draft is open and unapplied, the rows are untouched.
		expect(screen.getByText('Alice')).toBeInTheDocument()

		await userEvent.click(screen.getByRole('button', { name: 'Apply' }))

		// Apply settles the draft: only Bob survives, and the sheet closes.
		await waitFor(() => expect(screen.queryByText('Alice')).toBeNull())

		expect(screen.getByText('Bob')).toBeInTheDocument()
	})

	it('discards a canceled draft, leaving the rows unfiltered', async () => {
		await openFilter()

		await userEvent.type(await screen.findByRole('textbox', { name: 'Name value' }), 'Bob')

		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

		// Nothing was applied: both rows remain, and the button stays unaccented.
		expect(screen.getByText('Alice')).toBeInTheDocument()

		expect(screen.getByText('Bob')).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Filter Name' })).not.toHaveAttribute('data-active')
	})
})

/**
 * A `select` column lists its values in the sheet. The browser owns the parts
 * that jsdom does not have: the submit of a form on Enter, a press on the inert
 * content of a label, and the window of a long list.
 */
describe('grid column filter checklist (real browser)', () => {
	type City = { id: number; name: string }

	const columns: GridColumn<City>[] = [
		{
			id: 'name',
			title: 'Name',
			cell: (row) => <a href="#away">{row.name}</a>,
			value: (row) => row.name,
			filterable: { type: 'select' },
		},
	]

	/** Renders a grid of `names`, and opens the filter of the column. */
	async function openChecklist(names: string[]) {
		renderUI(
			<Grid
				columns={columns}
				rows={names.map((name, id) => ({ id, name }))}
				getKey={(row) => row.id}
			/>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Filter Name' }))

		const sheet = within(await screen.findByRole('dialog'))

		await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus())

		return sheet
	}

	it('checks a value on a press on its cell, which does not follow its link', async () => {
		const sheet = await openChecklist(['Bend', 'Salem'])

		const { x, y } = getCenter(sheet.getByText('Bend'))

		const pressed = document.elementFromPoint(x, y)

		expect(pressed).toBeInstanceOf(HTMLLabelElement)

		await userEvent.click(pressed as HTMLElement)

		expect(sheet.getByRole('checkbox', { name: 'Bend' })).toBeChecked()

		expect(location.hash).toBe('')
	})

	it('stays open on Enter in the search field, and applies on Enter on a checkbox', async () => {
		const sheet = await openChecklist(['Bend', 'Salem'])

		await userEvent.type(sheet.getByRole('searchbox'), 'sal{Enter}')

		await userEvent.click(sheet.getByRole('checkbox', { name: 'Salem' }))

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.queryByText('Bend')).toBeNull())

		expect(screen.getByText('Salem')).toBeInTheDocument()
	})

	it('renders the values in view of a long list, and truncates a long value', async () => {
		const long = `A${' very long city name'.repeat(20)}`

		const sheet = await openChecklist([
			long,
			...Array.from({ length: 300 }, (_, index) => `City ${index}`),
		])

		expect(sheet.getAllByRole('checkbox').length).toBeLessThan(100)

		const list = sheet.getByRole('list', { name: 'Name' })

		expect(list.scrollWidth).toBe(list.clientWidth)

		// Each row has the height of a hit area on a coarse pointer, and no gap.
		expect(list.scrollHeight).toBe(301 * 44)

		await userEvent.fill(sheet.getByRole('searchbox'), 'city 299')

		await waitFor(() => expect(sheet.getAllByRole('checkbox')).toHaveLength(1))
	})
})

/**
 * A `date` column's filter opens a date picker inside the sheet. Its calendar
 * portals out of the sheet, and must layer *above* the sheet's backdrop: the
 * regression was a calendar painting behind the dimming scrim, unreachable.
 */
describe('grid column filter sheet: date picker layering (real browser)', () => {
	type Task = { id: number; due: string }

	const columns: GridColumn<Task>[] = [
		{
			id: 'due',
			title: 'Due',
			cell: (task) => task.due,
			value: (task) => task.due,
			filterable: { type: 'date' },
		},
	]

	const tasks: Task[] = [{ id: 1, due: '2026-01-10' }]

	it('layers the date picker calendar above the sheet backdrop', async () => {
		renderUI(<Grid columns={columns} rows={tasks} getKey={(task) => task.id} />)

		await userEvent.click(screen.getByRole('button', { name: 'Filter Due' }))

		// Open the date value editor; its calendar teleports to its own portal.
		await userEvent.click(await screen.findByRole('combobox', { name: 'Due value' }))

		const calendar = await waitFor(() => {
			const node = document.querySelector<HTMLElement>('[data-slot="datepicker-content"]')

			if (!node) throw new Error('calendar not open')

			return node
		})

		// The calendar must be the topmost element at its own center, not covered by
		// the sheet's backdrop or panel. A behind-the-scrim calendar fails here.
		const { x, y } = getCenter(calendar)

		const topmost = document.elementFromPoint(x, y)

		expect(topmost && calendar.contains(topmost)).toBeTruthy()
	})
})
