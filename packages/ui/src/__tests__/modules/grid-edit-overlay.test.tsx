import '../setup/grid-modules'
import { Activity, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type {
	GridCellChange,
	GridCellRef,
	GridCellRefusal,
	GridColumn,
	GridEditableOptions,
} from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../utilities/media-query'
import {
	act,
	bySlot,
	deferred,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
	within,
} from '../helpers'

type Row = { id: number; name: string; count: number; done: boolean }

const rows: Row[] = [
	{ id: 1, name: 'Alice', count: 2, done: false },
	{ id: 2, name: 'Bob', count: 5, done: true },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
]

/**
 * A grid on a phone, with a button that opens row 1 as the pencil of a
 * consumer does. The phone is a stubbed media query: no hover and a narrow
 * viewport, as for the dialog of the DatePicker. An `<Activity>` holds the
 * grid, and `hide` and `show` change its mode.
 */
function renderPhoneGrid(
	editable: Partial<GridEditableOptions> = {},
	gridColumns: GridColumn<Row>[] = columns,
) {
	stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

	const user = setupUser()

	const onCommit = vi.fn<(changes: GridCellChange[]) => void>()

	function Harness({ mode }: { mode: 'visible' | 'hidden' }) {
		const [editing, setEditing] = useState<Set<string | number>>(new Set())

		return (
			<>
				<button type="button" onClick={() => setEditing(new Set([1]))}>
					edit-1
				</button>
				<Activity mode={mode}>
					<Grid
						columns={gridColumns}
						rows={rows}
						getKey={(row) => row.id}
						editable={{ rows: editing, onRowsChange: setEditing, onCommit, ...editable }}
					/>
				</Activity>
			</>
		)
	}

	const view = renderUI(<Harness mode="visible" />)

	const editRow1 = () => user.click(screen.getByRole('button', { name: 'edit-1' }))

	const hide = () => view.rerender(<Harness mode="hidden" />)

	const show = () => view.rerender(<Harness mode="visible" />)

	return { ...view, user, onCommit, editRow1, hide, show }
}

describe('Grid editing on a phone', () => {
	it('opens the row in a drawer, and mounts no editor in the table', async () => {
		const { container, editRow1 } = renderPhoneGrid()

		await editRow1()

		const sheet = screen.getByRole('dialog', { name: 'Edit row 1' })

		expect(bySlot(sheet, 'drawer')).not.toBeNull()

		expect(within(sheet).getByRole('textbox', { name: 'Name' })).toHaveValue('Alice')

		expect(within(sheet).getByRole('spinbutton', { name: 'Count' })).toBeInTheDocument()

		expect(bySlot(present(container.querySelector('table'), 'table'), 'grid-edit-input')).toBeNull()
	})

	it('commits the staged values on Save and closes the sheet', async () => {
		const { user, onCommit, editRow1 } = renderPhoneGrid()

		await editRow1()

		const sheet = screen.getByRole('dialog')

		const name = within(sheet).getByRole('textbox', { name: 'Name' })

		await user.clear(name)

		await user.type(name, 'Ann')

		await user.click(within(sheet).getByRole('button', { name: 'Save' }))

		expect(onCommit).toHaveBeenCalledWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Ann' }),
		])

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('discards the staged values on Cancel', async () => {
		const { user, onCommit, editRow1 } = renderPhoneGrid()

		await editRow1()

		const sheet = screen.getByRole('dialog')

		await user.type(within(sheet).getByRole('textbox', { name: 'Name' }), 'x')

		await user.click(within(sheet).getByRole('button', { name: 'Cancel' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('keeps the focus where it is on a press of Cancel', async () => {
		const { editRow1 } = renderPhoneGrid()

		await editRow1()

		const cancel = within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })

		// A press starts with a pointer down, which ends the hold of the mouse events
		// of the press that opened the overlay (`useOverlayAbsorb`).
		fireEvent.pointerDown(cancel)

		// `fireEvent` returns `false` when a handler cancels the default action.
		expect(fireEvent.mouseDown(cancel)).toBe(false)
	})

	it('blocks Save while a validate refuses a value, shows why, and focuses the field', async () => {
		const { user, onCommit, editRow1 } = renderPhoneGrid({}, [
			{
				...(columns[0] as GridColumn<Row>),
				validate: (value) => (String(value ?? '').trim() === '' ? 'Enter a name.' : null),
			},
			columns[1] as GridColumn<Row>,
		])

		await editRow1()

		const sheet = screen.getByRole('dialog')

		await user.clear(within(sheet).getByRole('textbox', { name: 'Name' }))

		await user.click(within(sheet).getByRole('button', { name: 'Save' }))

		expect(onCommit).not.toHaveBeenCalled()

		expect(within(sheet).getByText('Enter a name.')).toBeInTheDocument()

		expect(within(sheet).getByRole('textbox', { name: 'Name' })).toHaveFocus()

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('blocks Save while a validate refuses a cleared number, and focuses its field', async () => {
		const { user, onCommit, editRow1 } = renderPhoneGrid({}, [
			columns[0] as GridColumn<Row>,
			{
				...(columns[1] as GridColumn<Row>),
				validate: (value) => (value == null ? 'Enter a count.' : null),
			},
		])

		await editRow1()

		const sheet = screen.getByRole('dialog')

		const count = within(sheet).getByRole('spinbutton', { name: 'Count' })

		await user.clear(count)

		await user.click(within(sheet).getByRole('button', { name: 'Save' }))

		expect(onCommit).not.toHaveBeenCalled()

		expect(within(sheet).getByText('Enter a count.')).toBeInTheDocument()

		// The second field is the refused one, so the focus skips the first.
		expect(count).toHaveFocus()

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	/** The name column, with an editor that renders a button before its input. */
	const buttonFirst: GridColumn<Row> = {
		...(columns[0] as GridColumn<Row>),
		editCell: ({ value, onValueChange }) => (
			<span>
				<button type="button">Clear</button>
				<input
					aria-label="Slot name"
					value={String(value ?? '')}
					onChange={(event) => onValueChange(event.target.value)}
				/>
			</span>
		),
	}

	it('focuses the input of the entered field, not a button that comes before it', async () => {
		const { container, user } = renderPhoneGrid({ session: 'managed', scope: 'cell' }, [
			buttonFirst,
			columns[1] as GridColumn<Row>,
		])

		await user.dblClick(present(container.querySelector('td[data-grid-col="name"]'), 'name cell'))

		const sheet = await screen.findByRole('dialog')

		expect(within(sheet).getByRole('textbox', { name: 'Slot name' })).toHaveFocus()
	})

	it('focuses the entered field of a row, not the first field', async () => {
		const { container, user } = renderPhoneGrid({ session: 'managed' })

		await user.dblClick(present(container.querySelector('td[data-grid-col="count"]'), 'count cell'))

		const sheet = await screen.findByRole('dialog')

		expect(within(sheet).getByRole('textbox', { name: 'Name' })).toBeInTheDocument()

		expect(within(sheet).getByRole('spinbutton', { name: 'Count' })).toHaveFocus()
	})

	it('focuses the input of the refused field, not a button that comes before it', async () => {
		const { user, editRow1 } = renderPhoneGrid({}, [
			columns[1] as GridColumn<Row>,
			{ ...buttonFirst, validate: (value) => (value === '' ? 'Enter a name.' : null) },
		])

		await editRow1()

		const sheet = screen.getByRole('dialog')

		const name = within(sheet).getByRole('textbox', { name: 'Slot name' })

		await user.clear(name)

		await user.click(within(sheet).getByRole('button', { name: 'Save' }))

		expect(within(sheet).getByText('Enter a name.')).toBeInTheDocument()

		expect(name).toHaveFocus()
	})

	it('focuses the refused field of a column whose id is a number', async () => {
		const { user, onCommit, editRow1 } = renderPhoneGrid({}, [
			{ ...(columns[0] as GridColumn<Row>), id: 1 },
			{
				...(columns[1] as GridColumn<Row>),
				id: 2,
				validate: (value) => (value == null ? 'Enter a count.' : null),
			},
		])

		await editRow1()

		const sheet = screen.getByRole('dialog')

		const count = within(sheet).getByRole('spinbutton', { name: 'Count' })

		await user.clear(count)

		await user.click(within(sheet).getByRole('button', { name: 'Save' }))

		expect(onCommit).not.toHaveBeenCalled()

		expect(count).toHaveFocus()
	})

	// Save checks only the staged values, as Enter does in the table. A value
	// of the row that the reader did not change does not block the save.
	it('saves a changed field while validate refuses a field that did not change', async () => {
		const { user, onCommit, editRow1 } = renderPhoneGrid({}, [
			columns[0] as GridColumn<Row>,
			{
				...(columns[1] as GridColumn<Row>),
				validate: (value) => (Number(value) < 3 ? 'Enter 3 or more.' : null),
			},
		])

		await editRow1()

		const sheet = screen.getByRole('dialog')

		const name = within(sheet).getByRole('textbox', { name: 'Name' })

		await user.clear(name)

		await user.type(name, 'Ann')

		await user.click(within(sheet).getByRole('button', { name: 'Save' }))

		expect(onCommit).toHaveBeenCalledWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Ann' }),
		])
	})

	it('holds the drawer open while an async commit settles, and shows a refusal', async () => {
		const commit = deferred<GridCellRefusal[]>()

		const onCommit = vi.fn(() => commit.promise)

		const { user, editRow1 } = renderPhoneGrid({ onCommit })

		await editRow1()

		const sheet = screen.getByRole('dialog')

		await user.type(within(sheet).getByRole('textbox', { name: 'Name' }), 'x')

		await user.click(within(sheet).getByRole('button', { name: /Save/ }))

		expect(onCommit).toHaveBeenCalled()

		expect(
			within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
		).toBeDisabled()

		commit.resolve([{ rowKey: 1, columnId: 'name', error: 'Enter a different name.' }])

		await waitFor(() =>
			expect(
				within(screen.getByRole('dialog')).getByText('Enter a different name.'),
			).toBeInTheDocument(),
		)

		const open = screen.getByRole('dialog')

		expect(within(open).getByRole('textbox', { name: 'Name' })).toHaveValue('Alicex')
	})

	// A hidden Activity holds the settle of the batch until the grid shows
	// again. The save settles after the batch, so it reads the refusal and
	// opens the row again.
	it('opens the row again for a refusal that settles while a hidden Activity holds the grid', async () => {
		const commit = deferred<GridCellRefusal[]>()

		const onCommit = vi.fn(() => commit.promise)

		const { user, editRow1, hide, show } = renderPhoneGrid({ onCommit })

		await editRow1()

		await user.type(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Name' }), 'x')

		await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Save/ }))

		hide()

		await act(async () =>
			commit.resolve([{ rowKey: 1, columnId: 'name', error: 'Enter a different name.' }]),
		)

		show()

		await waitFor(() =>
			expect(
				within(screen.getByRole('dialog')).getByText('Enter a different name.'),
			).toBeInTheDocument(),
		)

		expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Name' })).toHaveValue(
			'Alicex',
		)
	})

	it('opens the row in a sheet with overlay sheet', async () => {
		const { editRow1 } = renderPhoneGrid({ overlay: 'sheet' })

		await editRow1()

		const sheet = screen.getByRole('dialog', { name: 'Edit row 1' })

		expect(bySlot(sheet, 'sheet')).not.toBeNull()

		expect(within(sheet).getByRole('button', { name: 'Save' })).toBeInTheDocument()
	})

	it('opens the row in a dialog with overlay dialog, and saves it', async () => {
		const { editRow1, user, onCommit } = renderPhoneGrid({ overlay: 'dialog' })

		await editRow1()

		const dialog = screen.getByRole('dialog', { name: 'Edit row 1' })

		expect(bySlot(dialog, 'dialog')).not.toBeNull()

		expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull()

		const name = within(dialog).getByRole('textbox', { name: 'Name' })

		await user.clear(name)

		await user.type(name, 'Ann')

		await user.click(within(dialog).getByRole('button', { name: 'Save' }))

		expect(onCommit).toHaveBeenCalledWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Ann' }),
		])

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('puts the row in edit in its actions when the drawer lands', async () => {
		// The motion mock lands the slide at the mount, as the library does.
		const { editRow1 } = renderPhoneGrid({}, [
			...columns,
			{
				id: 'actions',
				actions: (row, { editing }) => (editing ? `check-${row.id}` : `pencil-${row.id}`),
			},
		])

		await editRow1()

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		await waitFor(() => expect(screen.getByText('check-1')).toBeInTheDocument())

		expect(screen.queryByText('pencil-1')).toBeNull()
	})

	it('focuses the grid with no scroll when a cell is pressed', async () => {
		const { user } = renderPhoneGrid()

		const focus = vi.spyOn(HTMLElement.prototype, 'focus')

		await user.click(screen.getByRole('gridcell', { name: 'Bob' }))

		expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false })

		expect(screen.getByRole('grid')).toHaveFocus()
	})

	it('keeps the editors in the table with overlay false', async () => {
		const { container, editRow1 } = renderPhoneGrid({ overlay: false })

		await editRow1()

		expect(screen.queryByRole('dialog')).toBeNull()

		expect(bySlot(container, 'grid-edit-input')).toBeInTheDocument()
	})
})

describe('Grid editing on a phone, with a save that the consumer declines', () => {
	it('settles Save when a controlled rows keeps the row open', async () => {
		// Opens rows, and never closes one.
		const { user, editRow1, onCommit } = renderPhoneGrid({
			onRowsChange: () => {},
		})

		await editRow1()

		const sheet = screen.getByRole('dialog')

		await user.type(within(sheet).getByRole('textbox', { name: 'Name' }), 'x')

		await user.click(within(sheet).getByRole('button', { name: /Save/ }))

		// The save settles in a render after the click: the submit of the form
		// and the save of the overlay clear their state when their promises settle.
		await waitFor(() =>
			expect(
				within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
			).toBeEnabled(),
		)

		const open = screen.getByRole('dialog')

		expect(within(open).getByRole('textbox', { name: 'Name' })).toHaveValue('Alicex')

		expect(onCommit).not.toHaveBeenCalled()
	})

	/** A cell-scoped grid on a phone whose `cell` the harness controls. */
	function renderCellGrid(accept: (next: GridCellRef | null) => boolean) {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const user = setupUser()

		function Harness() {
			const [cell, setCell] = useState<GridCellRef | null>(null)

			return (
				<>
					<button type="button" onClick={() => setCell({ rowKey: 1, columnId: 'name' })}>
						edit-1
					</button>
					<Grid
						columns={columns}
						rows={rows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							cell,
							onCellChange: (next) => {
								if (accept(next)) setCell(next)
							},
							onCommit: vi.fn(),
						}}
					/>
				</>
			)
		}

		renderUI(<Harness />)

		return { user, editRow1: () => user.click(screen.getByRole('button', { name: 'edit-1' })) }
	}

	it('settles Save when a controlled cell keeps the session', async () => {
		const { user, editRow1 } = renderCellGrid((next) => next !== null)

		await editRow1()

		await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Save/ }))

		// The save settles in a render after the click, as above.
		await waitFor(() =>
			expect(
				within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
			).toBeEnabled(),
		)
	})

	it('names the drawer of one cell by its column and its row', async () => {
		const { editRow1 } = renderCellGrid(() => true)

		await editRow1()

		expect(screen.getByRole('dialog', { name: 'Edit Name, row 1' })).toBeInTheDocument()
	})

	it('closes the overlay when a controlled cell ends the session', async () => {
		const { user, editRow1 } = renderCellGrid(() => true)

		await editRow1()

		await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Save/ }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})
})

describe('Grid yes/no field on a phone', () => {
	it('names the trigger with the label of its field', async () => {
		const { editRow1 } = renderPhoneGrid({}, [
			...columns,
			{ id: 'done', title: 'Done', field: 'done', cell: () => '' },
		])

		await editRow1()

		const sheet = screen.getByRole('dialog')

		const trigger = getSlot(sheet, 'listbox-button')

		expect(within(sheet).getByText<HTMLLabelElement>('Done').control).toBe(trigger)
	})
})
