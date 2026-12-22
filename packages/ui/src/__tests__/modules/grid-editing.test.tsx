import '../setup/grid-modules'
import type { ReactNode } from 'react'
import { Activity, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Input } from '../../components/input'
import type {
	GridCellRef,
	GridCellRefusal,
	GridColumn,
	GridEditableOptions,
	GridProps,
} from '../../modules/grid'
import { Grid } from '../../modules/grid'
import {
	act,
	allBySlot,
	attach,
	bySlot,
	deferred,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	getSlot,
	liveRegion,
	present,
	renderUI,
	setupUser,
	waitFor,
	within,
} from '../helpers'
import type { SessionRow } from '../helpers/grid-session'
import { editorsIn, renderSessionGrid, sessionColumns, sessionRows } from '../helpers/grid-session'

/**
 * Checks the display calls of a session move from the name cell to the count
 * cell of the first row: at most one from each of the two cells, and none from
 * another cell.
 */
const expectTwoCellRenders = vi.defineHelper((calls: [SessionRow, 'name' | 'count'][]) => {
	for (const call of calls) expect(call[0]).toBe(sessionRows[0])

	expect(calls.filter(([, col]) => col === 'name').length).toBeLessThanOrEqual(1)

	expect(calls.filter(([, col]) => col === 'count').length).toBeLessThanOrEqual(1)
})

/**
 * Per-row inline editing baked into Grid: a row in the `editable` set puts all of
 * its editable cells into edit mode at once (the editor inferred from the value's
 * primitive type, or a column `editCell` slot). Edits stage live; removing the
 * row from the set saves its changed cells as one batch through `onCommit`,
 * and Escape reverts a cell.
 */
describe('Grid per-row editing', () => {
	// The `done` column adds the boolean editor this suite exercises; the two
	// data columns and the rows are the file's shared fixtures.
	const columns: GridColumn<SessionRow>[] = [
		...sessionColumns,
		{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
	]

	function renderGrid(
		cols: GridColumn<SessionRow>[] = columns,
		rowLabel?: (row: SessionRow) => string,
	) {
		const onCommit = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			return (
				<>
					<button type="button" onClick={() => setEditing(new Set([1]))}>
						edit-1
					</button>
					<button type="button" onClick={() => setEditing(new Set())}>
						save
					</button>
					<Grid
						columns={cols}
						rows={sessionRows}
						getKey={(row) => row.id}
						rowLabel={rowLabel}
						editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		return {
			...view,
			onCommit,
			editRow1: () => fireEvent.click(view.getByRole('button', { name: 'edit-1' })),
			save: () => fireEvent.click(view.getByRole('button', { name: 'save' })),
		}
	}

	it('puts every editable cell of an editable row into edit mode, inferring the editor by value type', () => {
		const { container, editRow1 } = renderGrid()

		editRow1()

		// name → text input, count → number input, done → yes/no listbox.
		expect(bySlot(container, 'grid-edit-input')).toBeInTheDocument()

		expect(bySlot(container, 'grid-edit-number-input')).toBeInTheDocument()

		expect(bySlot(container, 'grid-edit-boolean-input')).toBeInTheDocument()
	})

	it("marks a required column's editor aria-required, leaving others unmarked", () => {
		const { container, editRow1 } = renderGrid([
			{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name, required: true },
			{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
		])

		editRow1()

		// The required column's editor advertises the obligation to AT (WCAG 1.3.1 /
		// 3.3.2); a non-required column's editor omits it.
		expect(bySlot(container, 'grid-edit-input')).toHaveAttribute('aria-required', 'true')

		expect(bySlot(container, 'grid-edit-number-input')).not.toHaveAttribute('aria-required')
	})

	it('marks the trigger of a required yes/no editor aria-required', () => {
		const { container, editRow1 } = renderGrid([
			{ id: 'done', title: 'Done', field: 'done', cell: () => '', required: true },
		])

		editRow1()

		expect(getSlot(container, 'listbox-button')).toHaveAttribute('aria-required', 'true')
	})

	it('scrolls a new error into view while the message stays', async () => {
		const { container, editRow1 } = renderGrid([
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				validate: (value) => (value === 'Alice' ? null : `Refused ${value}`),
			},
		])

		editRow1()

		const scrolled: (string | null)[] = []

		vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
			if (this.getAttribute('role') === 'alert') scrolled.push(this.textContent)
		})

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'a' } })

		await waitFor(() => expect(scrolled).toEqual(['Refused a']))

		fireEvent.change(input, { target: { value: 'b' } })

		await waitFor(() => expect(scrolled).toEqual(['Refused a', 'Refused b']))
	})

	it('saves a row (removing it from the set) as one batch of its changed cells', () => {
		const { container, editRow1, save, onCommit } = renderGrid()

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		save()

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])
	})

	it('emits nothing when the row is saved with no changes', () => {
		const { editRow1, save, onCommit } = renderGrid()

		editRow1()

		save()

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('reverts a cell on Escape and does not save it', () => {
		const { container, editRow1, save, onCommit } = renderGrid()

		editRow1()

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Discarded' } })

		fireEvent.keyDown(input, { key: 'Escape' })

		// The editor stays open (the row is still editing) and resets to the value.
		expect(getSlot<HTMLInputElement>(container, 'grid-edit-input').value).toBe('Alice')

		save()

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('reverts a yes/no cell on Escape from the closed listbox trigger', () => {
		const view = renderGrid()

		view.editRow1()

		const trigger = () =>
			getSlot<HTMLButtonElement>(
				getSlot(view.container, 'grid-edit-boolean-input'),
				'listbox-button',
			)

		fireEvent.click(trigger())

		fireEvent.click(view.getByRole('option', { name: 'Yes' }))

		expect(trigger()).toHaveTextContent('Yes')

		fireEvent.keyDown(trigger(), { key: 'Escape' })

		// The row is still editing, and the cell shows the row's value again.
		expect(trigger()).toHaveTextContent('No')

		view.save()

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	// A press on an editor seats the cursor on its cell, as a press on the rest
	// of the cell, such as the chevron of a listbox, does. The editor keeps the
	// focus of the press.
	it('seats the cursor on the cell of a pressed editor', () => {
		const view = renderGrid()

		view.editRow1()

		const grid = view.getByRole('grid')

		const listbox = getSlot(getSlot(view.container, 'grid-edit-boolean-input'), 'listbox-button')

		expect(fireEvent.mouseDown(listbox)).toBe(true)

		expect(grid).toHaveActiveDescendant(listbox.closest('td'))

		const input = getSlot(view.container, 'grid-edit-input')

		expect(fireEvent.mouseDown(input)).toBe(true)

		expect(grid).toHaveActiveDescendant(input.closest('td'))

		expect(grid).not.toHaveFocus()
	})

	it('uses a column editCell slot instead of the inferred editor', () => {
		const slotColumns: GridColumn<SessionRow>[] = [
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				editCell: ({ value, onValueChange }) => (
					<input
						data-slot="custom-edit"
						value={String(value ?? '')}
						onChange={(event) => onValueChange(event.target.value)}
					/>
				),
			},
		]

		const { container, editRow1, save, onCommit } = renderGrid(slotColumns)

		editRow1()

		expect(bySlot(container, 'custom-edit')).toBeInTheDocument()

		expect(bySlot(container, 'grid-edit-input')).toBeNull()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'custom-edit'), {
			target: { value: 'Slotted' },
		})

		save()

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Slotted' }])
	})

	it('shows a live validation error and skips an invalid cell on save', () => {
		const validatedColumns: GridColumn<SessionRow>[] = [
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				validate: (value) => (String(value).length > 0 ? null : 'Required'),
			},
		]

		const { container, editRow1, save, onCommit } = renderGrid(validatedColumns)

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: '' },
		})

		expect(container.querySelector('[role="alert"]')).toHaveTextContent('Required')

		save()

		// The invalid cell is dropped, not emitted.
		expect(onCommit).not.toHaveBeenCalled()

		// A valid value saves.
		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Fixed' },
		})

		save()

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Fixed' }])
	})

	it('links the editor to its validation error for assistive tech', () => {
		const validatedColumns: GridColumn<SessionRow>[] = [
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				validate: (value) => (String(value).length > 0 ? null : 'Required'),
			},
		]

		const { container, editRow1 } = renderGrid(validatedColumns)

		editRow1()

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: '' } })

		const alert = present(container.querySelector('[role="alert"]'), '[role="alert"]')

		expect(alert).toHaveTextContent('Required')

		// The editor is marked invalid and points at the message, so the error
		// reaches AT and not only sighted users.
		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(alert.id).toBeTruthy()

		expect(input).toBeDescribedBy(alert)
	})

	it('marks a control-aware editCell slot invalid while its validate refuses', () => {
		const view = renderGrid([
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				validate: (value) => (String(value).length > 0 ? null : 'Required'),
				editCell: ({ value, onValueChange, ariaLabel }) => (
					<Input
						aria-label={ariaLabel}
						value={String(value ?? '')}
						onChange={(event) => onValueChange(event.target.value)}
					/>
				),
			},
		])

		view.editRow1()

		const input = view.getByRole('textbox', { name: /Edit Name/ })

		expect(input).not.toHaveAttribute('aria-invalid')

		fireEvent.change(input, { target: { value: '' } })

		expect(view.container.querySelector('[role="alert"]')).toHaveTextContent('Required')

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('gives an editCell slot the id of its error message while the error shows', () => {
		const view = renderGrid([
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				validate: (value) => (String(value).length > 0 ? null : 'Required'),
				editCell: ({ value, onValueChange, ariaLabel, errorId }) => (
					<input
						aria-label={ariaLabel}
						aria-describedby={errorId}
						value={String(value ?? '')}
						onChange={(event) => onValueChange(event.target.value)}
					/>
				),
			},
		])

		view.editRow1()

		const input = view.getByRole('textbox', { name: /Edit Name/ })

		expect(input).not.toHaveAttribute('aria-describedby')

		fireEvent.change(input, { target: { value: '' } })

		const alert = present(view.container.querySelector('[role="alert"]'), '[role="alert"]')

		expect(alert).toHaveTextContent('Required')

		expect(input).toBeDescribedBy(alert)
	})

	it('links the yes/no editor to its validation error for assistive tech', () => {
		const view = renderGrid([
			{
				id: 'done',
				title: 'Done',
				field: 'done',
				cell: (row) => (row.done ? 'Yes' : 'No'),
				validate: (value) => (value === true ? 'Not yet' : null),
			},
		])

		view.editRow1()

		const trigger = getSlot<HTMLButtonElement>(
			getSlot(view.container, 'grid-edit-boolean-input'),
			'listbox-button',
		)

		expect(trigger).not.toHaveAttribute('aria-invalid')

		fireEvent.click(trigger)

		fireEvent.click(view.getByRole('option', { name: 'Yes' }))

		const alert = present(view.container.querySelector('[role="alert"]'), '[role="alert"]')

		expect(alert).toHaveTextContent('Not yet')

		expect(trigger).toHaveAttribute('aria-invalid', 'true')

		expect(trigger.getAttribute('aria-describedby')?.split(' ')).toContain(alert.id)
	})

	it('announces the commit politely when a row is saved', async () => {
		const { container, editRow1, save } = renderGrid()

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		save()

		// The announcer writes the first text of its region before the grid's debounced
		// row-count status fires, and the wait ends at that write.
		await expectAnnouncement('Name updated for row 1')
	})

	it('names the row by its label, and counts the cells of a row save', async () => {
		const { container, editRow1, save } = renderGrid(columns, (row) => row.name)

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-number-input'), {
			target: { value: '9' },
		})

		save()

		// The label reads the row that the save commits into, not the draft.
		await expectAnnouncement(/^2 cells updated for Alice$/)
	})

	it('names no row when one save spans rows', async () => {
		const onCommit = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set([1, 2]))

			return (
				<>
					<button type="button" onClick={() => setEditing(new Set())}>
						save
					</button>
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						rowLabel={(row) => row.name}
						editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		const [alice, bob] = allBySlot(view.container, 'grid-edit-input')

		fireEvent.change(present(alice, 'the first name editor'), { target: { value: 'Alicia' } })

		fireEvent.change(present(bob, 'the second name editor'), { target: { value: 'Bobby' } })

		fireEvent.click(view.getByRole('button', { name: 'save' }))

		// One batch for each row, and one announcement for the sweep.
		await expectAnnouncement(/^2 cells updated$/)

		expect(onCommit).toHaveBeenCalledTimes(2)
	})

	/**
	 * Stages one edit, disturbs the grid while its editor is open, then saves.
	 * The four cases below differ only in what the disturbance changes, so
	 * `gridProps` takes the disturbed flag and returns that difference; the
	 * pagination case moves the view rather than a prop, and drives its own
	 * control instead of the `disturb` button.
	 */
	function renderStagedEdit(gridProps: (disturbed: boolean) => Partial<GridProps<SessionRow>>) {
		const onCommit = vi.fn()

		function Harness() {
			const [disturbed, setDisturbed] = useState(false)

			const [editing, setEditing] = useState<Set<string | number>>(new Set([1]))

			return (
				<>
					<button type="button" onClick={() => setDisturbed(true)}>
						disturb
					</button>
					<button type="button" onClick={() => setEditing(new Set())}>
						save
					</button>
					<Grid
						columns={sessionColumns as GridColumn<SessionRow>[]}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
						{...gridProps(disturbed)}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		const click = (name: string) => fireEvent.click(view.getByRole('button', { name }))

		return { ...view, onCommit, click, disturb: () => click('disturb'), save: () => click('save') }
	}

	/** The one change every committing case above expects on the sink. */
	const NAME_EDIT = [{ rowKey: 1, columnId: 'name', value: 'Alicia' }]

	it('drops a staged value for a column that locked while its editor was open', () => {
		const { onCommit, disturb, save } = renderStagedEdit((locked) => ({
			columns: [
				{ ...sessionColumns[0], readOnly: locked } as GridColumn<SessionRow>,
				sessionColumns[1] as GridColumn<SessionRow>,
			],
		}))

		disturb()

		save()

		// Locking closes the editor, so the value it held must not write either.
		// The mount gate and the commit gate answer to the same `readOnly`.
		expect(onCommit).not.toHaveBeenCalled()
	})

	it('commits a staged value for a column that hid while its editor was open', () => {
		const { onCommit, disturb, save } = renderStagedEdit((hidden) => ({
			columnManager: { hidden: hidden ? new Set(['name']) : new Set() },
		}))

		disturb()

		save()

		// A hidden column is a view state, not a lock: the value the user typed
		// still belongs to the row. The commit path reads the grid's own columns,
		// so it finds the one the window stopped rendering.
		expect(onCommit).toHaveBeenCalledWith(NAME_EDIT)
	})

	it('commits a staged value for a row the window dropped while its editor was open', () => {
		const { onCommit, click, save } = renderStagedEdit(() => ({
			pagination: { defaultValue: { pageIndex: 0, pageSize: 1 } },
		}))

		click('Next page')

		save()

		// The row left the page, not the data. Its key still resolves against the
		// `rows` the consumer passed, so the edit reaches the sink.
		expect(onCommit).toHaveBeenCalledWith(NAME_EDIT)
	})

	it('commits a staged value for a row the consumer removed while its editor was open', () => {
		const { onCommit, disturb, save } = renderStagedEdit((removed) => ({
			rows: removed ? [sessionRows[1] as SessionRow] : sessionRows,
		}))

		disturb()

		save()

		// A row absent from `rows` can be a deleted row or a row on another server
		// page, and the grid cannot tell the two apart. A user edit is never
		// dropped by default, so the draft commits against the row it was staged
		// on. A consumer that deleted the row ignores the change.
		expect(onCommit).toHaveBeenCalledWith(NAME_EDIT)
	})

	it('announces nothing when the editing binding goes away with drafts staged', async () => {
		function Harness() {
			const [on, setOn] = useState(true)

			return (
				<>
					<button type="button" onClick={() => setOn(false)}>
						off
					</button>
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={on ? { rows: new Set([1]), onCommit: vi.fn() } : undefined}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		fireEvent.click(view.getByRole('button', { name: 'off' }))

		await flushAnnouncer()

		// The sink went with the binding, so nothing committed. Announcing a save
		// here would tell assistive tech something that did not happen.
		expect(liveRegion()?.textContent ?? '').not.toContain('updated')
	})

	it('lets a row action discard a row without committing it', () => {
		const onCommit = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set([1]))

			return (
				<Grid
					columns={[
						...sessionColumns,
						{
							id: 'actions',
							actions: (_row, context) => (
								<>
									<button type="button" onClick={context.save}>
										save-row
									</button>
									<button type="button" onClick={context.discard}>
										discard-row
									</button>
									<span data-slot="editing-flag">{String(context.editing)}</span>
								</>
							),
						},
					]}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
				/>
			)
		}

		const view = renderUI(<Harness />)

		// The slot is told which rows edit, so it needs no state of its own.
		expect(bySlot(view.container, 'editing-flag')).toHaveTextContent('true')

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Discarded' },
		})

		fireEvent.click(view.getAllByRole('button', { name: 'discard-row' })[0] as HTMLElement)

		// Removing a row from the set is a save, so this transition has no
		// consumer-driven equivalent: it is the whole reason the slot has it.
		expect(onCommit).not.toHaveBeenCalled()

		expect(bySlot(view.container, 'grid-edit-input')).toBeNull()
	})

	it('lets a row action save the row it acts on', () => {
		const onCommit = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set([1]))

			return (
				<Grid
					columns={[
						...sessionColumns,
						{
							id: 'actions',
							actions: (_row, context) => (
								<button type="button" onClick={context.save}>
									save-row
								</button>
							),
						},
					]}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
				/>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		fireEvent.click(view.getAllByRole('button', { name: 'save-row' })[0] as HTMLElement)

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])
	})

	describe('focus after an exit while focus is in another grid', () => {
		/** Grid A edits row 1 and carries a save action for it. */
		function GridA({ detail }: { detail?: (row: SessionRow) => ReactNode }) {
			const [editing, setEditing] = useState<Set<string | number>>(new Set([1]))

			return (
				<Grid
					tableProps={{ 'aria-label': 'Grid A' }}
					columns={[
						...sessionColumns,
						{
							id: 'actions',
							actions: (_row, context) => (
								<button type="button" onClick={context.save}>
									save-a
								</button>
							),
						},
					]}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{ rows: editing, onRowsChange: setEditing, onCommit: vi.fn() }}
					expandable={detail ? { defaultValue: new Set([1]), render: detail } : undefined}
				/>
			)
		}

		/** Grid B edits row 1, so its editor can hold focus. */
		function GridB() {
			return (
				<Grid
					tableProps={{ 'aria-label': 'Grid B' }}
					columns={sessionColumns}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{ rows: new Set([1]), onCommit: vi.fn() }}
				/>
			)
		}

		/** Focuses grid B's first editor, then ends grid A's session. */
		function exitAWithFocusInB(view: ReturnType<typeof renderUI>) {
			const gridB = view.getByRole('grid', { name: 'Grid B' })

			const editorB = getSlot<HTMLInputElement>(gridB, 'grid-edit-input')

			act(() => editorB.focus())

			fireEvent.click(view.getAllByRole('button', { name: 'save-a' })[0] as HTMLElement)

			return editorB
		}

		it('keeps focus in a sibling grid', () => {
			const view = renderUI(
				<>
					<GridA />
					<GridB />
				</>,
			)

			const editorB = exitAWithFocusInB(view)

			expect(document.activeElement).toBe(editorB)
		})

		it('keeps focus in a grid nested in a detail row', () => {
			const view = renderUI(<GridA detail={() => <GridB />} />)

			const editorB = exitAWithFocusInB(view)

			expect(document.activeElement).toBe(editorB)
		})
	})

	it('reports no editing to an actions column on a grid with no editable binding', () => {
		const view = renderUI(
			<Grid
				columns={[
					...sessionColumns,
					{
						id: 'actions',
						actions: (_row, context) => (
							<span data-slot="editing-flag">{String(context.editing)}</span>
						),
					},
				]}
				rows={sessionRows}
				getKey={(row) => row.id}
			/>,
		)

		// The slot renders in every grid, so it must be answerable without one.
		expect(bySlot(view.container, 'editing-flag')).toHaveTextContent('false')
	})

	it('leaves Enter alone under a consumer-owned session, where Escape reverts a cell', () => {
		const { container, editRow1, save, onCommit } = renderGrid()

		editRow1()

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		// Enter belongs to a grid-owned session and to nothing else. Here the
		// consumer owns entry and exit, so the row stays open and nothing commits
		// until they say so, and Escape still reverts the cell rather than the row.
		expect(bySlot(container, 'grid-edit-input')).toBeInTheDocument()

		expect(onCommit).not.toHaveBeenCalled()

		save()

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])
	})

	it('does not enter edit mode on a cell double-click in the default manual mode', () => {
		const { container } = renderGrid()

		fireEvent.doubleClick(
			present(container.querySelector('td[data-grid-col="name"]'), 'td[data-grid-col="name"]'),
		)

		expect(bySlot(container, 'grid-edit-input')).toBeNull()
	})
})

/**
 * Grid-owned edit sessions (`editable.session: 'managed'`): double-clicking
 * an editable data cell (through the grid's built-in cell double-click event)
 * or pressing Enter on the keyboard cursor's active cell puts its row into edit
 * mode and focuses that cell's editor; an editor's Enter saves the row as the
 * usual one-batch commit and Escape abandons its staged edits, focus returning
 * to the grid's tab stop either way. Entry and exit flow through the same
 * controllable set, so `onRowsChange` reports every transition.
 */
describe("Grid double-click-to-edit (session: 'managed')", () => {
	it("puts the row into edit mode on an editable cell double-click and focuses that cell's editor", () => {
		const { container, cell, onRowsChange } = renderSessionGrid()

		fireEvent.doubleClick(cell('name'))

		// The whole row edits (the per-row model), and the double-clicked cell's
		// editor takes focus.
		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()

		expect(bySlot(container, 'grid-edit-number-input')).toBeInTheDocument()

		// The entry flows through the controllable set, so a bound consumer hears it.
		expect(onRowsChange).toHaveBeenCalledWith(new Set([1]))
	})

	it.each(['row', 'cell'] as const)(
		'drops the focus of an entry that a controlled rows binding declines, under %s scope',
		(scope) => {
			function Harness() {
				const [editing, setEditing] = useState<Set<string | number>>(new Set())

				return (
					<>
						<button type="button" onClick={() => setEditing(new Set([1]))}>
							open-1
						</button>
						<Grid
							columns={sessionColumns}
							rows={sessionRows}
							getKey={(row) => row.id}
							// A binding that declines every entry the grid asks for.
							editable={{ session: 'managed', scope, rows: editing, onCommit: vi.fn() }}
						/>
					</>
				)
			}

			const view = renderUI(<Harness />)

			const grid = view.getByRole('grid')

			fireEvent.focus(grid)

			// F2 enters the cursor's cell. It moves no cursor, so the grid renders
			// again only if the entry itself makes it.
			fireEvent.keyDown(grid, { key: 'F2' })

			expect(editorsIn(view.container)).toHaveLength(0)

			// The consumer opens the row later, for its own reason. The declined entry
			// must not take focus now.
			fireEvent.click(view.getByRole('button', { name: 'open-1' }))

			expect(editorsIn(view.container)).not.toHaveLength(0)

			for (const editor of editorsIn(view.container)) expect(editor).not.toHaveFocus()
		},
	)

	it('ignores a double-click on a readOnly column', () => {
		const { container, cell } = renderSessionGrid({
			cols: [
				{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
				{
					id: 'count',
					title: 'Count',
					field: 'count',
					cell: (row) => String(row.count),
					readOnly: true,
				},
			],
		})

		fireEvent.doubleClick(cell('count'))

		expect(bySlot(container, 'grid-edit-input')).toBeNull()
	})

	// The browser selects a word on the second press of a double click. The
	// editor replaces the text after the press, so the selection must not start.
	it('keeps the default of only the second press of a double click on an editable cell', () => {
		const { cell } = renderSessionGrid({
			cols: [
				{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
				{
					id: 'count',
					title: 'Count',
					field: 'count',
					cell: (row) => String(row.count),
					readOnly: true,
				},
			],
		})

		// `fireEvent` returns false for an event whose default was prevented.
		expect(fireEvent.mouseDown(cell('name'), { detail: 1 })).toBe(true)

		expect(fireEvent.mouseDown(cell('name'), { detail: 2 })).toBe(false)

		// A cell that does not open keeps its text selection.
		expect(fireEvent.mouseDown(cell('count'), { detail: 2 })).toBe(true)
	})

	it('saves the row as one batch on Enter and returns focus to the grid', () => {
		const { container, cell, onCommit, getByRole } = renderSessionGrid()

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		// The editors close and the keyboard lands back on the grid's tab stop.
		expect(bySlot(container, 'grid-edit-input')).toBeNull()

		expect(getByRole('grid')).toHaveFocus()
	})

	it("abandons the row's staged edits on Escape without emitting", () => {
		const { container, cell, onCommit } = renderSessionGrid()

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Discarded' } })

		fireEvent.keyDown(input, { key: 'Escape' })

		expect(bySlot(container, 'grid-edit-input')).toBeNull()

		expect(onCommit).not.toHaveBeenCalled()

		// The drafts are dropped, not held: re-entering shows the row's value.
		fireEvent.doubleClick(cell('name'))

		expect(getSlot<HTMLInputElement>(container, 'grid-edit-input').value).toBe('Alice')
	})

	it("discards a number editor's value on Escape, past the stage its exit blur takes", () => {
		const { container, cell, onCommit } = renderSessionGrid()

		fireEvent.doubleClick(cell('count'))

		const number = getSlot<HTMLInputElement>(container, 'grid-edit-number-input')

		fireEvent.change(number, { target: { value: '42' } })

		fireEvent.keyDown(number, { key: 'Escape' })

		// The exit reseats focus on the grid, and `NumberInput` commits its typed
		// text on that blur; the discard has to outlast that last stage.
		expect(onCommit).not.toHaveBeenCalled()
	})

	it('commits a typed fraction from the number editor as typed, past its blur', () => {
		const { container, cell, onCommit } = renderSessionGrid()

		fireEvent.doubleClick(cell('count'))

		const number = getSlot<HTMLInputElement>(container, 'grid-edit-number-input')

		fireEvent.change(number, { target: { value: '19.99' } })

		fireEvent.blur(number)

		fireEvent.keyDown(number, { key: 'Enter' })

		// The step drives only the steppers, so the blur does not round 19.99 to 20.
		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'count', value: 19.99 }])
	})

	it('drops an untouched fraction in the number editor as unchanged, past its blur', () => {
		const { container, cell, onCommit } = renderSessionGrid({
			rows: [{ id: 1, name: 'Alice', count: 2.5, done: false }],
		})

		fireEvent.doubleClick(cell('count'))

		const number = getSlot<HTMLInputElement>(container, 'grid-edit-number-input')

		fireEvent.blur(number)

		fireEvent.keyDown(number, { key: 'Enter' })

		// A blur that rounds 2.5 to 3 stages a change that the user did not make.
		expect(onCommit).not.toHaveBeenCalled()
	})

	it("enters edit mode from the keyboard: Enter on the cursor's active cell", () => {
		const { container, getByRole } = renderSessionGrid()

		const grid = getByRole('grid')

		// Tab into the grid seeds the cursor on the first cell; Enter begins the edit.
		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()
	})

	it('abandons the session on Escape from any editor, not just the inferred inputs', () => {
		const { container, cell, onCommit } = renderSessionGrid({
			cols: [
				{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
				{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
			],
		})

		fireEvent.doubleClick(cell('name'))

		// Escape from the (closed) boolean listbox abandons like from a text input:
		// the editing cell's host owns the key, not each editor.
		fireEvent.keyDown(getSlot(container, 'grid-edit-boolean-input'), {
			key: 'Escape',
		})

		expect(bySlot(container, 'grid-edit-input')).toBeNull()

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('abandons the session on Escape from anywhere in the grid, not only the editor', () => {
		const { container, cell, getByRole, onCommit } = renderSessionGrid()

		fireEvent.doubleClick(cell('name'))

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Discarded' },
		})

		// Focus can leave the editor while its session runs: a Tab out and back, a
		// header control, a click on a row that is not editing. Escape has to reach
		// the session from there too, or it reads as dead while a draft stands.
		const grid = getByRole('grid')

		grid.focus()

		fireEvent.keyDown(grid, { key: 'Escape' })

		expect(bySlot(container, 'grid-edit-input')).toBeNull()

		expect(onCommit).not.toHaveBeenCalled()
	})

	it("saves the row on Enter from an editCell slot's own input", () => {
		const { container, cell, onCommit } = renderSessionGrid({
			cols: [
				{
					id: 'name',
					title: 'Name',
					field: 'name',
					cell: (row) => row.name,
					editCell: ({ value, onValueChange }) => (
						<input
							data-slot="custom-edit"
							value={String(value ?? '')}
							onChange={(event) => onValueChange(event.target.value)}
						/>
					),
				},
			],
		})

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(container, 'custom-edit')

		fireEvent.change(input, { target: { value: 'Slotted' } })

		// Enter lives on the table's key surface, as Escape does, so a slot inherits
		// it with no wiring and no call to `ctx.commit`.
		fireEvent.keyDown(input, { key: 'Enter' })

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Slotted' },
		])
	})

	it('leaves Enter to a button inside an editor, such as the listbox trigger', () => {
		const { container, cell, onCommit } = renderSessionGrid({
			cols: [
				{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
				{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
			],
		})

		fireEvent.doubleClick(cell('name'))

		fireEvent.keyDown(getSlot(container, 'listbox-button'), { key: 'Enter' })

		// A button activates on its own Enter; the listbox opens on it. Saving here
		// would take the one key the listbox has to open with.
		expect(bySlot(container, 'grid-edit-boolean-input')).toBeInTheDocument()

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('defers Escape to an open floating surface inside the cell', () => {
		const { container, cell } = renderSessionGrid({
			cols: [
				{
					id: 'name',
					title: 'Name',
					field: 'name',
					cell: (row) => row.name,
					editCell: () => (
						<button type="button" data-slot="open-disclosure" aria-expanded="true">
							open
						</button>
					),
				},
			],
		})

		fireEvent.doubleClick(cell('name'))

		// The press belongs to the open surface (its document-level escape layer
		// closes it after this handler) so the session stays alive.
		fireEvent.keyDown(getSlot(container, 'open-disclosure'), { key: 'Escape' })

		expect(bySlot(container, 'open-disclosure')).toBeInTheDocument()
	})
})

/**
 * Cell-scoped sessions (`editable.scope: 'cell'`): a grid-owned session edits the
 * entered cell alone rather than its whole row. Moving to another cell commits
 * the one it leaves, so each `onCommit` carries a single change. Escape discards
 * only the cell the session sits on. The editable-row set and the batch
 * sink stay the model, so a consumer binding reads the same as under row scope.
 */
describe("Grid cell-scoped editing (scope: 'cell')", () => {
	const renderCellGrid = (editable: Partial<GridEditableOptions> = {}) =>
		renderSessionGrid({ editable: { scope: 'cell', ...editable } })

	it('mounts an editor in the entered cell alone, leaving the row it sits in reading', () => {
		const { container, cell } = renderCellGrid()

		fireEvent.doubleClick(cell('name'))

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()

		// The sibling cell of the same row keeps its display content: the one
		// difference from row scope, which mounts both editors at once.
		expect(bySlot(container, 'grid-edit-number-input')).toBeNull()
	})

	it('saves the entered cell on Enter, leaving its sibling unstaged and uncommitted', async () => {
		const { container, cell, onCommit, getByRole } = renderCellGrid()

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		// The sibling cell has no editor to stage through, which is what makes this
		// batch one change. Under row scope it would have one, so a `scope` that
		// went unread could not pass here.
		expect(bySlot(container, 'grid-edit-number-input')).toBeNull()

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		// Enter commits and moves down, so the session re-enters the same column
		// one row below rather than handing focus back to the grid.
		expect(getByRole('grid')).toHaveActiveDescendant(cell('name', 1))

		await expectAnnouncement('Name updated for row 1')
	})

	it('commits the editors a narrowing closes together, in one batch', () => {
		const { container, cell, onCommit } = renderCellGrid({ defaultRows: new Set([1]) })

		// The row opened row-shaped, so both cells staged before any session ran.
		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-number-input'), {
			target: { value: '9' },
		})

		fireEvent.doubleClick(cell('name'))

		// Narrowing closes the count editor, so its value commits with the batch
		// rather than one change at a time. The docs promise the batch, not its
		// first entry.
		expect(onCommit).toHaveBeenCalledExactlyOnceWith([{ rowKey: 1, columnId: 'count', value: 9 }])
	})

	it('commits the cell it leaves when the session moves along the row', () => {
		const { container, cell, onCommit, onRowsChange } = renderCellGrid()

		fireEvent.doubleClick(cell('name'))

		expect(onRowsChange).toHaveBeenCalledTimes(1)

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		// The row never leaves the set, so the cell's own departure is what commits
		// it. That is the property keeping a cell-scoped batch one change long.
		fireEvent.doubleClick(cell('count'))

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		// The set already holds the row, and the controllable emits on every write,
		// equal or not. Writing it again would report a transition that never
		// happened, and re-render a controlled consumer for nothing.
		expect(onRowsChange).toHaveBeenCalledTimes(1)

		expect(bySlot(container, 'grid-edit-input')).toBeNull()

		expect(bySlot(container, 'grid-edit-number-input')).toHaveFocus()
	})

	it('re-renders only the cell a move along the row leaves, not the window', () => {
		const display = vi.fn((row: SessionRow, col: 'name' | 'count') => String(row[col]))

		const { cell } = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: [
				{ id: 'name', title: 'Name', field: 'name', cell: (row) => display(row, 'name') },
				{ id: 'count', title: 'Count', field: 'count', cell: (row) => display(row, 'count') },
			],
		})

		fireEvent.doubleClick(cell('name'))

		display.mockClear()

		fireEvent.doubleClick(cell('count'))

		// The cell the session left reads again, and the one it entered renders
		// its display once, under its editor, to hold the height of the cell.
		// Every other cell keeps its render: the session's cell rides a store each
		// cell subscribes to, not the context the whole window reads. Under the
		// React Compiler, the cell that the session left can reuse the display it
		// rendered before the edit. So the check allows at most one call from
		// each of the two cells, and none from another.
		expectTwoCellRenders(display.mock.calls)

		expect(cell('name')).toHaveTextContent('Alice')

		expect(cell('name').querySelector('input')).toBeNull()
	})

	it('holds one row in the set, committing the row the session leaves', () => {
		const { container, cell, onCommit, onRowsChange } = renderCellGrid()

		fireEvent.doubleClick(cell('name'))

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		fireEvent.doubleClick(cell('name', 1))

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])

		// The first row leaves as the second enters, so the binding never carries a
		// row whose cells no longer edit.
		expect(onRowsChange).toHaveBeenLastCalledWith(new Set([2]))
	})

	it('abandons the active cell on Escape, keeping the cells committed before it', () => {
		const { container, cell, onCommit } = renderCellGrid()

		fireEvent.doubleClick(cell('name'))

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		fireEvent.doubleClick(cell('count'))

		const number = getSlot<HTMLInputElement>(container, 'grid-edit-number-input')

		fireEvent.change(number, { target: { value: '99' } })

		fireEvent.keyDown(number, { key: 'Escape' })

		// The name cell committed when the session left it; only the count cell
		// (the one Escape was pressed in) is discarded.
		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(bySlot(container, 'grid-edit-number-input')).toBeNull()
	})

	it("enters one cell from the keyboard: Enter on the cursor's active cell", () => {
		const { container, getByRole } = renderCellGrid()

		const grid = getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()

		expect(bySlot(container, 'grid-edit-number-input')).toBeNull()
	})

	it('narrows a row the consumer opened, rather than declining the entry', () => {
		const { container, cell } = renderSessionGrid({
			editable: { scope: 'cell', rows: new Set([1]) },
		})

		// The consumer's own binding opens the row, so its cells all mount: the
		// row-shaped state a session has not narrowed yet.
		expect(bySlot(container, 'grid-edit-number-input')).toBeInTheDocument()

		fireEvent.doubleClick(cell('name'))

		// Entering is not a no-op just because that row already edits: no session
		// held this cell, so the double-click starts one and narrows to it.
		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()

		expect(bySlot(container, 'grid-edit-number-input')).toBeNull()
	})

	it('narrows its own row only, leaving a consumer-opened sibling whole', () => {
		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			return (
				<>
					<button type="button" onClick={() => setEditing((prev) => new Set(prev).add(2))}>
						edit-2
					</button>
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							rows: editing,
							onRowsChange: setEditing,
							onCommit: vi.fn(),
						}}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.doubleClick(
			view.container.querySelectorAll('td[data-grid-col="name"]')[0] as HTMLElement,
		)

		expect(editorsIn(view.container)).toHaveLength(1)

		fireEvent.click(view.getByRole('button', { name: 'edit-2' }))

		// The session holds row 1 and narrows that row alone. Row 2 came from the
		// consumer's binding, which names rows and never cells, so it opens whole.
		expect(editorsIn(view.container)).toHaveLength(3)
	})

	it('widens the narrowed row when scope leaves cell mid-session', () => {
		function Harness() {
			const [scope, setScope] = useState<'row' | 'cell'>('cell')

			return (
				<>
					<button type="button" onClick={() => setScope('row')}>
						widen
					</button>
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{ session: 'managed', scope, onCommit: vi.fn() }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.doubleClick(
			view.container.querySelectorAll('td[data-grid-col="name"]')[0] as HTMLElement,
		)

		expect(editorsIn(view.container)).toHaveLength(1)

		fireEvent.click(view.getByRole('button', { name: 'widen' }))

		// The coord was written under a scope that no longer holds, so it strands
		// with the config. Outliving it would pin the row at one cell.
		expect(editorsIn(view.container)).toHaveLength(2)
	})

	it('hands back a row it borrowed, and closes one it acquired', () => {
		// Row 1 was the consumer's before any session touched it. Narrowing borrows
		// it; moving to row 2 gives it back row-shaped rather than closing it.
		const borrowed = renderCellGrid({ defaultRows: new Set([1]) })

		fireEvent.doubleClick(borrowed.cell('name', 0))

		fireEvent.doubleClick(borrowed.cell('name', 1))

		expect(allBySlot(borrowed.container, 'grid-edit-input')).toHaveLength(2)

		borrowed.unmount()

		// A row the session put in the set itself is the session's to close.
		const acquired = renderCellGrid()

		fireEvent.doubleClick(acquired.cell('name', 0))

		fireEvent.doubleClick(acquired.cell('name', 1))

		expect(allBySlot(acquired.container, 'grid-edit-input')).toHaveLength(1)
	})

	describe('in a row that the consumer opened', () => {
		/** A cell-scoped grid that applies each write, with row 1 opened by the consumer. */
		function renderKept(
			editable: Partial<GridEditableOptions> = {},
			{ controlled = false, cols = sessionColumns } = {},
		) {
			const onRowsChange = vi.fn()

			const onCommit = vi.fn()

			function Harness() {
				const [data, setData] = useState(sessionRows)

				const [open, setOpen] = useState<Set<string | number>>(new Set([1]))

				const [cell, setCell] = useState<GridCellRef | null>(null)

				return (
					<Grid
						columns={cols}
						rows={data}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							rows: open,
							onRowsChange: (next) => {
								onRowsChange(next)

								setOpen(next)
							},
							onCommit: (changes) => {
								onCommit(changes)

								const [change] = changes

								setData((prev) =>
									prev.map((row) =>
										row.id === change?.rowKey ? { ...row, [change.columnId]: change.value } : row,
									),
								)
							},
							...(controlled ? { cell, onCellChange: setCell } : {}),
							...editable,
						}}
					/>
				)
			}

			const view = renderUI(<Harness />)

			const cell = (col: string, row = 0) =>
				present(
					view.container.querySelectorAll<HTMLElement>(`td[data-grid-col="${col}"]`)[row],
					col,
				)

			const input = (col: string, row = 0) =>
				present(cell(col, row).querySelector('input'), `the ${col} input`)

			return { ...view, onRowsChange, onCommit, cell, input }
		}

		const bindings = [
			['an uncontrolled cell', false],
			['a controlled cell', true],
		] as const

		describe.each(bindings)('with %s', (_, controlled) => {
			it('keeps the row open and drops the draft of the held cell on Escape', () => {
				const view = renderKept({}, { controlled })

				fireEvent.doubleClick(view.cell('name'))

				expect(editorsIn(view.container)).toHaveLength(1)

				fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

				fireEvent.keyDown(view.input('name'), { key: 'Escape' })

				expect(editorsIn(view.container)).toHaveLength(2)

				expect(view.input('name')).toHaveValue('Alice')

				expect(view.getByRole('grid')).toHaveFocus()

				expect(view.cell('name')).toHaveAttribute('data-active')

				expect(view.onRowsChange).not.toHaveBeenCalled()

				expect(view.onCommit).not.toHaveBeenCalled()
			})

			it('keeps the row open and commits the held cell on F2', () => {
				const view = renderKept({}, { controlled })

				fireEvent.doubleClick(view.cell('name'))

				fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

				fireEvent.keyDown(view.input('name'), { key: 'F2' })

				expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
					{ rowKey: 1, columnId: 'name', value: 'Alicia' },
				])

				expect(editorsIn(view.container)).toHaveLength(2)

				expect(view.input('name')).toHaveValue('Alicia')

				expect(view.getByRole('grid')).toHaveFocus()

				expect(view.onRowsChange).not.toHaveBeenCalled()
			})

			it('commits the held cell and enters the cell below on Enter', () => {
				const view = renderKept({}, { controlled })

				fireEvent.doubleClick(view.cell('name'))

				fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

				fireEvent.keyDown(view.input('name'), { key: 'Enter' })

				expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
					{ rowKey: 1, columnId: 'name', value: 'Alicia' },
				])

				expect(view.input('name', 1)).toHaveFocus()

				expect(view.onRowsChange).toHaveBeenCalledExactlyOnceWith(new Set([1, 2]))
			})

			it('commits the held cell when the session moves to another row', () => {
				const view = renderKept({}, { controlled })

				fireEvent.doubleClick(view.cell('name'))

				fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

				fireEvent.doubleClick(view.cell('name', 1))

				expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
					{ rowKey: 1, columnId: 'name', value: 'Alicia' },
				])
			})

			it('ends only the cell of the key while no session holds one', () => {
				const view = renderKept({}, { controlled })

				fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

				fireEvent.change(view.input('count'), { target: { value: '9' } })

				fireEvent.keyDown(view.input('name'), { key: 'Escape' })

				expect(view.input('name')).toHaveValue('Alice')

				expect(view.input('count')).toHaveValue(9)

				fireEvent.keyDown(view.input('count'), { key: 'F2' })

				expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
					{ rowKey: 1, columnId: 'count', value: 9 },
				])

				expect(editorsIn(view.container)).toHaveLength(2)

				expect(view.onRowsChange).not.toHaveBeenCalled()
			})
		})

		it('does nothing on Escape from a control of the row while no session holds a cell', () => {
			const view = renderKept(
				{},
				{
					cols: [
						...sessionColumns,
						{ id: 'more', title: 'More', cell: () => <button type="button">More</button> },
					],
				},
			)

			fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

			fireEvent.keyDown(present(view.cell('more').querySelector('button'), 'the button'), {
				key: 'Escape',
			})

			expect(view.input('name')).toHaveValue('Alicia')

			expect(view.onRowsChange).not.toHaveBeenCalled()
		})

		it.each([
			['save', /^Save/, 'Alicia', 1],
			['discard', /^(Discard|Cancel)/, 'Alice', 0],
		] as const)('keeps the row open on the %s control', (_, name, value, commits) => {
			const view = renderKept()

			fireEvent.doubleClick(view.cell('name'))

			fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

			fireEvent.click(within(view.cell('name')).getByRole('button', { name }))

			expect(view.input('name')).toHaveValue(value)

			expect(view.onCommit).toHaveBeenCalledTimes(commits)

			expect(view.onRowsChange).not.toHaveBeenCalled()
		})

		it('keeps the row open when a slot commits its value', () => {
			const view = renderKept(
				{},
				{
					cols: [
						{
							id: 'name',
							title: 'Name',
							field: 'name',
							cell: (row) => row.name,
							editCell: ({ commit }) => (
								<button type="button" onClick={() => commit('Alicia')}>
									Pick
								</button>
							),
						},
					],
				},
			)

			fireEvent.doubleClick(view.cell('name'))

			fireEvent.click(view.getByRole('button', { name: 'Pick' }))

			expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
				{ rowKey: 1, columnId: 'name', value: 'Alicia' },
			])

			expect(view.onRowsChange).not.toHaveBeenCalled()
		})

		it('shows the value of the row again when the consumer does not apply a commit', () => {
			const view = renderKept({ onCommit: () => {} })

			fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

			fireEvent.keyDown(view.input('name'), { key: 'F2' })

			expect(view.input('name')).toHaveValue('Alice')
		})

		it('ends the held cell when rows declines the row below on Enter', () => {
			const view = renderKept({ rows: new Set([1]), onRowsChange: () => {} }, { controlled: true })

			fireEvent.doubleClick(view.cell('name'))

			fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

			fireEvent.keyDown(view.input('name'), { key: 'Enter' })

			expect(view.onCommit).toHaveBeenCalledOnce()

			expect(editorsIn(view.container)).toHaveLength(2)
		})

		it('commits a cell again after it ended and took a new value', () => {
			const view = renderKept()

			for (const value of ['Alicia', 'Alina']) {
				fireEvent.change(view.input('name'), { target: { value } })

				fireEvent.keyDown(view.input('name'), { key: 'F2' })

				expect(view.onCommit).toHaveBeenLastCalledWith([{ rowKey: 1, columnId: 'name', value }])
			}

			fireEvent.change(view.input('name'), { target: { value: 'Alma' } })

			fireEvent.doubleClick(view.cell('name', 1))

			// The new value is a draft of an open cell, and no key ended it.
			expect(view.onCommit).toHaveBeenCalledTimes(2)
		})

		it('holds a save only for an error of its own cell', () => {
			const view = renderKept(
				{},
				{
					cols: sessionColumns.map((column) =>
						column.id === 'name' ? { ...column, validate: () => 'Enter a name.' } : column,
					),
				},
			)

			fireEvent.change(view.input('name'), { target: { value: 'x' } })

			fireEvent.change(view.input('count'), { target: { value: '9' } })

			fireEvent.keyDown(view.input('count'), { key: 'F2' })

			expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
				{ rowKey: 1, columnId: 'count', value: 9 },
			])

			fireEvent.keyDown(view.input('name'), { key: 'F2' })

			expect(view.onCommit).toHaveBeenCalledOnce()

			expect(view.input('name')).toHaveValue('x')
		})

		it('holds a Tab for an error of another cell, which the move would close', () => {
			const view = renderKept(
				{},
				{
					cols: [
						...sessionColumns.map((column) =>
							column.id === 'name' ? { ...column, validate: () => 'Enter a name.' } : column,
						),
						{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
					],
				},
			)

			fireEvent.change(view.input('name'), { target: { value: 'x' } })

			fireEvent.change(view.input('count'), { target: { value: '9' } })

			fireEvent.keyDown(view.input('count'), { key: 'Tab' })

			expect(view.onCommit).not.toHaveBeenCalled()

			expect(view.input('name')).toHaveValue('x')
		})

		it.each([
			['uncontrolled', false],
			['controlled', true],
		])('goes back to a refused cell on Shift+Tab, with an %s cell', (_, controlled) => {
			const view = renderKept(
				{},
				{
					controlled,
					cols: sessionColumns.map((column) =>
						column.id === 'name' ? { ...column, validate: () => 'Enter a name.' } : column,
					),
				},
			)

			fireEvent.change(view.input('name'), { target: { value: 'x' } })

			fireEvent.change(view.input('count'), { target: { value: '9' } })

			act(() => view.input('count').focus())

			fireEvent.keyDown(view.input('count'), { key: 'Tab', shiftKey: true })

			expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
				expect.objectContaining({ rowKey: 1, columnId: 'count' }),
			])

			expect(view.input('name')).toHaveFocus()

			expect(view.input('name')).toHaveValue('x')
		})

		it.each([
			['Tab in the last cell', 'count', 'name', '9', false],
			['Shift+Tab in the first cell', 'name', 'count', 'Ann', true],
		])('commits on %s with an error in another cell', (_, edited, refused, typed, shiftKey) => {
			const view = renderKept(
				{},
				{
					cols: sessionColumns.map((column) =>
						column.id === refused ? { ...column, validate: () => 'Refused.' } : column,
					),
				},
			)

			fireEvent.change(view.input(refused), { target: { value: '5' } })

			act(() => view.input(edited).focus())

			fireEvent.change(view.input(edited), { target: { value: typed } })

			fireEvent.keyDown(view.input(edited), { key: 'Tab', shiftKey })

			expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
				expect.objectContaining({ rowKey: 1, columnId: edited }),
			])

			expect(view.getByRole('grid')).toHaveFocus()

			expect(view.input(refused)).toHaveValue(refused === 'count' ? 5 : '5')
		})

		it.each([
			['null', null],
			['a cell that is not editable', { rowKey: 1, columnId: 'gone' }],
		])('commits the held cell and keeps the row open when the consumer sets %s', (_, next) => {
			vi.spyOn(console, 'warn').mockImplementation(() => {})

			let setCell: (cell: GridCellRef | null) => void = () => {}

			const onCommit = vi.fn()

			const onRowsChange = vi.fn()

			function Harness() {
				const [cell, set] = useState<GridCellRef | null>({ rowKey: 1, columnId: 'name' })

				setCell = set

				return (
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							rows: new Set([1]),
							onRowsChange,
							cell,
							onCellChange: set,
							onCommit,
						}}
					/>
				)
			}

			const view = renderUI(<Harness />)

			fireEvent.change(getSlot(view.container, 'grid-edit-input'), { target: { value: 'Alicia' } })

			act(() => setCell(next))

			expect(onCommit).toHaveBeenCalledExactlyOnceWith([
				{ rowKey: 1, columnId: 'name', value: 'Alicia' },
			])

			expect(editorsIn(view.container)).toHaveLength(2)

			expect(onRowsChange).not.toHaveBeenCalled()
		})

		it.each(['leaveGrid', 'leaveEditor'] as const)(
			'commits each draft of the row and keeps it open when focus leaves with no held cell, under %s',
			(commitOn) => {
				const view = renderKept({ commitOn })

				fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

				fireEvent.change(view.input('count'), { target: { value: '9' } })

				act(() => view.input('count').focus())

				act(() => view.input('count').blur())

				expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
					{ rowKey: 1, columnId: 'name', value: 'Alicia' },
					{ rowKey: 1, columnId: 'count', value: 9 },
				])

				expect(editorsIn(view.container)).toHaveLength(2)

				expect(view.onRowsChange).not.toHaveBeenCalled()
			},
		)

		it.each(['F2', 'Escape'])('keeps the row open when focus leaves the grid after %s', (key) => {
			const view = renderKept({ commitOn: 'leaveGrid' })

			fireEvent.doubleClick(view.cell('name'))

			fireEvent.keyDown(view.input('name'), { key })

			const grid = view.getByRole('grid')

			expect(grid).toHaveFocus()

			act(() => grid.blur())

			expect(view.onRowsChange).not.toHaveBeenCalled()
		})

		it('keeps the row open when focus leaves the held cell', () => {
			const view = renderKept({ commitOn: 'leaveGrid' })

			fireEvent.doubleClick(view.cell('name'))

			fireEvent.change(view.input('name'), { target: { value: 'Alicia' } })

			act(() => view.input('name').blur())

			expect(view.onCommit).toHaveBeenCalledOnce()

			expect(editorsIn(view.container)).toHaveLength(2)

			expect(view.onRowsChange).not.toHaveBeenCalled()
		})
	})

	it('still releases an acquired row after the session moved within it', () => {
		const { cell, onRowsChange } = renderCellGrid()

		fireEvent.doubleClick(cell('name', 0))

		// A move inside the held row must not relearn how the row was come by: the
		// set already holds it, because this session put it there.
		fireEvent.doubleClick(cell('count', 0))

		fireEvent.doubleClick(cell('name', 1))

		expect(onRowsChange).toHaveBeenLastCalledWith(new Set([2]))
	})

	it('does not revive a session the consumer ended from under it', () => {
		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			return (
				<>
					<button type="button" onClick={() => setEditing(new Set())}>
						withdraw
					</button>
					<button type="button" onClick={() => setEditing(new Set([1]))}>
						re-add
					</button>
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							rows: editing,
							onRowsChange: setEditing,
							onCommit: vi.fn(),
						}}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.doubleClick(
			present(view.container.querySelector('td[data-grid-col="name"]'), 'td[data-grid-col="name"]'),
		)

		expect(bySlot(view.container, 'grid-edit-input')).toBeInTheDocument()

		fireEvent.click(view.getByRole('button', { name: 'withdraw' }))

		fireEvent.click(view.getByRole('button', { name: 're-add' }))

		// Nobody entered a cell this time, so the re-added row is a plain
		// consumer-driven edit and every editable cell mounts. A session coord kept
		// past its row would revive here and open one cell instead.
		expect([
			...allBySlot(view.container, 'grid-edit-input'),
			...allBySlot(view.container, 'grid-edit-number-input'),
		]).toHaveLength(2)
	})

	it('keeps a row that the consumer opened again after it closed the row of a session', () => {
		const onRowsChange = vi.fn()

		let setOpen: (rows: Set<string | number>) => void = () => {}

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			setOpen = setEditing

			return (
				<Grid
					columns={sessionColumns}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{
						session: 'managed',
						scope: 'cell',
						rows: editing,
						onRowsChange: (next) => {
							onRowsChange(next)

							setEditing(next)
						},
						onCommit: vi.fn(),
					}}
				/>
			)
		}

		const view = renderUI(<Harness />)

		const names = view.container.querySelectorAll<HTMLElement>('td[data-grid-col="name"]')

		fireEvent.doubleClick(present(names[0], 'the first name cell'))

		act(() => setOpen(new Set()))

		act(() => setOpen(new Set([1])))

		fireEvent.doubleClick(present(names[1], 'the second name cell'))

		expect(onRowsChange).toHaveBeenLastCalledWith(new Set([1, 2]))
	})

	it('keeps the held cell when a controlled rows binding declines a move to another row', () => {
		const onCommit = vi.fn()

		const onCellChange = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			return (
				<Grid
					columns={sessionColumns}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{
						session: 'managed',
						scope: 'cell',
						rows: editing,
						// A guard that lets no second row open.
						onRowsChange: (next) => {
							if (!next.has(2)) setEditing(next)
						},
						onCellChange,
						onCommit,
					}}
				/>
			)
		}

		const view = renderUI(<Harness />)

		const names = view.container.querySelectorAll<HTMLElement>('td[data-grid-col="name"]')

		fireEvent.doubleClick(present(names[0], 'the first name cell'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.doubleClick(present(names[1], 'the second name cell'))

		// The move changed nothing: the held cell keeps its editor and its draft,
		// and its row stays narrowed to it.
		expect(editorsIn(view.container)).toEqual([input])

		expect(input.value).toBe('Alicia')

		expect(onCommit).not.toHaveBeenCalled()

		// The grid reported the move before the rows write, so it reports the
		// return to the held cell.
		expect(onCellChange).toHaveBeenLastCalledWith({ rowKey: 1, columnId: 'name' })

		// The session still holds its row, so Escape from the tab stop reaches it.
		fireEvent.keyDown(view.getByRole('grid'), { key: 'Escape' })

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('falls back to the row under a consumer-owned session, which names no cell', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// `scope` narrows a grid-owned session. Under 'manual' the consumer flips a
		// row and the grid never learns a cell, so the row's editors all mount.
		const { container } = renderSessionGrid({
			editable: { session: 'manual', scope: 'cell', rows: new Set([1]) },
		})

		expect(bySlot(container, 'grid-edit-input')).toBeInTheDocument()

		expect(bySlot(container, 'grid-edit-number-input')).toBeInTheDocument()

		// Inert rather than wrong, so it fails silently, which is what the
		// development warning is for.
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("editable.scope: 'cell'"))
	})

	it('marks each cell that cannot enter edit mode as read-only', () => {
		const { cell } = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: [
				...sessionColumns,
				// No field and no slot, so no editor can open here.
				{ id: 'label', title: 'Label', cell: (row) => row.name.toUpperCase() },
				{ id: 'id', title: 'ID', field: 'id', cell: (row) => String(row.id), readOnly: true },
			],
		})

		// A cell-scoped session mounts one editor, so the attribute is how a
		// screen reader user finds the cells that can edit (WCAG 4.1.2).
		expect(cell('label')).toHaveAttribute('aria-readonly', 'true')

		expect(cell('id')).toHaveAttribute('aria-readonly', 'true')

		expect(cell('name')).not.toHaveAttribute('aria-readonly')
	})

	it('keeps the cursor ring on the cell that the session holds', () => {
		const { container, cell, getByRole } = renderCellGrid()

		// A browser sends the press before the double-click, and the press seats
		// the cursor.
		fireEvent.mouseDown(cell('name'))

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		expect(input).toHaveFocus()

		expect(cell('name')).toHaveAttribute('data-active')

		// Under the default `commitOn`, the editor and its draft stay when focus
		// leaves the grid, and the cursor goes.
		const outside = attach(document.createElement('button'), 'prepend')

		act(() => outside.focus())

		expect(input).toBeInTheDocument()

		// Tab back in seats the cursor on the first cell, which is the held one.
		// Its ring is the only mark of the cursor in the grid (WCAG 2.4.7).
		fireEvent.focus(getByRole('grid'), { relatedTarget: outside })

		expect(getByRole('grid')).toHaveActiveDescendant(cell('name'))

		expect(cell('name')).toHaveAttribute('data-active')

		// The ring moves with the session, and the cell it leaves keeps none.
		act(() => input.focus())

		fireEvent.keyDown(input, { key: 'Tab' })

		expect(bySlot(container, 'grid-edit-number-input')).toHaveFocus()

		expect(cell('count')).toHaveAttribute('data-active')

		expect(cell('name')).not.toHaveAttribute('data-active')
	})
})

/**
 * Commit-and-move keys under a grid-owned session: Enter commits and moves down,
 * Tab and Shift+Tab commit and move along the row's editable cells, F2 toggles
 * edit on the cursor's cell, and a printable key on the tab stop enters edit
 * seeded with that character. The keys ride the table's key surface, so the
 * focus moves they cause are asserted here only as far as jsdom shows them.
 */
describe('Grid commit-and-move keys', () => {
	// A read-only column between the two editable ones, so Tab has one to skip.
	const keyColumns: GridColumn<SessionRow>[] = [
		{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
		{ id: 'id', title: 'ID', field: 'id', cell: (row) => String(row.id), readOnly: true },
		{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
	]

	const renderKeysGrid = (editable: Partial<GridEditableOptions> = {}) =>
		renderSessionGrid({ editable: { scope: 'cell', ...editable }, cols: keyColumns })

	/** The cell the cursor sits on, as `aria-activedescendant` names it. */
	const cursorOn = (view: ReturnType<typeof renderKeysGrid>) =>
		view.getByRole('grid').getAttribute('aria-activedescendant')

	it('commits the cell on Enter and enters the same column one row down', () => {
		const view = renderKeysGrid()

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(cursorOn(view)).toBe(view.cell('name', 1).id)

		const next = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		expect(next.value).toBe('Bob')

		expect(next).toHaveFocus()
	})

	it('commits on Enter from the last row and leaves the cursor there', () => {
		const view = renderKeysGrid()

		fireEvent.doubleClick(view.cell('name', 1))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Robert' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 2, columnId: 'name', value: 'Robert' }])

		// There is no row below, so the session ends where it was rather than
		// re-entering the cell it just committed.
		expect(editorsIn(view.container)).toHaveLength(0)

		expect(cursorOn(view)).toBe(view.cell('name', 1).id)

		expect(view.getByRole('grid')).toHaveFocus()
	})

	it('saves the row on Enter under row scope and moves the cursor down without entering', () => {
		const view = renderKeysGrid({ scope: 'row' })

		fireEvent.doubleClick(view.cell('count'))

		const number = getSlot<HTMLInputElement>(view.container, 'grid-edit-number-input')

		fireEvent.change(number, { target: { value: '7' } })

		fireEvent.keyDown(number, { key: 'Enter' })

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'count', value: 7 }])

		// Row scope opens a record, not a column, so the move lands the cursor only.
		expect(editorsIn(view.container)).toHaveLength(0)

		expect(cursorOn(view)).toBe(view.cell('count', 1).id)

		expect(view.getByRole('grid')).toHaveFocus()
	})

	it('commits on Tab and enters the next editable cell, skipping a read-only one', () => {
		const view = renderKeysGrid()

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Tab' })

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(bySlot(view.container, 'grid-edit-number-input')).toHaveFocus()

		expect(cursorOn(view)).toBe(view.cell('count').id)
	})

	// A Tab that wrapped inside the row never left the grid, and Escape, the
	// only other exit, discards the edit (WCAG 2.1.1).
	it('commits on Tab at the edges of the row and returns focus to the grid', () => {
		const view = renderKeysGrid()

		fireEvent.doubleClick(view.cell('count'))

		const number = getSlot<HTMLInputElement>(view.container, 'grid-edit-number-input')

		fireEvent.change(number, { target: { value: '7' } })

		// Tab from the last editable cell commits, as F2 does.
		expect(fireEvent.keyDown(number, { key: 'Tab' })).toBe(false)

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: 7 },
		])

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.getByRole('grid')).toHaveFocus()

		expect(cursorOn(view)).toBe(view.cell('count').id)

		// Shift+Tab from the first editable cell does the same.
		fireEvent.doubleClick(view.cell('name'))

		fireEvent.keyDown(getSlot(view.container, 'grid-edit-input'), { key: 'Tab', shiftKey: true })

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.getByRole('grid')).toHaveFocus()

		expect(cursorOn(view)).toBe(view.cell('name').id)
	})

	describe('Tab through an editCell slot with two controls', () => {
		// The name slot holds two inputs. A disabled button and a button out of the
		// tab order sit between them, and neither is a Tab target.
		const slotColumns: GridColumn<SessionRow>[] = [
			{
				id: 'name',
				title: 'Name',
				field: 'name',
				cell: (row) => row.name,
				editCell: ({ value, onValueChange }) => (
					<span>
						<input
							data-slot="slot-first"
							aria-label="First"
							value={String(value)}
							onChange={(event) => onValueChange(event.target.value)}
						/>
						<button type="button" disabled>
							disabled
						</button>
						<button type="button" tabIndex={-1}>
							untabbable
						</button>
						<input data-slot="slot-last" aria-label="Last" defaultValue="" />
					</span>
				),
			},
			{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
		]

		it.each(['cell', 'row'] as const)(
			'leaves Tab to the next control in the cell under %s scope',
			(scope) => {
				const view = renderSessionGrid({ editable: { scope }, cols: slotColumns })

				fireEvent.doubleClick(view.cell('name'))

				const first = getSlot<HTMLInputElement>(view.container, 'slot-first')

				const last = getSlot<HTMLInputElement>(view.container, 'slot-last')

				fireEvent.change(first, { target: { value: 'Alicia' } })

				// Tab from the first control is the browser's: the session keeps the cell.
				expect(fireEvent.keyDown(first, { key: 'Tab' })).toBe(true)

				expect(bySlot(view.container, 'slot-first')).toBe(first)

				// Shift+Tab from the last control goes back to the first, in the cell.
				expect(fireEvent.keyDown(last, { key: 'Tab', shiftKey: true })).toBe(true)

				expect(view.onCommit).not.toHaveBeenCalled()
			},
		)

		it('commits on Tab from the last control and moves to the next cell', () => {
			const view = renderSessionGrid({ editable: { scope: 'cell' }, cols: slotColumns })

			fireEvent.doubleClick(view.cell('name'))

			const last = getSlot<HTMLInputElement>(view.container, 'slot-last')

			expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false)

			expect(bySlot(view.container, 'grid-edit-number-input')).toHaveFocus()
		})

		it('commits on Shift+Tab from the first control at the start of the row', () => {
			const view = renderSessionGrid({ editable: { scope: 'cell' }, cols: slotColumns })

			fireEvent.doubleClick(view.cell('name'))

			const first = getSlot<HTMLInputElement>(view.container, 'slot-first')

			fireEvent.change(first, { target: { value: 'Alicia' } })

			expect(fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })).toBe(false)

			expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])

			// The name cell is the first editable cell, so the key commits there,
			// and focus goes back to the grid.
			expect(editorsIn(view.container)).toHaveLength(0)

			expect(view.getByRole('grid')).toHaveFocus()
		})

		it('still commits on Tab from the listbox editor, whose settle pair is out of the tab order', () => {
			const view = renderSessionGrid({
				editable: { scope: 'cell' },
				cols: [
					{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
					...sessionColumns,
				],
			})

			fireEvent.doubleClick(view.cell('done'))

			const trigger = present(
				view.container.querySelector<HTMLElement>('td[data-grid-col="done"] button[aria-haspopup]'),
				'the listbox trigger',
			)

			// The entry opens the panel. Under cell scope a close of the panel
			// commits the cell, so the Tab comes from the open panel.
			expect(trigger).toBeExpanded()

			const option = present(
				document.querySelector<HTMLElement>('[role="option"][aria-selected="true"]'),
				'the selected option',
			)

			expect(fireEvent.keyDown(option, { key: 'Tab' })).toBe(false)

			expect(bySlot(view.container, 'grid-edit-input')).toHaveFocus()
		})
	})

	it('commits on Tab where the row has no other editable cell', () => {
		const view = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: [keyColumns[0] as GridColumn<SessionRow>, keyColumns[1] as GridColumn<SessionRow>],
		})

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Tab' })

		// A Tab with nowhere to go would otherwise leave the grid with the draft
		// staged and the editor open behind it.
		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])

		expect(view.getByRole('grid')).toHaveFocus()
	})

	it('leaves Tab to the browser under row scope, and does not commit the row', async () => {
		const user = setupUser()

		const view = renderKeysGrid({ scope: 'row' })

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true)

		await user.tab()

		// The open row is one row of fields, so Tab walks its editors as through a
		// form, and the row commits when it closes, as one batch.
		expect(bySlot(view.container, 'grid-edit-number-input')).toHaveFocus()

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('toggles edit on the cursor cell with F2', () => {
		const view = renderKeysGrid()

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'F2' })

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		expect(input).toHaveFocus()

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'F2' })

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])

		expect(grid).toHaveFocus()

		expect(cursorOn(view)).toBe(view.cell('name').id)
	})

	it('enters edit on a printable key, seeded with that character', () => {
		const view = renderKeysGrid()

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'x' })

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		// The character replaces the value, as a spreadsheet does, and the caret
		// sits after it so the next key extends it.
		expect(input.value).toBe('x')

		expect(input).toHaveFocus()

		expect(input.selectionStart).toBe(1)

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'x' }])
	})

	// With the default explicit commit, the editor stays open when focus goes back to
	// the tab stop. A key there then reaches the open editor.
	it('moves focus into an open editor on Enter, and gives it a printable key', () => {
		const view = renderKeysGrid()

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'Enter' })

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		act(() => grid.focus())

		expect(input).not.toHaveFocus()

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(input).toHaveFocus()

		expect(input.value).toBe('Alice')

		act(() => grid.focus())

		fireEvent.keyDown(grid, { key: 'x' })

		expect(input).toHaveFocus()

		expect(input.value).toBe('x')

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'x' }])
	})

	it('seeds a number cell with a digit and ignores a letter there', () => {
		const view = renderKeysGrid()

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		fireEvent.keyDown(grid, { key: 'q' })

		expect(editorsIn(view.container)).toHaveLength(0)

		fireEvent.keyDown(grid, { key: '4' })

		expect(getSlot<HTMLInputElement>(view.container, 'grid-edit-number-input').value).toBe('4')
	})

	// The Space row replaces the letter, and Space stays with the cursor.
	it.each([
		['a letter with Ctrl', { ctrlKey: true }],
		['a letter with Cmd', { metaKey: true }],
		['a letter with Alt', { altKey: true }],
		['a letter from an input method', { keyCode: 229 }],
		['a letter from a composing input method', { isComposing: true }],
		['Space', { key: ' ' }],
	])('does not seed on %s', (_, modifier) => {
		const view = renderKeysGrid()

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'c', ...modifier })

		expect(editorsIn(view.container)).toHaveLength(0)
	})

	it('does not seed a yes/no cell or an editCell slot, which F2 still opens', () => {
		const view = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: [
				{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
				{
					id: 'name',
					title: 'Name',
					field: 'name',
					cell: (row) => row.name,
					editCell: () => <input data-slot="custom-edit" />,
				},
			],
		})

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'y' })

		expect(bySlot(view.container, 'grid-edit-boolean-input')).toBeNull()

		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		fireEvent.keyDown(grid, { key: 'y' })

		expect(bySlot(view.container, 'custom-edit')).toBeNull()

		fireEvent.keyDown(grid, { key: 'F2' })

		expect(bySlot(view.container, 'custom-edit')).toHaveFocus()
	})

	it('leaves Enter to an input method that composes it', () => {
		const view = renderKeysGrid()

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.keyDown(input, { key: 'Enter', isComposing: true })

		// The Enter confirms the composed text; the session stays where it is.
		expect(bySlot(view.container, 'grid-edit-input')).toBe(input)

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('leaves Tab and Enter to an open floating surface in the cell', () => {
		const view = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: [
				{
					id: 'name',
					title: 'Name',
					field: 'name',
					cell: (row) => row.name,
					editCell: () => <input data-slot="open-combobox" role="combobox" aria-expanded="true" />,
				},
				keyColumns[2] as GridColumn<SessionRow>,
			],
		})

		fireEvent.doubleClick(view.cell('name'))

		const surface = getSlot(view.container, 'open-combobox')

		fireEvent.keyDown(surface, { key: 'Tab' })

		fireEvent.keyDown(surface, { key: 'Enter' })

		// Both presses belong to the open panel, which picks or closes with them.
		expect(bySlot(view.container, 'open-combobox')).toBeInTheDocument()

		expect(bySlot(view.container, 'grid-edit-number-input')).toBeNull()
	})

	it('keeps the commit and lands the cursor when a binding declines the entry below', () => {
		const onCommit = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			return (
				<Grid
					columns={keyColumns}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{
						session: 'managed',
						scope: 'cell',
						rows: editing,
						// A guard that lets rows close but lets no second row open.
						onRowsChange: (next) => {
							if (!next.has(2)) setEditing(next)
						},
						onCommit,
					}}
				/>
			)
		}

		const view = renderUI(<Harness />)

		fireEvent.doubleClick(
			view.container.querySelectorAll('td[data-grid-col="name"]')[0] as HTMLElement,
		)

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Alicia' }])

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.getByRole('grid')).toHaveFocus()
	})

	it('stays inert under a consumer-owned session', () => {
		const view = renderKeysGrid({ session: 'manual', scope: 'row' })

		const grid = view.getByRole('grid')

		fireEvent.focus(grid)

		fireEvent.keyDown(grid, { key: 'F2' })

		fireEvent.keyDown(grid, { key: 'x' })

		expect(editorsIn(view.container)).toHaveLength(0)
	})
})

/**
 * The active-cell binding of a cell-scoped session: `cell`,
 * `defaultCell`, and `onCellChange`. A controlled binding decides
 * each move; the grid enters a cell the consumer names, and reports each cell it
 * enters. `rows` keeps its meaning beside it.
 */
describe('Grid active-cell binding', () => {
	const keyColumns: GridColumn<SessionRow>[] = [
		{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
		{ id: 'id', title: 'ID', field: 'id', cell: (row) => String(row.id), readOnly: true },
		{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
	]

	type Cell = GridCellRef | null

	/**
	 * A grid whose active cell is controlled. `accept` decides whether the
	 * harness applies a move the grid asks for; each button sets the cell from
	 * outside. `rows` stays uncontrolled unless `controlRows` binds it.
	 */
	function renderControlled({
		accept = () => true,
		initial = null,
		acceptRows,
	}: {
		accept?: (cell: Cell) => boolean
		initial?: Cell
		acceptRows?: (rows: Set<string | number>) => boolean
	} = {}) {
		const onCommit = vi.fn()

		const onRowsChange = vi.fn()

		const onCellChange = vi.fn()

		function Harness() {
			const [active, setActive] = useState<Cell>(initial)

			const [rows, setRows] = useState<Set<string | number>>(new Set())

			const rowsBinding = acceptRows
				? {
						rows,
						onRowsChange: (next: Set<string | number>) => {
							onRowsChange(next)

							if (acceptRows(next)) setRows(next)
						},
					}
				: { onRowsChange }

			return (
				<>
					<button type="button" onClick={() => setActive({ rowKey: 2, columnId: 'name' })}>
						row-2-name
					</button>
					<button type="button" onClick={() => setActive({ rowKey: 1, columnId: 'count' })}>
						row-1-count
					</button>
					<button type="button" onClick={() => setActive({ rowKey: 1, columnId: 'id' })}>
						row-1-id
					</button>
					<button type="button" onClick={() => setActive({ rowKey: 99, columnId: 'name' })}>
						row-99-name
					</button>
					<button type="button" onClick={() => setActive(null)}>
						clear
					</button>
					<Grid
						columns={keyColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							onCommit,
							...rowsBinding,
							cell: active,
							onCellChange: (next) => {
								onCellChange(next)

								if (accept(next)) setActive(next)
							},
						}}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		return {
			...view,
			onCommit,
			onRowsChange,
			onCellChange,
			press: (name: string) => fireEvent.click(view.getByRole('button', { name })),
			cell: (col: string, rowIndex = 0) =>
				view.container.querySelectorAll<HTMLElement>(`td[data-grid-col="${col}"]`)[
					rowIndex
				] as HTMLElement,
		}
	}

	it('keeps the held cell open and uncommitted when a controlled binding declines a move', () => {
		const view = renderControlled({ accept: (cell) => cell?.columnId !== 'count' })

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.doubleClick(view.cell('count'))

		expect(view.onCellChange).toHaveBeenLastCalledWith({ rowKey: 1, columnId: 'count' })

		// The binding kept the name cell, so its editor stays mounted with the
		// typed value, and nothing commits.
		expect(bySlot(view.container, 'grid-edit-input')).toBe(input)

		expect(input.value).toBe('Alicia')

		expect(bySlot(view.container, 'grid-edit-number-input')).toBeNull()

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('keeps the held row open when a controlled binding declines a move to another row', () => {
		const view = renderControlled({ accept: (cell) => cell?.rowKey !== 2 })

		fireEvent.doubleClick(view.cell('name'))

		expect(view.onRowsChange).toHaveBeenCalledTimes(1)

		fireEvent.doubleClick(view.cell('name', 1))

		// The rows write waits for the active cell. A declined move writes neither.
		expect(view.onRowsChange).toHaveBeenCalledTimes(1)

		expect(editorsIn(view.container)).toHaveLength(1)

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('enters a cell set from outside, committing the held cell and opening the new row', () => {
		const view = renderControlled()

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		view.press('row-2-name')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(view.onRowsChange).toHaveBeenLastCalledWith(new Set([2]))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		expect(input.value).toBe('Bob')

		expect(editorsIn(view.container)).toHaveLength(1)

		// The consumer set the cell, so the grid does not report it back.
		expect(view.onCellChange).toHaveBeenCalledTimes(1)
	})

	it('writes no rows for a cell set from outside in the row the session holds', () => {
		const view = renderControlled()

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		view.press('row-1-count')

		expect(view.onRowsChange).toHaveBeenCalledTimes(1)

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(bySlot(view.container, 'grid-edit-input')).toBeNull()

		expect(bySlot(view.container, 'grid-edit-number-input')).toBeInTheDocument()
	})

	it('ends the session and commits the held cell when the binding clears to null', () => {
		const view = renderControlled()

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.change(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), {
			target: { value: 'Alicia' },
		})

		view.press('clear')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.onRowsChange).toHaveBeenLastCalledWith(new Set())
	})

	it('reports Tab and Enter moves in order, and a controlled binding follows them', () => {
		const view = renderControlled()

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.keyDown(getSlot(view.container, 'grid-edit-input'), { key: 'Tab' })

		const number = getSlot<HTMLInputElement>(view.container, 'grid-edit-number-input')

		expect(number).toHaveFocus()

		fireEvent.change(number, { target: { value: '9' } })

		fireEvent.keyDown(number, { key: 'Enter' })

		// Enter is an exit and an entry, so it reports both.
		expect(view.onCellChange.mock.calls).toEqual([
			[{ rowKey: 1, columnId: 'name' }],
			[{ rowKey: 1, columnId: 'count' }],
			[null],
			[{ rowKey: 2, columnId: 'count' }],
		])

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: 9 },
		])

		const next = getSlot<HTMLInputElement>(view.container, 'grid-edit-number-input')

		expect(next.value).toBe('5')

		expect(next).toHaveFocus()

		expect(view.onRowsChange).toHaveBeenLastCalledWith(new Set([2]))
	})

	it('reports the active cell before the rows write that opens its row', () => {
		const log: string[] = []

		renderSessionGrid({
			editable: {
				scope: 'cell',
				onRowsChange: () => log.push('rows'),
				onCellChange: () => log.push('cell'),
			},
		})

		fireEvent.doubleClick(
			present(document.querySelector('td[data-grid-col="name"]'), 'td[data-grid-col="name"]'),
		)

		expect(log).toEqual(['cell', 'rows'])
	})

	it('reports each cell an uncontrolled session enters and leaves', () => {
		const onCellChange = vi.fn()

		const view = renderSessionGrid({ editable: { scope: 'cell', onCellChange } })

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.doubleClick(view.cell('count'))

		fireEvent.keyDown(getSlot(view.container, 'grid-edit-number-input'), { key: 'Escape' })

		expect(onCellChange.mock.calls).toEqual([
			[{ rowKey: 1, columnId: 'name' }],
			[{ rowKey: 1, columnId: 'count' }],
			[null],
		])
	})

	it('opens a default active cell on mount, reporting nothing', () => {
		const onCellChange = vi.fn()

		const view = renderSessionGrid({
			editable: {
				scope: 'cell',
				defaultCell: { rowKey: 2, columnId: 'name' },
				onCellChange,
			},
		})

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		expect(input.value).toBe('Bob')

		expect(editorsIn(view.container)).toHaveLength(1)

		expect(input).not.toHaveFocus()

		expect(view.onRowsChange).not.toHaveBeenCalled()

		expect(onCellChange).not.toHaveBeenCalled()
	})

	it.each(['defaultCell', 'cell'] as const)(
		'opens the cell of a number column id that `%s` holds as text, and commits the declared id',
		(prop) => {
			const onCommit = vi.fn()

			const ui = (cell: Cell) => (
				<Grid
					columns={sessionColumns.map((column, index) => ({ ...column, id: index }))}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{ session: 'managed', scope: 'cell', [prop]: cell, onCommit }}
				/>
			)

			const view = renderUI(ui({ rowKey: 2, columnId: '0' }))

			const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

			expect(input.value).toBe('Bob')

			fireEvent.change(input, { target: { value: 'Bobby' } })

			// An uncontrolled session ends on Enter, and a controlled one on `null`.
			if (prop === 'cell') view.rerender(ui(null))
			else fireEvent.keyDown(input, { key: 'Enter' })

			expect(onCommit).toHaveBeenCalledExactlyOnceWith([{ rowKey: 2, columnId: 0, value: 'Bobby' }])
		},
	)

	it('keeps a row that a controlled rows opens for the default cell when the session leaves it', () => {
		const onRowsChange = vi.fn()

		const ui = (rows: Set<string | number>) => (
			<Grid
				columns={sessionColumns}
				rows={sessionRows}
				getKey={(row) => row.id}
				editable={{
					session: 'managed',
					scope: 'cell',
					defaultCell: { rowKey: 1, columnId: 'name' },
					rows,
					onRowsChange,
					onCommit: () => {},
				}}
			/>
		)

		// The controlled set lacks the row, so the default cell stays closed.
		const view = renderUI(ui(new Set()))

		expect(editorsIn(view.container)).toHaveLength(0)

		// The consumer opens the row.
		view.rerender(ui(new Set([1])))

		// An entry into the other row leaves the consumer's row open.
		fireEvent.doubleClick(
			view.container.querySelectorAll<HTMLElement>('td[data-grid-col="name"]')[1] as HTMLElement,
		)

		expect(onRowsChange).toHaveBeenLastCalledWith(new Set([1, 2]))
	})

	it('warns once and stays inert outside a cell-scoped grid-owned session', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const onCellChange = vi.fn()

		const view = renderSessionGrid({
			editable: {
				scope: 'row',
				cell: { rowKey: 1, columnId: 'name' },
				onCellChange,
			},
		})

		// The binding names no cell under row scope, so no editor mounts for it.
		expect(editorsIn(view.container)).toHaveLength(0)

		fireEvent.doubleClick(view.cell('name'))

		expect(onCellChange).not.toHaveBeenCalled()

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('editable.cell'))
	})

	it('reads a cell that is not editable as null, renders no editor, and warns', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const view = renderControlled()

		view.press('row-1-id')

		expect(editorsIn(view.container)).toHaveLength(0)

		view.press('row-99-name')

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.onRowsChange).not.toHaveBeenCalled()

		expect(warn).toHaveBeenCalledOnce()

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('editable.cell'))
	})

	it('does not take focus for a cell set from outside while focus is outside the grid', () => {
		const view = renderControlled()

		const button = view.getByRole('button', { name: 'row-2-name' })

		button.focus()

		fireEvent.click(button)

		expect(getSlot(view.container, 'grid-edit-input')).not.toHaveFocus()

		expect(button).toHaveFocus()
	})

	it('does not take focus for a cell set from outside while focus is in a nested grid', () => {
		function Harness() {
			const [active, setActive] = useState<Cell>(null)

			return (
				<>
					<button type="button" onClick={() => setActive({ rowKey: 2, columnId: 'name' })}>
						row-2-name
					</button>
					<Grid
						tableProps={{ 'aria-label': 'Outer' }}
						columns={keyColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{
							session: 'managed',
							scope: 'cell',
							onCommit: vi.fn(),
							cell: active,
							onCellChange: setActive,
						}}
						expandable={{
							defaultValue: new Set([1]),
							render: () => (
								<Grid
									tableProps={{ 'aria-label': 'Inner' }}
									columns={sessionColumns}
									rows={sessionRows}
									getKey={(row) => row.id}
									editable={{ rows: new Set([1]), onCommit: vi.fn() }}
								/>
							),
						}}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		const inner = getSlot<HTMLInputElement>(
			view.getByRole('grid', { name: 'Inner' }),
			'grid-edit-input',
		)

		act(() => inner.focus())

		fireEvent.click(view.getByRole('button', { name: 'row-2-name' }))

		// The nested grid is another grid, so focus in it is not focus in the
		// outer grid. The outer editor opens and does not take focus.
		expect(inner).toHaveFocus()

		expect(view.getByRole('textbox', { name: 'Edit Name, row 4' })).not.toHaveFocus()
	})

	it('moves focus into the entered editor while focus is inside the grid', () => {
		const view = renderControlled()

		fireEvent.doubleClick(view.cell('name'))

		expect(getSlot(view.container, 'grid-edit-input')).toHaveFocus()

		// The press arrives by a route that leaves focus in the editor, as a
		// consumer's keyboard shortcut does.
		view.press('row-2-name')

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		expect(input.value).toBe('Bob')

		expect(input).toHaveFocus()
	})

	it('keeps the cell and its focus when a controlled binding declines a Tab move', () => {
		const view = renderControlled({ accept: (cell) => cell?.columnId !== 'count' })

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Tab' })

		// The move asked for the count cell and was declined. The name cell holds,
		// with focus still in its editor, and nothing commits.
		expect(bySlot(view.container, 'grid-edit-input')).toBe(input)

		expect(input).toHaveFocus()

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('keeps the commit of an Enter whose entry below a controlled binding declines', () => {
		const view = renderControlled({ accept: (cell) => cell?.rowKey !== 2 })

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		// Enter is two writes: the exit, then the entry. The binding applied the
		// exit and declined the entry, so the commit stands and no editor opens.
		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.getByRole('grid')).toHaveFocus()
	})

	it('keeps the commit of an Enter whose entry below a controlled rows binding declines', () => {
		const view = renderControlled({ acceptRows: (rows) => !rows.has(2) })

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		// Enter is an exit and then an entry, as it is under an uncontrolled cell.
		// The rows binding declines the entry only, so the commit stands.
		expect(view.onCellChange.mock.calls).toEqual([
			[{ rowKey: 1, columnId: 'name' }],
			[null],
			[{ rowKey: 2, columnId: 'name' }],
		])

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(editorsIn(view.container)).toHaveLength(0)

		// The cursor lands on the declined cell, and focus rests on the tab stop.
		const grid = view.getByRole('grid')

		expect(grid).toHaveFocus()

		expect(grid).toHaveActiveDescendant(view.cell('name', 1))
	})

	it('re-renders only the two cells a controlled move along the row touches', () => {
		const display = vi.fn((row: SessionRow, col: 'name' | 'count') => String(row[col]))

		// Stable across the consumer's renders, as a real consumer's columns are.
		const columns: GridColumn<SessionRow>[] = [
			{ id: 'name', title: 'Name', field: 'name', cell: (row) => display(row, 'name') },
			{ id: 'count', title: 'Count', field: 'count', cell: (row) => display(row, 'count') },
		]

		function Harness() {
			const [active, setActive] = useState<GridCellRef | null>(null)

			return (
				<Grid
					columns={columns}
					rows={sessionRows}
					getKey={(row) => row.id}
					editable={{
						session: 'managed',
						scope: 'cell',
						onCommit: vi.fn(),
						cell: active,
						onCellChange: setActive,
					}}
				/>
			)
		}

		const view = renderUI(<Harness />)

		const cells = view.container.querySelectorAll<HTMLElement>('td[data-grid-col]')

		fireEvent.doubleClick(present(cells[0], 'the name cell'))

		display.mockClear()

		fireEvent.doubleClick(present(cells[1], 'the count cell'))

		// The consumer's render reaches the grid, but the cells read the session's
		// cell from the store, so only the two cells of the move render: the cell
		// the move left, and the display under the editor of the cell it entered.
		// Under the React Compiler, the cell the move left can reuse the display it
		// rendered before the edit.
		expectTwoCellRenders(display.mock.calls)

		const left = present(cells[0], 'the name cell')

		expect(left).toHaveTextContent('Alice')

		expect(left.querySelector('input')).toBeNull()
	})

	it('reads the cell as null when a controlled rows binding declines its row', () => {
		const view = renderControlled({ acceptRows: (rows) => !rows.has(2) })

		fireEvent.doubleClick(view.cell('name', 1))

		// The active cell went first and was applied; the rows write that follows
		// was declined, so no editor opens and nothing reports the strand.
		expect(view.onCellChange).toHaveBeenCalledExactlyOnceWith({ rowKey: 2, columnId: 'name' })

		expect(view.onRowsChange).toHaveBeenCalledOnce()

		expect(editorsIn(view.container)).toHaveLength(0)
	})

	it('keeps the held cell narrowed when a controlled rows binding declines a move to another row', () => {
		const view = renderControlled({ acceptRows: (rows) => !rows.has(2) })

		fireEvent.doubleClick(view.cell('name'))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.doubleClick(view.cell('name', 1))

		// The binding applied the cell and declined its row. The held cell keeps
		// its editor and its draft, and its row stays narrowed to it.
		expect(view.onCellChange).toHaveBeenLastCalledWith({ rowKey: 2, columnId: 'name' })

		expect(editorsIn(view.container)).toEqual([input])

		expect(input.value).toBe('Alicia')

		expect(view.onCommit).not.toHaveBeenCalled()

		// The session still holds its row, so Escape from the tab stop reaches it.
		fireEvent.keyDown(view.getByRole('grid'), { key: 'Escape' })

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	/** A grid with a controlled `cell` and `rows`, whose harness exposes each setter. */
	function renderBound(initial: Cell = null, data: SessionRow[] = sessionRows) {
		const onRowsChange = vi.fn()

		const bound: {
			setCell: (cell: Cell) => void
			setOpen: (rows: Set<string | number>) => void
			setData: (rows: SessionRow[]) => void
		} = { setCell: () => {}, setOpen: () => {}, setData: () => {} }

		function Harness() {
			const [cell, setCell] = useState<Cell>(initial)

			const [open, setOpen] = useState<Set<string | number>>(new Set())

			const [rows, setData] = useState(data)

			Object.assign(bound, { setCell, setOpen, setData })

			return (
				<Grid
					columns={keyColumns}
					rows={rows}
					getKey={(row) => row.id}
					editable={{
						session: 'managed',
						scope: 'cell',
						onCommit: vi.fn(),
						rows: open,
						onRowsChange: (next) => {
							onRowsChange(next)

							setOpen(next)
						},
						cell,
						onCellChange: setCell,
					}}
				/>
			)
		}

		const view = renderUI(<Harness />)

		return {
			...view,
			bound,
			onRowsChange,
			name: () =>
				present(
					view.container.querySelector<HTMLElement>('td[data-grid-col="name"]'),
					'a name cell',
				),
		}
	}

	it('opens a controlled cell again after the consumer closed its row', () => {
		const view = renderBound()

		fireEvent.doubleClick(view.name())

		// The consumer closes the row, and leaves the cell as it is.
		act(() => view.bound.setOpen(new Set()))

		expect(editorsIn(view.container)).toHaveLength(0)

		fireEvent.doubleClick(view.name())

		expect(view.onRowsChange).toHaveBeenLastCalledWith(new Set([1]))

		expect(editorsIn(view.container)).toHaveLength(1)

		expect(getSlot(view.container, 'grid-edit-input')).toHaveFocus()
	})

	it('ends the session of a controlled cell on Escape from the tab stop after its row closed and opened again', async () => {
		const view = renderBound()

		fireEvent.doubleClick(view.name())

		act(() => view.bound.setOpen(new Set()))

		act(() => view.bound.setOpen(new Set([1])))

		expect(editorsIn(view.container)).toHaveLength(1)

		// The tab stop seats the cursor in a microtask after it takes the focus.
		await act(async () => fireEvent.keyDown(view.getByRole('grid'), { key: 'Escape' }))

		// The consumer opened the row the second time, so it stays open, whole.
		expect(editorsIn(view.container)).toHaveLength(2)
	})

	it('opens a controlled cell once its row arrives', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})

		const view = renderBound({ rowKey: 1, columnId: 'name' }, sessionRows.slice(1))

		expect(editorsIn(view.container)).toHaveLength(0)

		act(() => view.bound.setData(sessionRows))

		expect(getSlot<HTMLInputElement>(view.container, 'grid-edit-input').value).toBe('Alice')

		expect(view.onRowsChange).toHaveBeenCalledExactlyOnceWith(new Set([1]))
	})

	it('keeps the cursor on the held cell when a controlled binding declines a Tab move', () => {
		const view = renderControlled({ accept: (cell) => cell?.columnId !== 'count' })

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.keyDown(getSlot(view.container, 'grid-edit-input'), { key: 'Tab' })

		expect(view.cell('name')).toHaveAttribute('data-active')

		expect(view.cell('count')).not.toHaveAttribute('data-active')
	})

	it('moves the cursor with a Tab move that a controlled binding applies', () => {
		const view = renderControlled()

		fireEvent.doubleClick(view.cell('name'))

		fireEvent.keyDown(getSlot(view.container, 'grid-edit-input'), { key: 'Tab' })

		expect(view.cell('count')).toHaveAttribute('data-active')
	})
})

describe('Grid editing onReject', () => {
	const requiredName: GridColumn<SessionRow>[] = [
		{
			id: 'name',
			title: 'Name',
			field: 'name',
			cell: (row) => row.name,
			validate: (value) => (String(value).length > 0 ? null : 'Required'),
		},
	]

	function renderGrid(cols: GridColumn<SessionRow>[] = requiredName) {
		const onCommit = vi.fn()

		const onReject = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set())

			return (
				<>
					<button type="button" onClick={() => setEditing(new Set([1]))}>
						edit-1
					</button>
					<button type="button" onClick={() => setEditing(new Set())}>
						save
					</button>
					<Grid
						columns={cols}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{ rows: editing, onRowsChange: setEditing, onCommit, onReject }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		return {
			...view,
			onCommit,
			onReject,
			editRow1: () => fireEvent.click(view.getByRole('button', { name: 'edit-1' })),
			save: () => fireEvent.click(view.getByRole('button', { name: 'save' })),
		}
	}

	// The whole row was refused, so no commit batch exists to carry the news.
	// Before this callback the typed value left the staging map unannounced.
	it('reports a refused cell when the flush produces no commit at all', () => {
		const { container, editRow1, save, onCommit, onReject } = renderGrid()

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: '' },
		})

		save()

		expect(onReject).toHaveBeenCalledExactlyOnceWith([{ rowKey: 1, columnId: 'name', value: '' }])

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('reports the refused cell beside the commit batch of the same row', () => {
		const cols: GridColumn<SessionRow>[] = [
			...requiredName,
			sessionColumns[1] as GridColumn<SessionRow>,
		]

		const { container, editRow1, save, onCommit, onReject } = renderGrid(cols)

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: '' },
		})

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-number-input'), {
			target: { value: '9' },
		})

		save()

		expect(onReject).toHaveBeenCalledExactlyOnceWith([{ rowKey: 1, columnId: 'name', value: '' }])

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([{ rowKey: 1, columnId: 'count', value: 9 }])
	})

	it('says nothing when every staged cell commits', () => {
		const { container, editRow1, save, onCommit, onReject } = renderGrid()

		editRow1()

		fireEvent.change(getSlot<HTMLInputElement>(container, 'grid-edit-input'), {
			target: { value: 'Fixed' },
		})

		save()

		expect(onCommit).toHaveBeenCalledOnce()

		expect(onReject).not.toHaveBeenCalled()
	})

	// An unchanged cell is dropped too, and it is no refusal: the user turned
	// nothing away, so the row has no other half to report.
	it('says nothing for a row the user opened and left alone', () => {
		const { editRow1, save, onCommit, onReject } = renderGrid()

		editRow1()

		save()

		expect(onCommit).not.toHaveBeenCalled()

		expect(onReject).not.toHaveBeenCalled()
	})
})

/**
 * A grid-owned session beside a grid nested in a detail row. The session keys
 * read the row and the cell of a press from the DOM. A row or a cell of the
 * nested grid is not a row or a cell of the outer grid, though its row index
 * and its column id can match one.
 */
describe('Grid-owned session beside a grid nested in a detail row', () => {
	type Note = { id: number; name: string }

	const notes: Note[] = [
		{ id: 1, name: 'First' },
		{ id: 2, name: 'Second' },
	]

	// The nested grid holds no session. Its `name` cell holds an input of its own.
	const noteColumns: GridColumn<Note>[] = [
		{ id: 'name', title: 'Note', cell: (note) => <input aria-label={`Note ${note.name}`} /> },
	]

	function renderNested() {
		const onCommit = vi.fn()

		const view = renderUI(
			<Grid
				columns={[{ id: 'expand', expander: true }, ...sessionColumns]}
				rows={sessionRows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', onCommit }}
				expandable={{
					defaultValue: new Set([1]),
					render: () => <Grid columns={noteColumns} rows={notes} getKey={(note) => note.id} />,
				}}
			/>,
		)

		// The second outer row is Bob, at row index 1. The open panel of Alice is
		// row 3, so the reader hears Bob as row 4.
		fireEvent.doubleClick(present(view.getByText('Bob').closest('td'), 'the name cell of Bob'))

		fireEvent.change(view.getByRole('textbox', { name: 'Edit Name, row 4' }), {
			target: { value: 'Bobby' },
		})

		return { ...view, onCommit }
	}

	it('keeps the session open on Enter in a cell of the nested grid', () => {
		const view = renderNested()

		// The nested row of this input also has row index 1, and its column id
		// is `name`.
		fireEvent.keyDown(view.getByRole('textbox', { name: 'Note Second' }), { key: 'Enter' })

		expect(view.onCommit).not.toHaveBeenCalled()

		expect(view.getByRole('textbox', { name: 'Edit Name, row 4' })).toHaveValue('Bobby')
	})

	it('keeps the session open on Escape in a cell of the nested grid', () => {
		const view = renderNested()

		fireEvent.keyDown(view.getByRole('textbox', { name: 'Note Second' }), { key: 'Escape' })

		expect(view.getByRole('textbox', { name: 'Edit Name, row 4' })).toHaveValue('Bobby')
	})
})

describe('Grid-owned session keys in a grouped grid', () => {
	type TeamRow = { id: number; name: string; team: string }

	const teamRows: TeamRow[] = [
		{ id: 1, name: 'Alice', team: 'A' },
		{ id: 2, name: 'Bob', team: 'A' },
	]

	const teamColumns: GridColumn<TeamRow>[] = [
		{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
		{ id: 'team', title: 'Team', field: 'team', cell: (row) => row.team, readOnly: true },
	]

	// The consumer opens both rows. A key in an editor acts on the row of that
	// editor, so each leaf row of a group must carry its row index.
	function renderGrouped() {
		const onCommit = vi.fn()

		const onRowsChange = vi.fn()

		function Harness() {
			const [rows, setRows] = useState<Set<string | number>>(new Set([1, 2]))

			return (
				<Grid
					columns={teamColumns}
					rows={teamRows}
					getKey={(row) => row.id}
					groupBy={{ defaultValue: 'team' }}
					editable={{
						session: 'managed',
						rows,
						onRowsChange: (next) => {
							onRowsChange(next)

							setRows(next)
						},
						onCommit,
					}}
				/>
			)
		}

		const view = renderUI(<Harness />)

		const editor = editorsIn(view.container)[1] as HTMLInputElement

		act(() => editor.focus())

		return { editor, onCommit, onRowsChange }
	}

	it('abandons the row of the editor on Escape', () => {
		const { editor, onCommit, onRowsChange } = renderGrouped()

		fireEvent.keyDown(editor, { key: 'Escape' })

		expect(onRowsChange).toHaveBeenLastCalledWith(new Set([1]))

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('saves the row of the editor on Enter', () => {
		const { editor, onCommit, onRowsChange } = renderGrouped()

		fireEvent.change(editor, { target: { value: 'Bobby' } })

		fireEvent.keyDown(editor, { key: 'Enter' })

		expect(onCommit).toHaveBeenCalledWith([{ rowKey: 2, columnId: 'name', value: 'Bobby' }])

		expect(onRowsChange).toHaveBeenLastCalledWith(new Set([1]))
	})
})

describe('Grid row actions edit', () => {
	// The pencil and the check are one button, as a consumer writes them: React
	// keeps the element as the row opens.
	function renderPencil(cols: GridColumn<SessionRow>[] = sessionColumns) {
		const onCommit = vi.fn()

		function Harness() {
			const [rows, setRows] = useState<Set<string | number>>(new Set())

			return (
				<>
					<button type="button" onClick={() => setRows(new Set([2]))}>
						Open Bob
					</button>
					<Grid
						columns={[
							...cols,
							{
								id: 'actions',
								actions: (row, { editing, edit, save }) => (
									<span>
										{editing ? (
											<button type="button" onClick={save}>
												Save
											</button>
										) : (
											<button type="button" onClick={edit}>
												{`Edit ${row.name}`}
											</button>
										)}
									</span>
								),
							},
						]}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{ session: 'managed', rows, onRowsChange: setRows, onCommit }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		const press = (name: string) => {
			const button = view.getByRole('button', { name })

			act(() => button.focus())

			fireEvent.pointerDown(button)

			fireEvent.click(button)

			return button
		}

		return { ...view, press, onCommit }
	}

	it('opens the row with focus in its first editor', () => {
		const view = renderPencil()

		view.press('Edit Bob')

		expect(document.activeElement).toBe(view.getByRole('textbox', { name: 'Edit Name, row 3' }))
	})

	// Focus on a control of a cell enters the cell, so the arrows would stop.
	it('returns focus to the grid with the cursor on the cell of the control as the row saves', () => {
		const view = renderPencil()

		const pencil = view.press('Edit Bob')

		fireEvent.change(view.getByRole('textbox', { name: 'Edit Name, row 3' }), {
			target: { value: 'Bobby' },
		})

		fireEvent.click(view.getByRole('button', { name: 'Save' }))

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 2, columnId: 'name', value: 'Bobby' }])

		const grid = view.getByRole('grid')

		expect(document.activeElement).toBe(grid)

		expect(pencil.closest('td')).toHaveAttribute('data-active')

		fireEvent.keyDown(grid, { key: 'ArrowUp' })

		expect(grid.querySelector('[data-active]')?.closest('tr')).toHaveAttribute(
			'data-row-index',
			'0',
		)
	})

	it('moves the cursor and focus down together as Enter saves the row', () => {
		const view = renderPencil()

		view.press('Edit Alice')

		const grid = view.getByRole('grid')

		fireEvent.keyDown(view.getByRole('textbox', { name: 'Edit Name, row 2' }), { key: 'Enter' })

		expect(document.activeElement).toBe(grid)

		const active = grid.querySelector('[data-active]')

		expect(active?.closest('tr')).toHaveAttribute('data-row-index', '1')

		expect(active).toHaveAttribute('data-grid-col', 'name')
	})

	it('keeps a row with no editable column closed', () => {
		const view = renderPencil([{ id: 'name', title: 'Name', cell: (row) => row.name }])

		view.press('Edit Bob')

		expect(view.getByRole('button', { name: 'Edit Bob' })).toBeInTheDocument()
	})

	it('moves no focus for a row that the consumer adds to rows', () => {
		const view = renderPencil()

		view.press('Open Bob')

		expect(editorsIn(view.container).length).toBeGreaterThan(0)

		expect(document.activeElement).toBe(view.getByRole('button', { name: 'Open Bob' }))
	})
})

describe('Grid editor and the draft of its cell', () => {
	const rowGrid = (
		editable: Partial<GridEditableOptions>,
		props: Partial<GridProps<SessionRow>> = {},
	) => (
		<Grid
			columns={sessionColumns}
			rows={sessionRows}
			getKey={(row) => row.id}
			editable={{ session: 'managed', ...editable } as GridEditableOptions}
			{...props}
		/>
	)

	it('keeps the newest draft of a typed entry as an Activity shows the grid again', async () => {
		const user = setupUser()

		const onCommit = vi.fn()

		const ui = (mode: 'visible' | 'hidden') => (
			<Activity mode={mode}>{rowGrid({ onCommit })}</Activity>
		)

		const view = renderUI(ui('visible'))

		await user.click(view.getByRole('gridcell', { name: 'Alice' }))

		await user.keyboard('Zoe')

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		expect(input).toHaveValue('Zoe')

		view.rerender(ui('hidden'))

		view.rerender(ui('visible'))

		fireEvent.keyDown(input, { key: 'F2' })

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			expect.objectContaining({ columnId: 'name', value: 'Zoe' }),
		])
	})

	it.each([
		['row', undefined],
		['cell', { rowKey: 1, columnId: 'name' }],
	] as const)(
		'shows the value of the row after Escape on a row that stays open, under %s scope',
		async (scope, held) => {
			const user = setupUser()

			const onCommit = vi.fn()

			function Harness() {
				const [cell, setCell] = useState<GridCellRef | null>(held ?? null)

				return rowGrid({
					scope,
					onCommit,
					rows: new Set([1]),
					...(held && { cell, onCellChange: setCell }),
				})
			}

			const { container } = renderUI(<Harness />)

			const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

			await user.type(input, 'x')

			expect(input).toHaveValue('Alicex')

			await user.keyboard('{Escape}')

			expect(getSlot(container, 'grid-edit-input')).toHaveValue('Alice')

			expect(onCommit).not.toHaveBeenCalled()
		},
	)

	describe('in a cell with no value', () => {
		const [first, second] = sessionRows as [SessionRow, SessionRow]

		const emptied = (value: null | undefined) => [
			{ ...first, count: value, done: value } as unknown as SessionRow,
			second,
		]

		it.each([null, undefined])('gives the number editor of the column to %s', (value) => {
			const { container, cell, onCommit } = renderSessionGrid({
				editable: { scope: 'cell' },
				rows: emptied(value),
			})

			fireEvent.doubleClick(cell('count'))

			const input = getSlot(container, 'grid-edit-number-input')

			fireEvent.change(input, { target: { value: '7' } })

			fireEvent.keyDown(input, { key: 'Enter' })

			expect(onCommit).toHaveBeenCalledExactlyOnceWith([{ rowKey: 1, columnId: 'count', value: 7 }])
		})

		it.each([null, undefined])(
			'commits nothing for a number typed over %s and removed',
			(value) => {
				const { container, cell, onCommit } = renderSessionGrid({
					editable: { scope: 'cell' },
					rows: emptied(value),
				})

				fireEvent.doubleClick(cell('count'))

				const input = getSlot(container, 'grid-edit-number-input')

				fireEvent.change(input, { target: { value: '7' } })

				fireEvent.change(input, { target: { value: '' } })

				fireEvent.keyDown(input, { key: 'Enter' })

				expect(onCommit).not.toHaveBeenCalled()
			},
		)

		it('opens on a typed digit, and not on a typed letter', () => {
			const { container, cell, getByRole } = renderSessionGrid({
				editable: { scope: 'cell' },
				rows: emptied(null),
			})

			fireEvent.mouseDown(cell('count'))

			fireEvent.keyDown(getByRole('grid'), { key: 'x' })

			expect(editorsIn(container)).toHaveLength(0)

			fireEvent.keyDown(getByRole('grid'), { key: '7' })

			expect(getSlot(container, 'grid-edit-number-input')).toHaveValue(7)
		})

		it('gives the yes/no listbox of the column', () => {
			const { container } = renderSessionGrid({
				editable: { defaultRows: new Set([1]) },
				rows: emptied(null),
				cols: [{ id: 'done', title: 'Done', field: 'done' }],
			})

			expect(within(container).getByRole('combobox')).toBeInTheDocument()

			expect(editorsIn(container)).toHaveLength(0)
		})

		it('saves No in a yes/no cell', async () => {
			const user = setupUser()

			const { cell, onCommit, getByRole } = renderSessionGrid({
				editable: { scope: 'cell' },
				rows: emptied(null),
				cols: [{ id: 'done', title: 'Done', field: 'done' }],
			})

			fireEvent.doubleClick(cell('done'))

			await user.click(getByRole('option', { name: 'No' }))

			expect(onCommit).toHaveBeenCalledExactlyOnceWith([
				{ rowKey: 1, columnId: 'done', value: false },
			])
		})

		it('changes the open editor as the column gets its first number', () => {
			const [blank] = emptied(null) as [SessionRow]

			const editable = { defaultRows: new Set([1]), onCommit: vi.fn() }

			const columns = sessionColumns.filter((column) => column.id === 'count')

			const none = { ...second, count: null } as unknown as SessionRow

			const view = renderUI(rowGrid(editable, { rows: [blank, none], columns }))

			expect(bySlot(view.container, 'grid-edit-input')).not.toBeNull()

			view.rerender(rowGrid(editable, { rows: [blank, second], columns }))

			expect(bySlot(view.container, 'grid-edit-number-input')).not.toBeNull()
		})

		it('keeps the number editor as the column loses its last number', () => {
			const editable = { scope: 'cell' as const, onCommit: vi.fn() }

			const columns = sessionColumns.filter((column) => column.id === 'count')

			const view = renderUI(rowGrid(editable, { rows: [first], columns }))

			view.rerender(rowGrid(editable, { rows: emptied(null).slice(0, 1), columns }))

			fireEvent.doubleClick(
				present(view.container.querySelector<HTMLElement>('td[data-grid-col="count"]'), 'the cell'),
			)

			expect(bySlot(view.container, 'grid-edit-number-input')).not.toBeNull()
		})

		it('hands an `undefined` of an editCell slot to the sink as it is', () => {
			const { container, onCommit } = renderSessionGrid({
				editable: { scope: 'cell', defaultCell: { rowKey: 1, columnId: 'count' } },
				rows: emptied(null),
				cols: [
					{
						id: 'count',
						title: 'Count',
						field: 'count',
						editCell: ({ onValueChange }) => (
							<input aria-label="slot" onChange={() => onValueChange(undefined)} />
						),
					},
				],
			})

			const input = within(container).getByRole('textbox', { name: 'slot' })

			fireEvent.change(input, { target: { value: 'x' } })

			fireEvent.keyDown(input, { key: 'Enter' })

			expect(onCommit).toHaveBeenCalledExactlyOnceWith([
				{ rowKey: 1, columnId: 'count', value: undefined },
			])
		})

		it('gives a text editor where the column has no value', () => {
			const { container } = renderSessionGrid({
				editable: { defaultRows: new Set([1]) },
				rows: emptied(null).slice(0, 1),
				cols: sessionColumns.filter((column) => column.id === 'count'),
			})

			expect(bySlot(container, 'grid-edit-input')).not.toBeNull()
		})
	})

	it('keeps the text editor of a typed value as the row gets a number', async () => {
		const user = setupUser()

		const [first] = sessionRows as [SessionRow]

		const withCount = (count: unknown) => ({
			rows: [{ ...first, count } as SessionRow],
			columns: sessionColumns.filter((column) => column.id === 'count'),
		})

		const editable = { defaultRows: new Set([1]), onCommit: vi.fn() }

		const view = renderUI(rowGrid(editable, withCount(null)))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		await user.type(input, 'ten')

		view.rerender(rowGrid(editable, withCount(4)))

		expect(getSlot(view.container, 'grid-edit-input')).toBe(input)

		expect(input).toHaveFocus()

		expect(input).toHaveValue('ten')
	})

	/** Fills the number of the first row into the empty cell below it, and refuses the fill. */
	async function refuseFill() {
		const commit = deferred<GridCellRefusal[]>()

		const onCommit = vi.fn().mockReturnValueOnce(commit.promise)

		const [first, second] = sessionRows as [SessionRow, SessionRow]

		const view = renderUI(
			rowGrid(
				{ scope: 'cell', onCommit },
				{
					range: true,
					rows: [first, { ...second, count: null } as unknown as SessionRow],
				},
			),
		)

		const cell = (rowIndex: number) =>
			present(
				view.container.querySelectorAll<HTMLElement>('td[data-grid-col="count"]')[rowIndex],
				'a count cell',
			)

		fireEvent.mouseDown(cell(0))

		fireEvent.mouseUp(cell(0))

		fireEvent.mouseDown(cell(1), { shiftKey: true })

		fireEvent.mouseUp(cell(1))

		fireEvent.keyDown(view.getByRole('grid'), { key: 'd', ctrlKey: true })

		await act(async () => commit.resolve([{ rowKey: 2, columnId: 'count', error: 'Taken.' }]))

		return { ...view, onCommit }
	}

	it('keeps the number editor of a refused fill as the user clears it', async () => {
		const user = setupUser()

		const { container, onCommit } = await refuseFill()

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-number-input')

		await user.clear(input)

		expect(bySlot(container, 'grid-edit-number-input')).toBe(input)

		expect(input).toHaveFocus()

		await user.type(input, '6{F2}')

		expect(onCommit).toHaveBeenLastCalledWith([{ rowKey: 2, columnId: 'count', value: 6 }])
	})

	it('takes a digit that is typed over a refused fill as a number', async () => {
		const { container, getByRole, onCommit } = await refuseFill()

		fireEvent.keyDown(getByRole('grid'), { key: '7' })

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-number-input')

		expect(input).toHaveValue(7)

		fireEvent.keyDown(input, { key: 'F2' })

		expect(onCommit).toHaveBeenLastCalledWith([{ rowKey: 2, columnId: 'count', value: 7 }])
	})

	it('keeps the number editor that the user cleared as the row loses its value', async () => {
		const user = setupUser()

		const [first] = sessionRows as [SessionRow]

		const withCount = (count: unknown) => ({
			rows: [{ ...first, count } as SessionRow],
			columns: sessionColumns.filter((column) => column.id === 'count'),
		})

		const editable = { defaultRows: new Set([1]), onCommit: vi.fn() }

		const view = renderUI(rowGrid(editable, withCount(4)))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-number-input')

		await user.clear(input)

		view.rerender(rowGrid(editable, withCount(null)))

		expect(bySlot(view.container, 'grid-edit-number-input')).toBe(input)

		expect(input).toHaveFocus()
	})

	it('marks the search match in a cell whose commit is in flight', async () => {
		const user = setupUser()

		const view = renderUI(
			rowGrid(
				{ onCommit: () => new Promise(() => {}) },
				{
					columns: sessionColumns.map((column) => ({
						...column,
						value: (row: SessionRow) => String(row[column.field as keyof SessionRow]),
					})),
					search: { mode: 'highlight', defaultValue: 'ali' },
				},
			),
		)

		fireEvent.doubleClick(present(view.container.querySelector('mark'), 'the match'))

		await user.type(getSlot<HTMLInputElement>(view.container, 'grid-edit-input'), 'x{F2}')

		const pending = getSlot(view.container, 'grid-edit-pending')

		expect(pending).toHaveTextContent('Alicex')

		expect(pending.querySelector('mark')).toHaveTextContent('Ali')
	})
})

/**
 * The display content of the cell stays under the editor, inert and out of
 * sight. A control in it is not a control of the editor.
 */
describe('Grid editor beside a control in the display content', () => {
	const linkColumns: GridColumn<SessionRow>[] = [
		{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
		{
			id: 'name',
			title: 'Name',
			field: 'name',
			cell: (row) => <a href={`#${row.id}`}>{row.name}</a>,
		},
	]

	it('focuses the editor on entry, not the control under it', () => {
		const { container, cell } = renderSessionGrid({
			cols: [
				{
					id: 'name',
					title: 'Name',
					field: 'name',
					cell: (row) => <button type="button">{row.name}</button>,
				},
			],
		})

		fireEvent.doubleClick(cell('name'))

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()
	})

	it('focuses an editor that is already open on Enter', () => {
		const { container, cell, getByRole } = renderSessionGrid({ cols: linkColumns })

		fireEvent.doubleClick(cell('name'))

		const grid = getByRole('grid')

		act(() => grid.focus())

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()
	})

	it('moves to the previous cell on Shift+Tab under cell scope', () => {
		const { container, cell } = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: linkColumns,
		})

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

		act(() => input.focus())

		expect(fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })).toBe(false)

		expect(bySlot(container, 'grid-edit-number-input')).toHaveFocus()
	})
})

describe('Grid focus in an editCell slot', () => {
	const slotColumn = (editCell: GridColumn<SessionRow>['editCell']): GridColumn<SessionRow>[] => [
		{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name, editCell },
		{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
	]

	it('prefers an input to a button that comes before it, and passes over one that takes no focus', () => {
		const { container, cell } = renderSessionGrid({
			cols: slotColumn(() => (
				<span>
					<button type="button">clear</button>
					<input type="hidden" />
					<input disabled />
					<input data-slot="slot-input" />
				</span>
			)),
		})

		fireEvent.doubleClick(cell('name'))

		expect(bySlot(container, 'slot-input')).toHaveFocus()
	})

	it('reads the radios of one set as one control on Tab', () => {
		const { container, cell } = renderSessionGrid({
			editable: { scope: 'cell' },
			cols: slotColumn(() => (
				<span>
					<input type="radio" name="pick" data-slot="slot-radio" aria-label="First" />
					<input type="radio" name="pick" aria-label="Second" />
				</span>
			)),
		})

		fireEvent.doubleClick(cell('name'))

		expect(fireEvent.keyDown(getSlot(container, 'slot-radio'), { key: 'Tab' })).toBe(false)

		expect(bySlot(container, 'grid-edit-number-input')).toHaveFocus()
	})
})

describe('Grid Escape in an edit session', () => {
	const actionColumns: GridColumn<SessionRow>[] = [
		...sessionColumns,
		{ id: 'actions', actions: (row) => <button type="button">{`act-${row.id}`}</button> },
	]

	const foreignPresses = [
		['with Ctrl', { ctrlKey: true }],
		['with Meta', { metaKey: true }],
		['with Alt', { altKey: true }],
		['that an input method composes', { isComposing: true }],
	] as const

	const sessions = [
		['a managed session', { session: 'managed' }],
		["a managed session under 'leaveEditor'", { session: 'managed', commitOn: 'leaveEditor' }],
		[
			"a cell of a managed session under 'leaveEditor'",
			{ session: 'managed', scope: 'cell', commitOn: 'leaveEditor' },
		],
		['a consumer-owned session', { session: 'manual', defaultRows: new Set([1]) }],
	] as const satisfies readonly (readonly [string, Partial<GridEditableOptions>])[]

	describe.each(sessions)('in %s', (_, editable) => {
		it.each(foreignPresses)('leaves a press %s to the editor', (__, extra) => {
			const { container, cell, onCommit } = renderSessionGrid({ editable })

			if (editable.session === 'managed') fireEvent.doubleClick(cell('name'))

			const input = getSlot<HTMLInputElement>(container, 'grid-edit-input')

			act(() => input.focus())

			fireEvent.change(input, { target: { value: 'Alicia' } })

			expect(fireEvent.keyDown(input, { key: 'Escape', ...extra })).toBe(true)

			expect(input).toHaveFocus()

			expect(bySlot(container, 'grid-edit-input')).toHaveValue('Alicia')

			expect(onCommit).not.toHaveBeenCalled()
		})
	})

	it.each([['ctrlKey'], ['metaKey'], ['altKey']])(
		'leaves a press with %s on the tab stop to the browser',
		(modifier) => {
			const { container, cell, getByRole } = renderSessionGrid()

			fireEvent.doubleClick(cell('name'))

			const grid = getByRole('grid')

			act(() => grid.focus())

			expect(fireEvent.keyDown(grid, { key: 'Escape', [modifier]: true })).toBe(true)

			expect(editorsIn(container)).toHaveLength(2)

			expect(cell('name')).toHaveAttribute('data-active')
		},
	)

	it('abandons the session from a control in a row that does not edit', () => {
		const { container, cell, getByRole, onCommit } = renderSessionGrid({ cols: actionColumns })

		fireEvent.doubleClick(cell('name'))

		fireEvent.change(getSlot(container, 'grid-edit-input'), { target: { value: 'Alicia' } })

		const action = getByRole('button', { name: 'act-2' })

		act(() => action.focus())

		fireEvent.keyDown(action, { key: 'Escape' })

		expect(editorsIn(container)).toHaveLength(0)

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('leaves the cursor on the cell as it abandons the session from the tab stop', () => {
		const { container, cell, getByRole } = renderSessionGrid()

		fireEvent.doubleClick(cell('name'))

		const grid = getByRole('grid')

		act(() => grid.focus())

		fireEvent.keyDown(grid, { key: 'Escape' })

		expect(editorsIn(container)).toHaveLength(0)

		expect(cell('name')).toHaveAttribute('data-active')
	})
})

describe('Grid focus return to a control outside the grid', () => {
	/** A grid whose row 1 opens from a button outside it. */
	function renderOutside(disables: boolean) {
		function Harness() {
			const [rows, setRows] = useState<Set<string | number>>(new Set())

			return (
				<>
					<button
						type="button"
						disabled={disables && rows.size > 0}
						onClick={() => setRows(new Set([1]))}
					>
						<span>open</span>
					</button>
					<Grid
						columns={sessionColumns}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{ session: 'managed', rows, onRowsChange: setRows, onCommit: () => {} }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		const button = view.getByRole('button', { name: 'open' })

		const input = () => getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		return { ...view, button, input }
	}

	it('gives the tab stop for a button that is disabled as the session ends', () => {
		const view = renderOutside(true)

		act(() => view.button.focus())

		fireEvent.pointerDown(view.button)

		fireEvent.click(view.button)

		act(() => view.input().focus())

		// The consumer keeps the button disabled until the exit renders.
		fireEvent.keyDown(view.input(), { key: 'F2' })

		expect(editorsIn(view.container)).toHaveLength(0)

		expect(view.getByRole('grid')).toHaveFocus()
	})

	// Safari does not focus a button that a tap presses, so no focus names it.
	it('gives the button for a press on the content of the button', () => {
		const view = renderOutside(false)

		const content = view.getByText('open')

		fireEvent.pointerDown(content)

		fireEvent.click(content)

		act(() => view.input().focus())

		fireEvent.keyDown(view.input(), { key: 'Escape' })

		expect(view.button).toHaveFocus()
	})
})
