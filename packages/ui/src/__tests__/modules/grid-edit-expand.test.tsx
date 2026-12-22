import '../setup/grid-modules'
import { useState } from 'react'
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
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
	within,
} from '../helpers'

type Row = { id: number; name: string; count: number; note: string }

const rows: Row[] = [
	{ id: 1, name: 'Alice', count: 2, note: 'First' },
	{ id: 2, name: 'Bob', count: 5, note: 'Second' },
]

const dataColumns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
	{ id: 'note', title: 'Note', field: 'note', cell: (row) => row.note },
]

/** The data columns and an actions column with an expand button on each row. */
const columns: GridColumn<Row>[] = [
	...dataColumns,
	{
		id: 'actions',
		actions: (row, { expand }) => (
			<button type="button" onClick={expand}>
				{`expand-${row.id}`}
			</button>
		),
	},
]

/** A grid on a wide screen, with an expand button on each row. */
function renderGrid(editable: Partial<GridEditableOptions> = {}) {
	const user = setupUser()

	const onCommit = vi.fn<(changes: GridCellChange[]) => void>()

	const view = renderUI(
		<Grid
			columns={columns}
			rows={rows}
			getKey={(row) => row.id}
			editable={{ session: 'managed', onCommit, ...editable }}
		/>,
	)

	const expand = (id: number) => user.click(screen.getByRole('button', { name: `expand-${id}` }))

	const table = present(view.container.querySelector('table'), 'table')

	return { ...view, user, onCommit, expand, table }
}

const form = () => screen.getByRole('dialog', { name: /Edit/ })

describe('Grid row form (expand)', () => {
	it('opens the row in a side sheet on a wide screen, with no editor in the table', async () => {
		const { expand, table } = renderGrid()

		await expand(1)

		const sheet = form()

		expect(bySlot(sheet, 'sheet')).not.toBeNull()

		expect(within(sheet).getByRole('textbox', { name: 'Name' })).toHaveValue('Alice')

		expect(within(sheet).getByRole('spinbutton', { name: 'Count' })).toBeInTheDocument()

		expect(within(sheet).getByRole('textbox', { name: 'Note' })).toHaveValue('First')

		expect(bySlot(table, 'grid-edit-input')).toBeNull()
	})

	it('commits the changed fields as one batch on Save', async () => {
		const { user, onCommit, expand } = renderGrid({ scope: 'cell' })

		await expand(1)

		const name = within(form()).getByRole('textbox', { name: 'Name' })

		await user.clear(name)

		await user.type(name, 'Ann')

		const note = within(form()).getByRole('textbox', { name: 'Note' })

		await user.clear(note)

		await user.type(note, 'Lead')

		await user.click(within(form()).getByRole('button', { name: 'Save' }))

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Ann' }),
			expect.objectContaining({ rowKey: 1, columnId: 'note', value: 'Lead' }),
		])

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it.each([
		['uncontrolled', false],
		['controlled', true],
	])(
		'commits the held cell of a row that the consumer opened as another row expands, with an %s cell',
		async (_, controlled) => {
			const user = setupUser()

			const onCommit = vi.fn()

			const onRowsChange = vi.fn()

			const first = { rowKey: 1, columnId: 'name' }

			function Harness() {
				const [cell, setCell] = useState<GridCellRef | null>(first)

				return (
					<Grid
						columns={columns}
						rows={rows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							defaultRows: new Set([1]),
							onRowsChange,
							onCommit,
							...(controlled ? { cell, onCellChange: setCell } : { defaultCell: first }),
						}}
					/>
				)
			}

			const { container } = renderUI(<Harness />)

			fireEvent.change(present(bySlot(container, 'grid-edit-input'), 'the editor'), {
				target: { value: 'Ann' },
			})

			await user.click(screen.getByRole('button', { name: 'expand-2' }))

			expect(form()).toBeInTheDocument()

			expect(onCommit).toHaveBeenCalledExactlyOnceWith([
				expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Ann' }),
			])

			expect(onRowsChange).toHaveBeenLastCalledWith(new Set([1, 2]))
		},
	)

	it('drops each changed field on Cancel, under cell scope too', async () => {
		const { user, onCommit, expand, table } = renderGrid({ scope: 'cell' })

		await expand(2)

		await user.type(within(form()).getByRole('textbox', { name: 'Name' }), 'x')

		await user.type(within(form()).getByRole('textbox', { name: 'Note' }), 'y')

		await user.click(within(form()).getByRole('button', { name: 'Cancel' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(onCommit).not.toHaveBeenCalled()

		expect(within(table).getByRole('gridcell', { name: 'Bob' })).toBeInTheDocument()
	})

	it('commits the cell that a cell-scoped session holds on another row first', async () => {
		const { user, onCommit, expand, table } = renderGrid({ scope: 'cell' })

		fireEvent.doubleClick(within(table).getByRole('gridcell', { name: 'Alice' }))

		const input = await waitFor(() =>
			present<HTMLInputElement>(bySlot(table, 'grid-edit-input'), 'the edit input'),
		)

		await user.type(input, 'a')

		await expand(2)

		expect(onCommit).toHaveBeenCalledWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Alicea' }),
		])

		expect(within(form()).getByRole('textbox', { name: 'Name' })).toHaveValue('Bob')
	})

	it('keeps the session as focus moves into the form under a commit on leave', async () => {
		const { user, onCommit, expand } = renderGrid({ commitOn: 'leaveGrid' })

		await expand(1)

		const name = within(form()).getByRole('textbox', { name: 'Name' })

		name.focus()

		await user.type(name, 'z')

		expect(onCommit).not.toHaveBeenCalled()

		expect(form()).toBeInTheDocument()
	})

	it('opens the form of the cursor row on Shift+Enter, at the field of the cursor column', async () => {
		const { user, table } = renderGrid()

		await user.click(within(table).getByRole('gridcell', { name: 'Second' }))

		await user.keyboard('{Shift>}{Enter}{/Shift}')

		const note = within(form()).getByRole('textbox', { name: 'Note' })

		expect(note).toHaveValue('Second')

		await waitFor(() => expect(note).toHaveFocus())
	})

	it.each(['row', 'cell'] as const)(
		'opens the form again with the error of an async refusal under %s scope',
		async (scope) => {
			const commit = deferred<GridCellRefusal[]>()

			const onCommit = vi.fn(() => commit.promise)

			const { user, expand } = renderGrid({ scope, onCommit })

			await expand(1)

			await user.type(within(form()).getByRole('textbox', { name: 'Name' }), 'x')

			await user.click(within(form()).getByRole('button', { name: /Save/ }))

			expect(onCommit).toHaveBeenCalled()

			commit.resolve([{ rowKey: 1, columnId: 'name', error: 'Enter a different name.' }])

			await waitFor(() =>
				expect(within(form()).getByText('Enter a different name.')).toBeInTheDocument(),
			)

			expect(within(form()).getByRole('textbox', { name: 'Name' })).toHaveValue('Alicex')
		},
	)

	it('takes no value in the field of a cell whose commit is in flight, until it settles', async () => {
		const commit = deferred<GridCellRefusal[]>()

		const onCommit = vi.fn().mockReturnValueOnce(commit.promise)

		const { user, expand, table } = renderGrid({ onCommit })

		fireEvent.doubleClick(within(table).getByRole('gridcell', { name: 'Alice' }))

		await user.keyboard('x{Enter}')

		expect(onCommit).toHaveBeenCalledOnce()

		await expand(1)

		const name = within(form()).getByRole('textbox', { name: 'Name' })

		const field = present(name.closest('[data-slot="field"]'), 'the field')

		expect(field).toHaveAttribute('aria-busy', 'true')

		fireEvent.change(name, { target: { value: 'Lost' } })

		expect(name).toHaveValue('Alicex')

		expect(name).toHaveAttribute('readonly')

		await act(async () => commit.resolve([{ rowKey: 1, columnId: 'name', error: 'Taken.' }]))

		expect(field).not.toHaveAttribute('aria-busy')

		expect(name).not.toHaveAttribute('readonly')

		expect(within(form()).getByText('Taken.')).toBeInTheDocument()

		await user.type(name, 'y')

		await user.click(within(form()).getByRole('button', { name: 'Save' }))

		expect(onCommit).toHaveBeenLastCalledWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Alicexy' }),
		])
	})

	it('keeps the focus in the field as an async refusal opens the form again', async () => {
		const commit = deferred<GridCellRefusal[]>()

		const { user, expand } = renderGrid({ onCommit: vi.fn(() => commit.promise) })

		await expand(1)

		const note = within(form()).getByRole('textbox', { name: 'Note' })

		await user.type(note, 'x{Enter}')

		await act(async () => commit.resolve([{ rowKey: 1, columnId: 'note', error: 'Too long.' }]))

		expect(await within(form()).findByText('Too long.')).toBeInTheDocument()

		await waitFor(() =>
			expect(within(form()).getByRole('button', { name: 'Cancel' })).toBeEnabled(),
		)

		expect(note).toHaveFocus()
	})

	it('shows the whole row in the drawer of a phone, under cell scope', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const { expand } = renderGrid({ scope: 'cell' })

		await expand(1)

		expect(bySlot(form(), 'drawer')).not.toBeNull()

		expect(within(form()).getByRole('textbox', { name: 'Note' })).toBeInTheDocument()
	})

	it('opens no form for a row with no editable column', async () => {
		const user = setupUser()

		renderUI(
			<Grid
				columns={[
					{ id: 'name', title: 'Name', cell: (row: Row) => row.name },
					{
						id: 'actions',
						actions: (row: Row, { expand }) => (
							<button type="button" onClick={expand}>{`expand-${row.id}`}</button>
						),
					},
				]}
				rows={rows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', onCommit: () => {} }}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'expand-1' }))

		expect(screen.queryByRole('dialog')).toBeNull()
	})
})

/**
 * A cell-scoped grid whose active cell is controlled: the harness applies each
 * cell the grid asks for. Each row has a pencil, then an expand button. Focus
 * returns to the first control of the cell, so the pencil comes first.
 */
function renderControlledCell(controlled: boolean) {
	const user = setupUser()

	const onCommit = vi.fn<(changes: GridCellChange[]) => void>()

	const withPencil: GridColumn<Row>[] = [
		...dataColumns,
		{
			id: 'actions',
			actions: (row, { expand, edit }) => (
				<span>
					<button type="button" onClick={edit}>{`edit-${row.id}`}</button>
					<button type="button" onClick={expand}>{`expand-${row.id}`}</button>
				</span>
			),
		},
	]

	function Harness() {
		const [cell, setCell] = useState<GridCellRef | null>(null)

		const binding = controlled ? { cell, onCellChange: setCell } : {}

		return (
			<Grid
				columns={withPencil}
				rows={rows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', scope: 'cell', onCommit, ...binding }}
			/>
		)
	}

	const view = renderUI(<Harness />)

	const table = present(view.container.querySelector('table'), 'table')

	return { ...view, user, onCommit, table }
}

describe('Grid row form (expand) that the consumer declines', () => {
	/** A grid whose bindings answer each move through `cell` and `accept`. */
	function renderDeclined(editable: Partial<GridEditableOptions>) {
		const onCommit = vi.fn<(changes: GridCellChange[]) => void>()

		const view = renderUI(
			<>
				<button type="button">outside</button>
				<Grid
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					editable={{ session: 'managed', onCommit, ...editable }}
				/>
			</>,
		)

		return { ...view, onCommit, user: setupUser() }
	}

	it('opens no form when a controlled cell keeps the session on the cell', async () => {
		// The consumer applies no move.
		const { user, container } = renderDeclined({
			scope: 'cell',
			cell: { rowKey: 1, columnId: 'name' },
			onCellChange: () => {},
		})

		expect(bySlot(container, 'grid-edit-input')).not.toBeNull()

		for (const id of [1, 2]) {
			await user.click(screen.getByRole('button', { name: `expand-${id}` }))

			expect(screen.queryByRole('dialog')).toBeNull()

			// The cell of row 1 is the only open editor, so row 2 did not open.
			expect(container.querySelectorAll('td input')).toHaveLength(1)
		}
	})

	it('still commits on leave after a controlled rows declined a form', async () => {
		let setOpen: (next: Set<string | number>) => void = () => {}

		const onCommit = vi.fn<(changes: GridCellChange[]) => void>()

		function Harness() {
			const [open, set] = useState<Set<string | number>>(new Set())

			setOpen = set

			return (
				<>
					<button type="button">outside</button>
					<Grid
						columns={columns}
						rows={rows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							commitOn: 'leaveGrid',
							rows: open,
							onRowsChange: (next) => {
								if (!next.has(2)) set(next)
							},
							onCommit,
						}}
					/>
				</>
			)
		}

		const user = setupUser()

		const { container } = renderUI(<Harness />)

		fireEvent.doubleClick(screen.getByRole('gridcell', { name: 'Alice' }))

		await user.type(
			present<HTMLInputElement>(bySlot(container, 'grid-edit-input'), 'the edit input'),
			'a',
		)

		// The consumer declines row 2.
		await user.click(screen.getByRole('button', { name: 'expand-2' }))

		await user.click(screen.getByRole('button', { name: 'outside' }))

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Alicea' }),
		])

		// The consumer opens row 2 later, for an edit in place.
		act(() => setOpen(new Set([2])))

		expect(screen.queryByRole('dialog')).toBeNull()
	})
})

describe.each([
	['uncontrolled', false],
	['controlled', true],
] as const)('Grid cell-scoped session with an %s cell', (_, controlled) => {
	it('widens the held cell into the form of its own row, and commits on Save', async () => {
		const { user, onCommit, table } = renderControlledCell(controlled)

		fireEvent.doubleClick(within(table).getByRole('gridcell', { name: 'Alice' }))

		const input = await waitFor(() =>
			present<HTMLInputElement>(bySlot(table, 'grid-edit-input'), 'the edit input'),
		)

		await user.type(input, 'a')

		await user.click(screen.getByRole('button', { name: 'expand-1' }))

		expect(within(form()).getByRole('textbox', { name: 'Name' })).toHaveValue('Alicea')

		expect(onCommit).not.toHaveBeenCalled()

		await user.click(within(form()).getByRole('button', { name: 'Save' }))

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Alicea' }),
		])

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('commits the held cell, and focuses the first field of the form of another row', async () => {
		const { user, onCommit, table } = renderControlledCell(controlled)

		fireEvent.doubleClick(within(table).getByRole('gridcell', { name: 'Alice' }))

		await user.type(present(bySlot(table, 'grid-edit-input'), 'the edit input'), 'a')

		await user.click(screen.getByRole('button', { name: 'expand-2' }))

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			expect.objectContaining({ rowKey: 1, columnId: 'name', value: 'Alicea' }),
		])

		await waitFor(() => expect(within(form()).getByRole('textbox', { name: 'Name' })).toHaveFocus())
	})

	it('returns focus to the grid on the cell of the pencil as Escape ends the session it opened', async () => {
		const { user, table } = renderControlledCell(controlled)

		const pencil = screen.getByRole('button', { name: 'edit-2' })

		await user.click(pencil)

		const input = await waitFor(() =>
			present<HTMLInputElement>(bySlot(table, 'grid-edit-input'), 'the edit input'),
		)

		await waitFor(() => expect(input).toHaveFocus())

		await user.keyboard('{Escape}')

		await waitFor(() => expect(bySlot(table, 'grid-edit-input')).toBeNull())

		expect(table).toHaveFocus()

		expect(pencil.closest('td')).toHaveAttribute('data-active')
	})
})
