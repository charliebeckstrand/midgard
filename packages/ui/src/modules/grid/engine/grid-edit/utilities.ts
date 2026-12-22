import { getOrCompute } from '../../../../utilities/get-or-compute'
import { isComposing } from '../../../../utilities/is-composing'
import { getTabbableElements } from '../../../../utilities/tabbable'
import type { GridCellRef } from '../../grid-editing-types'
import { isControl } from '../grid-cell-controls'
import { GRID_ROLE } from '../grid-constants'

/** The primitive-typed inline editor the grid mounts when a column supplies no `editCell` slot. @internal */
export type EditorKind = 'text' | 'number' | 'boolean'

/**
 * Picks the inline editor for a cell from its value's primitive type. A boolean
 * drives a yes/no listbox, a number a number input, and everything else (string,
 * null, undefined) a text input. A column's {@link GridColumn.editCell} slot
 * supersedes this for richer controls. @internal
 */
export function inferEditorKind(value: unknown): EditorKind {
	if (typeof value === 'boolean') return 'boolean'

	if (typeof value === 'number') return 'number'

	return 'text'
}

/**
 * The value of the `field` of `column` on `row`, which an editor edits and a
 * save compares. It is `undefined` with no row, no column, or no `field`.
 * @internal
 */
export function fieldValue<T>(
	row: T | undefined,
	column: { field?: keyof T } | undefined,
): unknown {
	return row != null && column?.field != null ? row[column.field] : undefined
}

/**
 * The first value of `field` in `rows` that is not `null` or `undefined`, or
 * `undefined` with none or with no `field`. A cell with no value of its own,
 * such as a cleared cell or a cell of the new-row slot, reads its editor kind
 * from it, and a paste reads the kind of its text from it. @internal
 */
export function sampleValue<T>(rows: readonly T[], field: keyof T | undefined): unknown {
	return field == null ? undefined : rows.find((row) => row[field] != null)?.[field]
}

/**
 * Finds the {@link sampleValue} of a field, and scans the rows one time for
 * each field. Make one lookup for each paste, so a paste into many empty cells
 * does not scan the rows for each cell. @internal
 */
export function sampleLookup<T>(rows: readonly T[]): (field: keyof T) => unknown {
	const samples = new Map<keyof T, unknown>()

	return (field) => {
		if (!samples.has(field)) samples.set(field, sampleValue(rows, field))

		return samples.get(field)
	}
}

/**
 * A column as the edit checks read it: its lock, and the two ways it binds an
 * editor. @internal
 */
export type EditableColumn = { readOnly?: boolean; field?: unknown; editCell?: unknown }

/**
 * Whether a data column can be edited: it isn't `readOnly` and binds an editor
 * (a `field` to read/write, or a custom `editCell` slot). A cell in an editable row
 * renders its editor only when this holds. @internal
 */
export function isColumnEditable(col: EditableColumn): boolean {
	return !col.readOnly && (col.field != null || col.editCell != null)
}

/** The column of `columns` whose id is `columnId`, or `undefined` when none has it. @internal */
export function findColumn<C extends { id: string | number }>(
	columns: readonly C[],
	columnId: string | number | undefined,
): C | undefined {
	return columns.find((column) => column.id === columnId)
}

/**
 * The display coord of a cell: the index of its row in `rowKeys`, and the
 * index of its column in `columns`. Each index is `-1` when the grid does not
 * show that row or that column. @internal
 */
export function findCoord(
	rowKeys: readonly (string | number)[],
	columns: readonly { id: string | number }[],
	cell: { rowKey: string | number; columnId: string | number },
): { row: number; col: number } {
	return {
		row: rowKeys.indexOf(cell.rowKey),
		col: columns.findIndex((column) => column.id === cell.columnId),
	}
}

/**
 * The cell at a display coord, the inverse of {@link findCoord}: the key of
 * the row at `row` in `rowKeys`, and the id of the column at `col` in
 * `columns`. It is `null` when the grid shows no row or no column there.
 * @internal
 */
export function cellRefAt(
	rowKeys: readonly (string | number)[],
	columns: readonly { id: string | number }[],
	row: number | undefined,
	col: number,
): GridCellRef | null {
	const rowKey = row === undefined ? undefined : rowKeys[row]

	const column = columns[col]

	return rowKey === undefined || column === undefined ? null : { rowKey, columnId: column.id }
}

/**
 * The next editable column along a row from display index `from`, one `step`
 * to the right (`1`) or the left (`-1`). The walk stops at the edge of the row,
 * and skips each column {@link isColumnEditable} refuses. It also skips each
 * index that `blocked` names, such as a cell whose commit is in flight. It
 * returns `-1` when no column past `from` is open to a move.
 * @internal
 */
export function stepEditableColumn(
	columns: readonly EditableColumn[],
	from: number,
	step: 1 | -1,
	blocked?: (index: number) => boolean,
): number {
	for (let index = from + step; index >= 0 && index < columns.length; index += step) {
		const column = columns[index]

		if (column && isColumnEditable(column) && !blocked?.(index)) return index
	}

	return -1
}

/** The facts of one key press that a type-to-edit decision reads. @internal */
export type GridKeyPress = {
	key: string
	/** The physical key, such as `KeyZ`. It does not change with the layout. */
	code: string
	ctrlKey: boolean
	metaKey: boolean
	altKey: boolean
	/** Whether an input method composes the press, including the key that starts it. */
	composing: boolean
	/** Whether AltGr made the character. Some platforms also report Ctrl and Alt for it. */
	altGraph: boolean
}

/**
 * Reads a {@link GridKeyPress} off a keyboard event. The key that starts an
 * input-method composition reports `keyCode` 229 before `isComposing` turns
 * true, so both count as composing. The shape is structural, so the engine
 * reads a React event without a runtime import of React. @internal
 */
export function readKeyPress(event: {
	key: string
	code: string
	ctrlKey: boolean
	metaKey: boolean
	altKey: boolean
	keyCode: number
	nativeEvent: { isComposing: boolean }
	getModifierState: (key: 'AltGraph') => boolean
}): GridKeyPress {
	return {
		key: event.key,
		code: event.code,
		ctrlKey: event.ctrlKey,
		metaKey: event.metaKey,
		altKey: event.altKey,
		composing: isComposing(event),
		altGraph: event.getModifierState('AltGraph'),
	}
}

/**
 * The Latin letter of a shortcut press, in lower case, or `null`. A layout
 * with no Latin letters (Cyrillic, Greek, Hebrew) puts its own character in
 * `key`, so the letter then comes from the physical key in `code`. A Latin
 * layout puts an ASCII character in `key`, and that character decides, so
 * under Dvorak the key that writes Z is the Z.
 *
 * @internal
 */
export function shortcutLetter(press: Pick<GridKeyPress, 'key' | 'code'>): string | null {
	if (/^[\x21-\x7e]$/.test(press.key))
		return /^[a-z]$/i.test(press.key) ? press.key.toLowerCase() : null

	const letter = /^Key([A-Z])$/.exec(press.code)?.[1]

	return letter ? letter.toLowerCase() : null
}

/**
 * The value a printable key seeds into an editor that it opens, or `null` when
 * the key must not open one. The seed replaces the cell's value, as in a
 * spreadsheet. A text editor takes the character. A number editor takes a
 * digit only, because it cannot hold a lone sign or point. A yes/no editor
 * takes no seed.
 *
 * @remarks Four kinds of press seed nothing. A press that an input method
 * composes must reach the method, not the grid. A shortcut with Ctrl, Cmd, or
 * Alt is not typing, but AltGr is. A named key (`Tab`, `F2`, `Dead`) has a name
 * longer than one character. Space stays with the cursor, which selects or
 * activates with it. @internal
 */
export function seedFromKey(press: GridKeyPress, kind: EditorKind): string | number | null {
	if (press.composing || press.metaKey) return null

	if ((press.ctrlKey || press.altKey) && !press.altGraph) return null

	if ([...press.key].length !== 1 || press.key === ' ') return null

	if (kind === 'text') return press.key

	if (kind === 'number' && /^\d$/.test(press.key)) return Number(press.key)

	return null
}

/**
 * The one cell a cell-scoped edit session sits on: the public
 * {@link GridCellRef}, under the name the engine reads. @internal
 */
export type GridActiveEdit = GridCellRef

/**
 * The reserved row key of the new-row slot ({@link GridEditableOptions.newRow}).
 * A symbol cannot equal a key that `getKey` returns. The drafts of the slot
 * therefore share the draft store with the data rows, and never collide with
 * one. The key never reaches `rows`, `cell`, `onCommit`, or `onRowAdd`.
 * @internal
 */
export const NEW_ROW_KEY: unique symbol = Symbol('grid-new-row')

/** The row key of a draft: a data row's key, or {@link NEW_ROW_KEY}. @internal */
export type GridDraftKey = string | number | typeof NEW_ROW_KEY

/**
 * Whether a drafted value counts as no value. The new-row slot adds only the
 * cells that hold a value, so a text cell typed and then cleared adds
 * nothing. @internal
 */
export function isBlankDraft(value: unknown): boolean {
	return value === undefined || value === null || value === ''
}

/**
 * Where a draft is in its life. A draft is `'staged'` from the first edit
 * until its session closes the cell. It is `'pending'` while a commit that
 * `onCommit` returned as a promise is in flight.
 *
 * @remarks A pending draft stays in the store, at its cell address. Its cell
 * cannot open, so no edit can stage over it. An accepted commit removes the
 * draft. A refused commit sets it back to `'staged'`, with its error, so the
 * editor that mounts again shows the value and the error. @internal
 */
type GridDraftStatus = 'staged' | 'pending'

/**
 * One cell's draft: the value that the user typed, its status, and `row`, the
 * row object that the first write staged it against. The commit reads `row`
 * only when the row is no longer in the grid's `rows`, as for a row on
 * another server page.
 *
 * `error` is the message of a commit that the consumer refused. The next edit
 * clears it. `first` is the first value of the draft that is not `null` or
 * `undefined`, which decides the editor (see {@link draftKind}). `reopened`
 * marks a refused cell that the refusal holds open beside a cell-scoped
 * session. The cell then shows its editor, and the commit sweep leaves the
 * draft until the session holds the cell. @internal
 */
export type GridDraft = {
	value: unknown
	first: unknown
	status: GridDraftStatus
	row: unknown
	error: string | undefined
	reopened: boolean
}

/**
 * The drafts of one edit session, keyed by cell. The session owns them, not
 * the editors. A draft lives while the session holds its cell open, and an
 * editor that mounts or unmounts does not change it. An editor that mounts
 * for a cell with a draft shows the draft.
 *
 * @remarks The store has no subscribers. A keystroke writes one record and
 * renders nothing but the editor that took it. The records group by row,
 * because the commit is one batch for each row. @internal
 */
export type GridDraftStore = {
	/**
	 * Stages `value` as the draft of the cell, against the row object `row`. A
	 * later value replaces the value, clears a refusal error, and keeps the
	 * first row snapshot. A write to a cell that the store does not accept is
	 * ignored, and so is a write to a pending draft.
	 */
	stage: (rowKey: GridDraftKey, columnId: string | number, value: unknown, row: unknown) => void
	/** Removes the draft of the cell, if there is one and it is not pending. */
	unstage: (rowKey: GridDraftKey, columnId: string | number) => void
	/** Removes every draft of the row that is not pending. */
	unstageRow: (rowKey: GridDraftKey) => void
	/** The draft of the cell, or `undefined` when the cell has none. */
	read: (rowKey: GridDraftKey, columnId: string | number) => GridDraft | undefined
	/** The drafts of the row, keyed by column id, or `undefined` when it has none. */
	readRow: (rowKey: GridDraftKey) => ReadonlyMap<string | number, GridDraft> | undefined
	/**
	 * Removes the staged drafts of each cell that `closed` names, and returns
	 * them, grouped by row. A row with no closed cell is not in the result. A
	 * pending draft stays. A reopened draft stays while its cell is closed, and
	 * loses the mark when `closed` reads its cell as open.
	 */
	take: (
		closed: (rowKey: GridDraftKey, columnId: string | number) => boolean,
	) => Map<GridDraftKey, Map<string | number, GridDraft>>
	/**
	 * Puts `draft`, which {@link GridDraftStore.take} returned, back at its cell
	 * as `'pending'`, while its commit is in flight.
	 */
	pend: (rowKey: GridDraftKey, columnId: string | number, draft: GridDraft) => void
	/**
	 * Settles the pending `draft` of the cell. A `null` refusal accepts it, and
	 * the draft leaves the store. A refusal stages the draft again, with its
	 * error, and `reopen` sets its mark. A refusal with no error stages the
	 * draft again without a message. A refused new row does that for each cell
	 * that the consumer did not name. It returns `false`, and changes nothing, when
	 * the cell no longer holds this pending draft.
	 */
	settle: (
		rowKey: GridDraftKey,
		columnId: string | number,
		draft: GridDraft,
		refusal: { error: string | undefined; reopen: boolean } | null,
	) => boolean
	/**
	 * Removes each staged draft that `match` names, and returns the count. A
	 * pending draft stays, because its commit is in flight.
	 */
	drop: (
		match: (rowKey: GridDraftKey, columnId: string | number, draft: GridDraft) => boolean,
	) => number
}

/**
 * A new staged draft of `value`, against the row object `row`, with no error
 * and no reopen mark. @internal
 */
export function newDraft(value: unknown, row: unknown): GridDraft {
	return { value, first: value, status: 'staged', row, error: undefined, reopened: false }
}

/**
 * The kind of the editor of a cell that has a draft. The first value that the
 * draft held decides it, else the value in the row that the draft was staged
 * against. It does not change while the draft lives. Thus a cleared field and a
 * new value of the row keep the editor that the user types in. It is
 * `undefined` with no draft, or with no value to read. @internal
 */
export function draftKind(
	draft: GridDraft | undefined,
	column: { field?: PropertyKey },
): EditorKind | undefined {
	const value =
		draft?.first ?? fieldValue(draft?.row as Record<PropertyKey, unknown> | undefined, column)

	return value == null ? undefined : inferEditorKind(value)
}

/**
 * The kind of the editor of a cell: the kind of its draft ({@link draftKind}),
 * else of its value. A cell with neither takes the kind of its column from
 * `columnKind`, so a cleared number cell keeps its number editor. @internal
 */
export function cellKind<C extends { field?: PropertyKey }>(
	draft: GridDraft | undefined,
	value: unknown,
	column: C,
	columnKind: (column: C) => EditorKind,
): EditorKind {
	return draftKind(draft, column) ?? (value == null ? columnKind(column) : inferEditorKind(value))
}

/** The records of a {@link GridDraftStore}, keyed by row and then by column. @internal */
type DraftRows = Map<GridDraftKey, Map<string | number, GridDraft>>

/** The inner map of `outer` at `key`, created empty when it is absent. @internal */
function getRow<V>(
	outer: Map<GridDraftKey, Map<string | number, V>>,
	key: GridDraftKey,
): Map<string | number, V> {
	return getOrCompute(outer, key, () => new Map())
}

/**
 * Writes `value` as the draft of a cell, when `accepts` takes the write. A
 * keystroke rewrites the cell's record in place, so typing allocates nothing
 * per key, and the record is looked up once. A pending record takes no
 * write. A reopened record takes one without `accepts`, because the refusal
 * holds its cell open. @internal
 */
function writeDraft(
	rows: DraftRows,
	cell: { rowKey: GridDraftKey; columnId: string | number },
	write: { value: unknown; snapshot: unknown },
	accepts: (rowKey: GridDraftKey, columnId: string | number) => boolean,
): void {
	const draft = rows.get(cell.rowKey)?.get(cell.columnId)

	if (draft) {
		if (draft.status === 'pending') return

		if (!draft.reopened && !accepts(cell.rowKey, cell.columnId)) return

		draft.value = write.value

		draft.first ??= write.value

		draft.error = undefined

		return
	}

	if (!accepts(cell.rowKey, cell.columnId)) return

	getRow(rows, cell.rowKey).set(cell.columnId, newDraft(write.value, write.snapshot))
}

/**
 * Removes the closed records from `rows`, and returns their values. A pending
 * record is in flight, so it stays. A reopened record stays while its cell is
 * closed. When the session holds its cell, the mark goes. @internal
 */
function takeClosed(
	rows: DraftRows,
	closed: (rowKey: GridDraftKey, columnId: string | number) => boolean,
): DraftRows {
	const taken: DraftRows = new Map()

	for (const [rowKey, row] of rows) {
		for (const [columnId, draft] of row) {
			if (draft.status === 'pending') continue

			if (!closed(rowKey, columnId)) {
				draft.reopened = false

				continue
			}

			if (draft.reopened) continue

			getRow(taken, rowKey).set(columnId, draft)

			row.delete(columnId)
		}

		if (row.size === 0) rows.delete(rowKey)
	}

	return taken
}

/** Removes the staged records that `match` names, and returns the count. @internal */
function dropMatching(
	rows: DraftRows,
	match: (rowKey: GridDraftKey, columnId: string | number, draft: GridDraft) => boolean,
): number {
	let dropped = 0

	for (const [rowKey, row] of rows) {
		for (const [columnId, draft] of row) {
			if (draft.status === 'pending' || !match(rowKey, columnId, draft)) continue

			row.delete(columnId)

			dropped++
		}

		if (row.size === 0) rows.delete(rowKey)
	}

	return dropped
}

/**
 * Builds an empty {@link GridDraftStore}. `accepts` answers whether the
 * session holds a cell open, and the store ignores a write to any other cell.
 * @internal
 */
export function createDraftStore(
	accepts: (rowKey: GridDraftKey, columnId: string | number) => boolean,
): GridDraftStore {
	const rows: DraftRows = new Map()

	return {
		stage: (rowKey, columnId, value, row) =>
			writeDraft(rows, { rowKey, columnId }, { value, snapshot: row }, accepts),
		unstage: (rowKey, columnId) => {
			const row = rows.get(rowKey)

			if (row?.get(columnId)?.status === 'pending') return

			row?.delete(columnId)

			if (row?.size === 0) rows.delete(rowKey)
		},
		unstageRow: (rowKey) => {
			const row = rows.get(rowKey)

			if (!row) return

			for (const [columnId, draft] of row) if (draft.status !== 'pending') row.delete(columnId)

			if (row.size === 0) rows.delete(rowKey)
		},
		read: (rowKey, columnId) => rows.get(rowKey)?.get(columnId),
		readRow: (rowKey) => rows.get(rowKey),
		take: (closed) => takeClosed(rows, closed),
		pend: (rowKey, columnId, draft) => {
			draft.status = 'pending'

			draft.error = undefined

			draft.reopened = false

			getRow(rows, rowKey).set(columnId, draft)
		},
		settle: (rowKey, columnId, draft, refusal) => {
			const row = rows.get(rowKey)

			if (row?.get(columnId) !== draft || draft.status !== 'pending') return false

			if (refusal === null) {
				row.delete(columnId)

				if (row.size === 0) rows.delete(rowKey)

				return true
			}

			draft.status = 'staged'

			draft.error = refusal.error

			draft.reopened = refusal.reopen

			return true
		},
		drop: (match) => dropMatching(rows, match),
	}
}

/** The kinds of focusable content of an editor, in preference order. */
const EDITOR_CONTROLS = ['input', 'select', 'textarea', 'button', '[tabindex]']

/**
 * Selector for the part of a cell that holds its editor. The display content
 * of a data cell is beside it, inert and out of sight. @internal
 */
const EDIT_SLOT = '[data-slot="grid-edit-slot"]'

/**
 * The control that takes the focus of the editor in `host`, or `null` for none.
 * The control is the first one of the first kind that the editor holds: an
 * input wins over a button that comes before it. A control that cannot take
 * focus is not one, such as a disabled or a hidden input. Nor is a control in
 * the display content beside the editor. The host is a cell, the host of the
 * editor in it, or a field of the edit overlay. Only a cell has an edit slot.
 * @internal
 */
export function findEditorControl(host: Element | null): HTMLElement | null {
	const slot = host?.querySelector(EDIT_SLOT) ?? host

	const controls = Array.from(
		slot?.querySelectorAll<HTMLElement>(EDITOR_CONTROLS.join(', ')) ?? [],
	).filter(isControl)

	for (const kind of EDITOR_CONTROLS) {
		const control = controls.find((element) => element.matches(kind))

		if (control) return control
	}

	return null
}

/**
 * The elements whose own Enter does something native: a button or link
 * activates, a text area breaks the line, and a select opens. The session's
 * Enter leaves them alone. The inline listbox's trigger is a button, so it
 * keeps the Enter that opens it. @internal
 */
export const NATIVE_ENTER = 'button, a[href], textarea, select, [contenteditable="true"]'

/**
 * Whether `node` is inside `grid`, the grid's `role="grid"` tab stop. The
 * nearest `role="grid"` ancestor of the node must be `grid` itself. A grid
 * nested in a detail row of this one is therefore another grid.
 *
 * @internal
 */
export function inGrid(node: Element | null, grid: HTMLElement | null): boolean {
	return grid !== null && node?.closest(GRID_ROLE) === grid
}

/** Whether `element` is another radio of the set of `target`, which is one Tab stop. */
function sharesRadioSet(element: HTMLElement, target: Element): boolean {
	return (
		element !== target &&
		element instanceof HTMLInputElement &&
		target instanceof HTMLInputElement &&
		element.type === 'radio' &&
		target.type === 'radio' &&
		target.name !== '' &&
		element.name === target.name &&
		element.form === target.form
	)
}

/**
 * Whether Tab from `target` stays inside its editing cell. That is so when
 * the editor has a tabbable element after the one that holds `target`, or one
 * before it for Shift+Tab. The browser then moves focus there. Only Tab from
 * the last element, or Shift+Tab from the first, leaves the cell. A single
 * control therefore always leaves it (WCAG 2.1.1). So does a set of radios,
 * because Tab from one of them skips the others.
 *
 * @remarks The display content beside the editor is inert, so the browser
 * skips its controls and they do not count. The open panel of a listbox puts
 * focus guards in the cell, beside its portal. They are not controls of the
 * editor. A Tab in the panel closes it and acts from the trigger (see
 * `pressOrigin`), so the guards must not keep that Tab in the cell.
 * @internal
 */
export function tabStaysInCell(target: Element, backward: boolean): boolean {
	const tabbables = getTabbableElements(target.closest(EDIT_SLOT)).filter(
		(element) =>
			!element.hasAttribute('data-floating-ui-focus-guard') && !sharesRadioSet(element, target),
	)

	const index = tabbables.findIndex((el) => el.contains(target))

	if (index < 0) return false

	return backward ? index > 0 : index < tabbables.length - 1
}

/** Whether a coord names this cell; a null coord names none. @internal */
export function pointsAt(coord: GridActiveEdit | null, cell: GridActiveEdit): boolean {
	return coord !== null && coord.rowKey === cell.rowKey && coord.columnId === cell.columnId
}

/** Whether two coords name the same cell; two null coords do too. @internal */
export function sameCell(a: GridActiveEdit | null, b: GridActiveEdit | null): boolean {
	return a === b || (b !== null && pointsAt(a, b))
}

/**
 * Whether a cell's editor is open. Its row is in the editable set and, when a
 * cell-scoped session holds that row, the session's cell is this one. A session
 * narrows the one row it sits on and no other. A row the consumer opens beside
 * it reads row-shaped, every editable cell at once, as does every row while no
 * session runs.
 *
 * @remarks This is the module's one definition of "editing here". Three
 * questions read it. Which cell mounts an editor. Which editor takes focus
 * after an entry. Which staged drafts a commit sweep must
 * flush: the cells this stops holding for. One predicate answering all three
 * keeps an editor's lifetime and its value's commit in step. @internal
 */
export function isCellEditing(args: {
	rowKey: string | number
	columnId: string | number
	editableRows: ReadonlySet<string | number>
	activeEdit: GridActiveEdit | null
}): boolean {
	if (!args.editableRows.has(args.rowKey)) return false

	const active = args.activeEdit

	// A session narrows its own row. Any other row in the set belongs to the
	// consumer's binding, which names rows and never cells, so it stays whole.
	if (active === null || active.rowKey !== args.rowKey) return true

	return pointsAt(active, args)
}

/** The error a refused cell shows when the consumer gives none. @internal */
export const COMMIT_REFUSED = 'Change not saved'

/** How the promise of a sink settled: the value it resolved to, or the reason it rejected. @internal */
export type SinkOutcome = { value: unknown } | { reason: unknown }

/**
 * Calls `settle` with the outcome of `result`, the promise that a sink
 * returned, when it settles. The call goes through `runMounted` (see
 * `useMountRunner`). Thus a promise that settles while a hidden `<Activity>`
 * holds the grid settles when the grid shows again, and a promise that settles
 * after the grid unmounts calls nothing. @internal
 */
export function trackSink(
	result: PromiseLike<unknown>,
	runMounted: (work: () => void) => void,
	settle: (outcome: SinkOutcome) => void,
): void {
	result.then(
		(value) => runMounted(() => settle({ value })),
		(reason: unknown) => runMounted(() => settle({ reason })),
	)
}

/** A column as the new-row slot reads it. @internal */
type NewRowColumn = EditableColumn & { id: string | number; field?: PropertyKey }

/**
 * The new-row slot as its add and its editors read it (see {@link collectNewRow}).
 * @internal
 */
export type NewRowEntry = {
	/** The drafts of the slot, by column id, also a draft with no value. */
	drafts: ReadonlyMap<string | number, GridDraft> | undefined
	/** The draft row that `validate` and `onRowAdd` read, by `field` or column id. */
	values: Record<string, unknown>
	/** The cells of `values`, with their records, in column order. */
	cells: { column: NewRowColumn; draft: GridDraft }[]
}

/**
 * The values of the new-row slot, from its drafts. `values` maps the `field`
 * of each editable column to its drafted value, or the column id when the
 * column has no `field`. It holds only the cells with a value (see
 * {@link isBlankDraft}), in column order. `values` is also the draft row
 * that `validate` reads. `cells` lists the same cells with their records.
 * @internal
 */
export function collectNewRow(
	drafts: ReadonlyMap<string | number, GridDraft> | undefined,
	columns: readonly NewRowColumn[],
): NewRowEntry {
	const values: Record<string, unknown> = {}

	const cells: NewRowEntry['cells'] = []

	for (const column of columns) {
		const draft = drafts?.get(column.id)

		if (!draft || !isColumnEditable(column) || isBlankDraft(draft.value)) continue

		values[String(column.field ?? column.id)] = draft.value

		cells.push({ column, draft })
	}

	return { drafts, values, cells }
}

/**
 * The error of each refused cell of a settled commit, keyed by column id. A
 * rejection refuses each cell of `drafted`, with the reason's `message` when
 * that is a non-empty string, else {@link COMMIT_REFUSED}. A resolved list
 * refuses each cell that it names and that `takes` accepts. Any other name
 * changes nothing. An empty or absent list accepts the commit.
 *
 * @remarks A batch of data rows takes a name of its own row and of one of its
 * drafts. The new-row slot takes a name of any editable column, also one with
 * no draft, and ignores the row. @internal
 */
export function readRefusals(
	outcome: SinkOutcome,
	drafted: Iterable<string | number>,
	takes: (refusal: { rowKey?: string | number; columnId: string | number }) => boolean,
): Map<string | number, string> {
	const refused = new Map<string | number, string>()

	if ('reason' in outcome) {
		const message = (outcome.reason as { message?: unknown } | null)?.message

		const error = typeof message === 'string' && message !== '' ? message : COMMIT_REFUSED

		for (const columnId of drafted) refused.set(columnId, error)

		return refused
	}

	const refusals: { rowKey?: string | number; columnId: string | number; error?: string }[] =
		Array.isArray(outcome.value) ? outcome.value : []

	for (const refusal of refusals) {
		if (takes(refusal)) refused.set(refusal.columnId, refusal.error || COMMIT_REFUSED)
	}

	return refused
}
