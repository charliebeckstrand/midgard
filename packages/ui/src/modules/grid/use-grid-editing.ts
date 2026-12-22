'use client'

import type {
	FocusEvent as ReactFocusEvent,
	KeyboardEvent as ReactKeyboardEvent,
	RefObject,
} from 'react'
import { useCallback, useLayoutEffect, useMemo, useReducer, useState } from 'react'
import { announce } from '../../core/announcer'
import { useControllable } from '../../hooks/use-controllable'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { PHONE_QUERY } from '../../utilities/media-query'
import type { GridEditingSession, GridSettleControls } from './context'
import type { GridPasteOutcome } from './engine/grid-announcements'
import { describeHeld } from './engine/grid-announcements'
import { EMPTY_SET } from './engine/grid-constants'
import type { Coord } from './engine/grid-cursor/position'
import type { GridFillCell, GridPasteCell } from './engine/grid-edit/commit'
import { findRefusal } from './engine/grid-edit/commit'
import { columnInUse, firstEditorCell } from './engine/grid-edit/focus'
import type { GridHistoryStep } from './engine/grid-edit/history'
import { createEditSession } from './engine/grid-edit/session'
import type { CrossRowEntry } from './engine/grid-edit/transition'
import {
	crossRowEntry,
	initialSessionRow,
	moveSessionRow,
	readInitialCell,
} from './engine/grid-edit/transition'
import type { GridActiveEdit, GridDraftKey } from './engine/grid-edit/utilities'
import {
	NEW_ROW_KEY,
	createDraftStore,
	inferEditorKind,
	isCellEditing,
	isColumnEditable,
	pointsAt,
	sameCell,
} from './engine/grid-edit/utilities'
import { resolveNewRow } from './engine/grid-new-row'
import type { GridRowStep } from './engine/grid-range/range'
import type { GridEditSource } from './grid-data-types'
import type { GridCellChange, GridEditableOptions } from './grid-editing-types'
import type { GridColumn } from './types'
import { useActiveCell } from './use-grid-active-cell'
import { useGridCellBinding } from './use-grid-cell-binding'
import { useGridColumnSamples } from './use-grid-column-samples'
import { useCommitOn } from './use-grid-commit-on'
import { useGridEditFocus } from './use-grid-edit-focus'
import { useGridEditHistory } from './use-grid-edit-history'
import { useGridEditKeys } from './use-grid-edit-keys'
import { useGridEditLeave } from './use-grid-edit-leave'
import { useGridEditSweep } from './use-grid-edit-sweep'
import { useGridEditWrites } from './use-grid-edit-writes'
import { useGridEditingWarnings } from './use-grid-editing-warnings'
import type { GridNewRowApi } from './use-grid-new-row'
import { useGridNewRow } from './use-grid-new-row'
import type { GridPasteLine } from './use-grid-paste-rows'
import { useGridPasteRows } from './use-grid-paste-rows'

/** The editing layer's surface, consumed by {@link useGridEditCursor}. @internal */
export type GridEditingApi = {
	session: GridEditingSession
	/**
	 * Opens the named cell for editing and focuses its editor once that mounts:
	 * the grid-owned entry behind `session: 'managed'`. Under row scope the
	 * cell names the row to open. An entry on a cell whose editor is already open
	 * only moves focus into that editor, and a `seed` replaces its draft. Under
	 * `scope: 'cell'` it re-points the session: the cell it leaves
	 * commits, and a previous row leaves the set. A transition that changes which
	 * rows edit goes through the controllable set, so `onRowsChange` reports it. A
	 * move between cells of one row leaves that set alone. A `seed` opens the
	 * editor with that value in place of the cell's own (type-to-edit). Under a
	 * controlled `cell` the entry only asks. The move and its rows write
	 * wait until the consumer applies the cell.
	 */
	enterEdit: (rowKey: string | number, columnId: string | number, seed?: string | number) => void
	/**
	 * The session's keys, layered onto the grid `<table>`'s key handler by
	 * {@link useGridEditCursor}. Escape abandons the session. From an open editor,
	 * Enter commits and moves down, and F2 commits and stays. Tab and Shift+Tab
	 * move between the controls of one cell first, and past the last control
	 * they commit and move along the row. Every editor (inferred input, listbox,
	 * `editCell` slot) therefore inherits the keys without wiring of its own.
	 * `undefined` unless the grid owns the session (`session: 'managed'`).
	 */
	sessionKeys: ((event: ReactKeyboardEvent<HTMLTableElement>) => void) | undefined
	/**
	 * The undo and redo keys, layered onto the grid `<table>`'s key handler by
	 * {@link useGridEditCursor} under either session. They act on the tab stop only,
	 * so an open editor keeps its own text undo. `undefined` unless
	 * {@link GridEditableOptions.history} is on.
	 */
	historyKeys: ((event: ReactKeyboardEvent<HTMLTableElement>) => void) | undefined
	/**
	 * One step through the history, for the grid's `ref` handle
	 * ({@link GridHandle}). It returns whether it wrote a cell, and it leaves
	 * the cursor where it is. With the history off, it does nothing.
	 */
	stepHistory: (step: GridHistoryStep) => boolean
	/**
	 * Writes the text of a paste into its cells, as one save, for the paste,
	 * clear, and cut handlers of {@link useGridEditCursor}. The outcome names
	 * the write in its announcement, which comes back. A `quiet` write does not
	 * speak it. Present under `editable.session: 'managed'` only.
	 */
	pasteCells:
		| ((
				cells: readonly GridPasteCell[],
				outcome: GridPasteOutcome,
				quiet?: boolean,
		  ) => string | null)
		| undefined
	/**
	 * Adds the lines of a paste after the last data row through the new-row
	 * slot (see {@link useGridPasteRows}). `lead` is the message of the cells
	 * that the paste wrote. Present while the grid shows the slot.
	 */
	pasteRows: ((lines: readonly GridPasteLine[], lead: string | null) => Promise<void>) | undefined
	/**
	 * Writes the values of a fill into their cells, as one save, for the fill
	 * of {@link useGridEditCursor}. Present under `editable.session: 'managed'` only.
	 */
	fillCells: ((cells: readonly GridFillCell[]) => void) | undefined
	/**
	 * The session's commit on leave, layered onto the grid `<table>`'s focus
	 * handlers by {@link useGridEditCursor}. `blur` reads each focus move out of an
	 * editor, or out of the grid, against `commitOn`. When the move leaves what
	 * that policy watches, it commits the session. A move into a floating
	 * surface of an editor, to the settle controls, or into the row form does
	 * not leave, and nor does a window blur (see
	 * {@link GridEditableOptions.commitOn}). `focus` tells a surface that the grid
	 * renders from an unrelated element, through the React tree. `undefined`
	 * unless the grid owns the session, `commitOn` is not `'explicit'`, and no
	 * phone overlay edits the session.
	 */
	sessionLeave:
		| {
				blur: (event: ReactFocusEvent<HTMLTableElement>) => void
				focus: (event: ReactFocusEvent<HTMLTableElement>) => void
		  }
		| undefined
	/** The new-row slot ({@link GridEditableOptions.newRow}). */
	newRow: Pick<GridNewRowApi, 'session' | 'enter'>
}

/**
 * Gives a function that forces one render of the component. The callbacks
 * that call it list it as a dependency. The React Compiler does not read the
 * dispatch of a `useReducer` as stable when the destructure leaves out the
 * state, so an unlisted dispatch makes the compiler skip the hook.
 *
 * @internal
 */
function useForceRender(): () => void {
	const [, force] = useReducer((count: number) => count + 1, 0)

	return force
}

/**
 * Gives the kind of the form of an expanded row. A phone shows the form in its
 * overlay, or in a drawer where the phone edits in place. A wider screen shows
 * a sheet.
 *
 * @internal
 */
function formKind(
	phone: boolean,
	overlay: 'drawer' | 'sheet' | 'dialog' | false,
): 'drawer' | 'sheet' | 'dialog' {
	if (!phone) return 'sheet'

	return overlay === false ? 'drawer' : overlay
}

/**
 * Owns per-row inline editing: the editable rows (a controllable `Set<key>`,
 * consumer-driven by default) and the staged drafts of cells in those rows. A
 * row in the set renders all its editable cells as editors at once. Each edit
 * stages into the {@link GridDraftStore} of the session, with no grid render
 * for each keystroke. A row leaves the set on the consumer's save action, or on
 * a grid-owned session exit under `session: 'managed'` (Enter in an editor
 * saves, Escape abandons). Under cell scope, a row that the consumer opened
 * stays in the set on such an exit. As a row leaves, its drafts flush as a
 * single {@link GridCellChange} batch through `onCommit`, dropping unchanged and
 * invalid cells. Inert without a `config`, so a read-only grid pays nothing.
 *
 * A grid-owned session under `scope: 'cell'` narrows to one cell. The row still
 * enters the set, but only the active cell mounts an editor. Entering another
 * cell re-points the session and flushes the cell it leaves, so each batch
 * carries one change. Both scopes read one predicate for what is open,
 * {@link isCellEditing}; the flush sweep commits whatever it stops holding for.
 *
 * The drafts belong to the session, in one {@link GridDraftStore} keyed by
 * cell. A draft lives while its cell is open. An editor that unmounts, for
 * virtualization, a page change, a hidden column, or grouping, neither commits
 * nor drops it. An editor that mounts again shows it. A row that left the
 * grid's data when its session closes commits against the row snapshot that
 * each draft keeps. A write to a cell that the session closed is ignored.
 * An async `onCommit` holds its batch's drafts in the same store as pending
 * until the promise settles. A refused draft is staged again, with its error.
 *
 * The active cell is a controllable of its own (`cell`). Uncontrolled, the
 * grid writes it at event time, as before. Controlled, the grid only asks for
 * each move. A layout effect acts on each new value, from the grid or from the
 * consumer. It writes the rows that the value needs.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridEditing<T>({
	config,
	editSource,
	editSourceRef,
	rowKeysRef,
	cursorColumnsRef,
	tableRef,
	cellId,
	moveTo,
	seatNewRow,
	rowStep,
	readCursor,
}: {
	config: GridEditableOptions | undefined
	/**
	 * The grid's own rows and columns in this render. The render reads this
	 * value, and the event and effect paths read {@link editSourceRef}.
	 */
	editSource: GridEditSource<T>
	/** The grid's own rows and columns, which the commit path resolves against. */
	editSourceRef: RefObject<GridEditSource<T>>
	rowKeysRef: RefObject<(string | number)[]>
	/** The columns of the cursor: the visible columns, in display order. */
	cursorColumnsRef: RefObject<GridColumn<T>[]>
	/** The grid `<table>`, the tab stop that a session exit reseats focus on. */
	tableRef: RefObject<HTMLTableElement | null>
	/** The cursor's per-cell id deriver; locates the entered cell's editor to focus it. */
	cellId: (row: number, col: number) => string
	/** The cursor's clamped move, which the commit-and-move keys ride. */
	moveTo: (coord: Coord) => void
	/** The cursor's guarded seat on a column of the new-row slot, for a press on a cell of the slot. */
	seatNewRow: (col: number, control: boolean) => void
	/** The data row a number of rows away, over the rows that the cursor shows. */
	rowStep: GridRowStep
	/** The active cell of the cursor, in data row indexes, or `null` for none. Read at event time. */
	readCursor: () => Coord | null
}): GridEditingApi {
	// Grid-owned session lifecycle (enter on double-click / cursor Enter, exit on
	// an editor's Enter/Escape); the default 'manual' mode leaves it entirely to
	// the consumer.
	const managed = config?.session === 'managed'

	// Cell scope narrows a grid-owned session to the entered cell. It needs that
	// session: under 'manual' the consumer names a row and never a cell, so there
	// is no cell to narrow to and the row's editors all mount.
	const scopeRequested = config?.scope === 'cell'

	const cellScoped = managed && scopeRequested

	// A setting that the config makes inert fails silently. The warnings tell
	// the developer.
	useGridEditingWarnings({ config, managed, scopeRequested, cellScoped })

	const commitOn = useCommitOn(config?.commitOn, managed)

	// A phone edits in an overlay, at the rule of the DatePicker dialog. The
	// overlay commits only on its Save, so no commit on leave runs while it
	// shows.
	const phone = useMediaQuery(PHONE_QUERY)

	const overlayKind = config?.overlay ?? 'drawer'

	const overlay = config !== undefined && phone && overlayKind !== false ? overlayKind : null

	const form = formKind(phone, overlayKind)

	// The new-row slot, where the config can show it. Its cells always take a
	// write, so the draft store reads this at write time.
	const newRowPosition = resolveNewRow(config, managed)

	const newRowOpen = newRowPosition !== null

	// A consumer's `cell` decides each move of the session's cell. The
	// binding applies only where that cell exists.
	const controlled = cellScoped && config?.cell !== undefined

	// The cell the session opens with, from the binding's first value. Read once:
	// it seeds the uncontrolled state, and the row it needs seeds `defaultRows`.
	const [initial] = useState(() => readInitialCell(config, cellScoped, editSource))

	// The editable-row set is consumer-driven by default: the grid renders no
	// built-in entry and only reads the binding (a row-action button flips a
	// key). Under `session: 'managed'` the grid also writes it, through the
	// session callbacks below, so every entry/exit still emits `onRowsChange`.
	// An initial active cell opens its row with the default, so the mount reports
	// nothing. A controlled `rows` gets no such seed, and without the row the cell
	// stays closed.
	const [editableRowsRaw, setEditableRows] = useControllable<Set<string | number>>({
		value: config?.rows,
		defaultValue: () => {
			const base = config?.defaultRows ?? EMPTY_SET

			const cell = initial.cell

			return cell === null || base.has(cell.rowKey) ? base : new Set(base).add(cell.rowKey)
		},
		onValueChange: (next) => config?.onRowsChange?.(next ?? EMPTY_SET),
	})

	const editableRows = config === undefined ? EMPTY_SET : (editableRowsRaw ?? EMPTY_SET)

	// The last uncontrolled cross-row entry, until the transition effect sees
	// whether the rows binding applied it. State, because the render reads it:
	// the entry sets it with the cell and the rows, in one render.
	const [entry, setEntry] = useState<CrossRowEntry | null>(null)

	const {
		raw,
		setValue: setActiveCellValue,
		settled,
		setSettled,
		activeEdit,
	} = useActiveCell({
		config,
		cellScoped,
		controlled,
		initialCell: initial.cell,
		editableRows,
		editSource,
		entry,
	})

	// The session: the one mirror of the cell and the rows, and the one owner
	// of the state that its events share. The hook's own effects read
	// `activeEdit`: the commit sweep and the transition. The cells read the
	// session as a store, each subscribed to its own flag, so a move along a row
	// renders two cells rather than the whole window. The row of an initial
	// cell counts as acquired only when the grid seeded it into an uncontrolled
	// set that `defaultRows` lacked (see `initialSessionRow`).
	const [session] = useState(() => createEditSession(initialSessionRow(initial.cell, config)))

	// Seat the resolved coord and rows for the cells that render in this pass.
	// The other cells hear of them as the commit point below commits them. An
	// uncontrolled move reached the session at event time already, so the seat
	// is a no-op for it. The events do not read a seated value: React can yield
	// before it commits this render, or drop it.
	session.seat(activeEdit, editableRows)

	// Whether the session holds the cell open now, read at event time.
	const isOpen = session.isOpen

	const intl = useIntl()

	// The sinks, read as stable events, so a new callback does not run the sweep
	// again. Whether `onCommit` is present stays in the deps: a sink that went
	// with its binding commits nothing, and nothing is announced.
	const hasCommit = config?.onCommit !== undefined

	const sendCommit = useStableEvent((changes: GridCellChange[]) => config?.onCommit(changes))

	const sendReject = useStableEvent((refused: GridCellChange[]) => config?.onReject?.(refused))

	// The undo history, when the config turns it on.
	const history = useGridEditHistory(config?.history, config?.onHistoryChange)

	// The session's drafts, keyed by cell. The session owns them, not the
	// editors: a draft lives while its cell is open, mounted or not. The store
	// has no subscribers, so staging never re-renders the grid. It takes a
	// write only for a cell that is open now, or that the last sweep saw open.
	// A later write, such as a blur after a save, is too late to commit.
	//
	// The store calls the predicate only when a value stages: from an editor
	// event, a blur, or the effect of a typed entry. It never stages during
	// render, so the predicate is a stable event.
	const accepts = useStableEvent((rowKey: GridDraftKey, columnId: string | number) =>
		rowKey === NEW_ROW_KEY
			? session.newRowOpen()
			: isOpen(rowKey, columnId) ||
				isCellEditing({
					rowKey,
					columnId,
					editableRows: session.swept().rows,
					activeEdit: session.swept().cell,
				}),
	)

	const [drafts] = useState(() => createDraftStore(accepts))

	const stageDraft = drafts.stage

	// A drop changes the value that the open editor of a cell shows, so the cells
	// hear of it.
	const unstageDraft = useCallback(
		(rowKey: GridDraftKey, columnId: string | number) => {
			drafts.unstage(rowKey, columnId)

			session.notify()
		},
		[drafts, session],
	)

	const readDraft = drafts.read

	const columnSample = useGridColumnSamples(config !== undefined, editSource, session)

	const columnKind = useCallback(
		(column: { field?: PropertyKey }) => inferEditorKind(columnSample(column.field)),
		[columnSample],
	)

	// Whether the cell's commit is in flight. Such a cell cannot open.
	const isPending = useCallback(
		(rowKey: string | number, columnId: string | number) =>
			drafts.read(rowKey, columnId)?.status === 'pending',
		[drafts],
	)

	// The focus intents of an entry, the reseat on a session exit, and where
	// focus returns as the session on a row ends.
	const {
		reseatingRef,
		placeOrigin,
		claimFocus,
		reseat,
		focusTarget,
		returnFocus,
		returnToCell,
		settleFocus,
		focusOpenEditor,
	} = useGridEditFocus({
		editableRows,
		activeEdit,
		session,
		tableRef,
		rowKeysRef,
		cursorColumnsRef,
		cellId,
		moveTo,
	})

	const newRow = useGridNewRow<T>({
		config,
		managed,
		position: newRowPosition,
		drafts,
		notify: session.notify,
		editSourceRef,
		cursorColumnsRef,
		tableRef,
		reseat,
		cellId,
		moveTo,
		seatNewRow,
	})

	const pasteRows = useGridPasteRows<T>({
		position: newRowPosition,
		editSourceRef,
		columnSample,
		submitRow: newRow.submitRow,
		holdsEntry: newRow.holdsEntry,
		stageRow: newRow.stageRow,
	})

	// Forces the render that tells an applied request from a declined one.
	const bump = useForceRender()

	// Asks a controlled binding for a move: it reports the cell, and the session
	// records what the move needs once the consumer applies it. `exit` names the
	// row of an exit on the way, and whether the exit closes that row. The counter
	// forces the render that settles it.
	const requestCell = useCallback(
		(
			next: GridActiveEdit | null,
			exit?: { rowKey: string | number; closes: boolean; discard: boolean; reseat: boolean },
		) => {
			session.ask(next, exit)

			setActiveCellValue(next)

			bump()
		},
		[session, setActiveCellValue, bump],
	)

	// Writes the session's cell for a move the grid makes. Uncontrolled, the move
	// lands now: the state, the store, and the report, ahead of any rows write.
	// Controlled, the grid only asks, and the transition effect acts on the move
	// once the consumer applies it.
	const writeActiveCell = useCallback(
		(next: GridActiveEdit | null) => {
			if (sameCell(session.cell(), next)) return

			if (controlled) {
				requestCell(next)

				return
			}

			session.move(next)

			setActiveCellValue(next)
		},
		[controlled, requestCell, setActiveCellValue, session],
	)

	const enterEdit = useCallback(
		(rowKey: string | number, columnId: string | number, seed?: string | number) => {
			// An entry edits in place, so no row stays in the form. A row that closed
			// keeps its mark for a refused save, and that mark goes too.
			session.setExpanded(null)

			const active = session.cell()

			const editableRows = session.openRows()

			// A cell-scoped session names one cell and holds one row; row scope names
			// no cell and leaves the rows the consumer put in the set alone.
			const entering = cellScoped ? { rowKey, columnId } : null

			// Entering changes nothing when the session already sits where it points:
			// this cell under cell scope, this row under row scope, where the whole
			// row opens at once. `isCellEditing` cannot answer this, because it is the
			// mount question: it holds for every cell of a row the consumer opened,
			// so it would refuse to narrow one. A session that has not started is not
			// a reason to decline starting it.
			const here = entering ? pointsAt(active, entering) : editableRows.has(rowKey)

			// A cell whose commit is in flight cannot open, so no second batch for
			// it can start before the first settles.
			if (isPending(rowKey, columnId)) return

			session.intend({ rowKey, columnId }, seed)

			session.setOrigin(rowKey, { cell: { rowKey, columnId } })

			// The editor of the cell is open, so the entry only moves focus into it.
			// The editor claims the intents as it takes the focus, with a typed
			// character in place of its draft.
			if (here) {
				focusOpenEditor(rowKey, columnId)

				return
			}

			// A controlled binding decides the move. The rows it needs follow once
			// the consumer applies the cell, so a declined move writes nothing.
			if (controlled) {
				writeActiveCell(entering)

				return
			}

			const move = moveSessionRow(session.sessionRow(), rowKey, editableRows)

			// Row scope names no cell, so it leaves no row behind.
			const leaving = entering ? move.leaving : null

			// A controlled `rows` can decline the row that this entry opens. Record
			// where the session was, so that a decline puts it back there.
			setEntry(crossRowEntry(entering, active, editableRows, session.sessionRow()))

			session.holdRow(move.row)

			// The cell goes first, then the rows: `onCellChange` reports ahead of
			// the `onRowsChange` that opens its row.
			writeActiveCell(entering)

			// The set is unchanged when the session moves along one row, or moves off a
			// borrowed row onto one already in the set. Writing it anyway would
			// announce a transition that never happened, because a new `Set` is a new
			// value to the controllable, equal or not.
			if (leaving === null && editableRows.has(rowKey)) return

			// A controlled `rows` that declines this write renders nothing, and the
			// focus intent drops only after a render. This one goes in the same batch
			// as an accepted write.
			bump()

			setEditableRows((prev) => {
				const next = new Set(prev ?? EMPTY_SET)

				// The row a cell-scoped session leaves exits the set, and the flush
				// sweep commits what it staged there.
				if (leaving !== null) {
					session.markClosed(leaving)

					next.delete(leaving)
				}

				return next.add(rowKey)
			})
		},
		[
			session,
			bump,
			cellScoped,
			controlled,
			focusOpenEditor,
			isPending,
			setEditableRows,
			writeActiveCell,
		],
	)

	// Drops the drafts that a discard abandons. A cell-scoped session abandons
	// the cell it sits on. The cells it visited before that one committed as it
	// left them, so their values are not the session's to discard. Row scope
	// drops the whole row's drafts. Neither asks which editors are mounted.
	const discardDrafts = useCallback(
		(rowKey: string | number, cell: GridActiveEdit | null) => {
			if (cell) {
				unstageDraft(rowKey, cell.columnId)

				return
			}

			drafts.unstageRow(rowKey)

			session.notify()
		},
		[drafts, session, unstageDraft],
	)

	// Whether the row stays open as a session on one of its cells ends. Under
	// cell scope the session ends the cell alone, and takes away only a row that
	// it opened itself. The consumer closes a row that the consumer opened.
	const keepsRow = useCallback(
		(rowKey: string | number) => cellScoped && !session.acquiredRows().has(rowKey),
		[cellScoped, session],
	)

	const [leaves, setLeaves] = useState(0)

	// Ends one cell of a row that stays open (see `keepsRow`). A save marks the
	// cell for the sweep, because the cell is open again with its row.
	const endCell = useCallback(
		(cell: GridActiveEdit, outcome: 'save' | 'discard') => {
			if (outcome === 'discard') unstageDraft(cell.rowKey, cell.columnId)
			else setLeaves(session.leaveCell(cell))

			session.releaseRow(cell.rowKey)

			session.notify()
		},
		[session, unstageDraft],
	)

	// The exit of the session from one cell of a row that stays open. A
	// controlled binding that holds the cell gets the request first.
	const exitCell = useCallback(
		(cell: GridActiveEdit, outcome: 'save' | 'discard', reseatFocus: boolean) => {
			const held = pointsAt(session.cell(), cell)

			if (held && controlled) {
				requestCell(null, {
					rowKey: cell.rowKey,
					closes: false,
					discard: outcome === 'discard',
					reseat: reseatFocus,
				})

				session.onLand(() => endCell(cell, outcome))

				return
			}

			// Focus moves first, so a value that the editor stages on blur is in the
			// draft (see `exitRow`).
			if (reseatFocus) returnToCell(cell)

			endCell(cell, outcome)

			if (held) writeActiveCell(null)
		},
		[session, controlled, requestCell, endCell, returnToCell, writeActiveCell],
	)

	/**
	 * Ends a grid-owned session on `rowKey` and closes the row. It reseats focus
	 * on the grid's tab stop and drops the row from the set. The flush sweep then
	 * commits the editors that closed with it. `'discard'` drops the session's
	 * staged values ahead of the sweep, so it finds nothing left to emit. Under a
	 * controlled `cell`, an exit from the held cell waits for the consumer to
	 * apply `null`; the transition effect then does all of this. A commit on leave
	 * passes `reseatFocus: false`, because focus already went where the user
	 * sent it.
	 */
	const exitRow = useCallback(
		(rowKey: string | number, outcome: 'save' | 'discard', reseatFocus: boolean) => {
			// The active cell only concerns this call when it sits on this row.
			const active = session.cell()

			const cell = active?.rowKey === rowKey ? active : null

			if (cell && controlled) {
				requestCell(null, {
					rowKey,
					closes: true,
					discard: outcome === 'discard',
					reseat: reseatFocus,
				})

				return
			}

			// Reseat focus ahead of the discard, not after. An editor blurred on the
			// way out can stage one last value; `NumberInput` commits its typed text
			// there. That write must not outlive the values being dropped.
			if (reseatFocus) returnFocus(rowKey)

			if (outcome === 'discard') discardDrafts(rowKey, cell)

			session.releaseRow(rowKey)

			session.markClosed(rowKey)

			// Two things end a session, and each clears the coord its own way. This
			// exit is one. The other is a consumer withdrawing the row from under it,
			// which the derivation above catches: a coord off the set reads as no
			// session at all. The cell reports first, then the rows.
			if (cell) writeActiveCell(null)

			setEditableRows((prev) => {
				const next = new Set(prev ?? EMPTY_SET)

				next.delete(rowKey)

				return next
			})
		},
		[
			session,
			controlled,
			requestCell,
			discardDrafts,
			setEditableRows,
			writeActiveCell,
			returnFocus,
		],
	)

	// Ends a grid-owned session on `rowKey`. An exit from a cell gives its
	// `columnId`, and ends that cell alone when the row stays open (see
	// `keepsRow`). Any other exit closes the row.
	const exitSession = useCallback(
		(
			rowKey: string | number,
			outcome: 'save' | 'discard',
			reseatFocus: boolean,
			columnId?: string | number,
		) => {
			if (!session.openRows().has(rowKey)) return

			if (columnId !== undefined && keepsRow(rowKey))
				exitCell({ rowKey, columnId }, outcome, reseatFocus)
			else exitRow(rowKey, outcome, reseatFocus)
		},
		[session, keepsRow, exitCell, exitRow],
	)

	// Commits a row that focus leaves. In a row that stays open, the leave ends
	// the held cell, else each cell that holds a draft.
	const leaveRow = useCallback(
		(rowKey: string | number) => {
			const held = session.cell()

			const columnIds =
				held?.rowKey === rowKey ? [held.columnId] : [...(drafts.readRow(rowKey)?.keys() ?? [])]

			if (!keepsRow(rowKey)) exitSession(rowKey, 'save', false)
			else for (const columnId of columnIds) exitSession(rowKey, 'save', false, columnId)
		},
		[session, drafts, keepsRow, exitSession],
	)

	// Whether a save of the open cells of `rowKey` holds back, because
	// `validate` refuses one of them. With a `columnId`, the save ends that cell
	// alone when the row stays open, so only that cell can hold it. The cell of
	// `entersId` stays open, so it cannot hold the save. The sweep would drop a
	// refused cell, so the session stays open with the editor and its message, as
	// Save of the phone overlay does (WCAG 3.3.1). The overlay moves the focus to
	// the refused field, which speaks its error. Here the press gets no visible
	// response and the focus does not move, so the error of the cell is spoken. A
	// leave cannot hold focus in the editor, so it does not ask: the sweep speaks
	// the cell that did not save.
	const holdsSave = useStableEvent(
		(rowKey: string | number, columnId?: string | number, entersId?: string | number) => {
			const only = columnId !== undefined && keepsRow(rowKey) ? columnId : undefined

			// A hidden column shows no editor and no message, so the reader cannot
			// fix its cell. It does not hold the save: it drops as on a leave.
			const shown = new Set(cursorColumnsRef.current.map((column) => String(column.id)))

			const open = [...(drafts.readRow(rowKey) ?? [])].filter(
				([id, draft]) =>
					draft.status === 'staged' &&
					shown.has(String(id)) &&
					isOpen(rowKey, id) &&
					id !== entersId &&
					(only === undefined || id === only),
			)

			const refusal = findRefusal(editSourceRef.current, rowKey, open)

			if (refusal) announce(describeHeld(intl, refusal.label, refusal.error), { assertive: true })

			return refusal !== null
		},
	)

	// The session's own exit, from its keys, its settle controls, and a slot's
	// `commit`. Each reseats focus on the tab stop. A save holds back while
	// `validate` refuses a cell that it closes (see `holdsSave`).
	const endSession = useCallback(
		(rowKey: string | number, outcome: 'save' | 'discard', columnId?: string | number) => {
			if (outcome === 'save' && holdsSave(rowKey, columnId)) return

			exitSession(rowKey, outcome, true, columnId)
		},
		[exitSession, holdsSave],
	)

	// The commit sweep, its async batches, and the saves of the overlay that
	// wait for them.
	const { saveSession, settleDeclinedSaves, settleIdleSaves, trackBatch } = useGridEditSweep({
		cellScoped,
		reopensRow: !cellScoped || overlay !== null,
		editableRows,
		activeEdit,
		leaves,
		drafts,
		session,
		editSourceRef,
		setEditableRows,
		exitSession,
		bump,
		history,
		hasCommit,
		sendCommit,
		sendReject,
	})

	// The binding of the session's cell, which settles at the commit point below.
	const settleBinding = useGridCellBinding({
		controlled,
		settled,
		setSettled,
		activeEdit,
		initialUneditable: initial.uneditable,
		entry,
		setEntry,
		setActiveCellValue,
		setEditableRows,
		session,
		editSourceRef,
		bump,
		settleFocus,
		unstageDraft,
		keepsRow,
		endCell,
		settleDeclinedSaves,
	})

	// The commit point of the session, before paint and after each commit. It
	// commits the resolved cell and rows, and the cells that did not render in
	// this pass hear of them. It then settles the saves of the overlay whose
	// exit the consumer declined, and last the binding, which relies on that
	// settle. It runs on every commit, not keyed on the values: a render that
	// `bump` forces with equal values is how the binding sees a declined
	// request. React fires no event handler during a commit, so each event
	// reads the session as this point left it.
	useLayoutEffect(() => {
		session.commit({ cell: activeEdit, rows: editableRows, newRowOpen })

		settleIdleSaves()

		settleBinding(raw)
	})

	const { sessionKeys, sessionTarget } = useGridEditKeys({
		cellScoped,
		controlled,
		tableRef,
		rowKeysRef,
		cursorColumnsRef,
		session,
		moveTo,
		rowStep,
		reseat,
		isPending,
		enterEdit,
		endSession,
		holdsSave,
		keepsRow,
		newRowKeys: newRow.keys,
	})

	const sessionLeave = useGridEditLeave({
		commitOn,
		cellScoped,
		reseatingRef,
		session,
		sessionTarget,
		leaveRow,
	})

	// The settle controls a cell shows, decided here rather than in the cell. The
	// cell a cell-scoped session holds shows them. Under `'leaveEditor'` a move
	// away saves, so a save control is redundant and only discard shows.
	const settleControls = useCallback(
		(rowKey: string | number, columnId: string | number): GridSettleControls => {
			if (!cellScoped || !pointsAt(session.get(), { rowKey, columnId })) return 'none'

			return commitOn === 'leaveEditor' ? 'discard' : 'both'
		},
		[cellScoped, commitOn, session],
	)

	// Moves a cell-scoped session onto a refused cell that the refusal opened
	// beside it, as focus moves into its editor. Focus is already there, so the
	// entry leaves no focus intent.
	const resumeCell = useCallback(
		(rowKey: string | number, columnId: string | number) => {
			if (!cellScoped) return

			enterEdit(rowKey, columnId)

			session.dropIntents()
		},
		[cellScoped, enterEdit, session],
	)

	// Opens a row from a control in it, such as a pencil, as an entry on the
	// first editable cell of the row does. A cell whose commit is in flight cannot
	// open, so the entry goes past it. Focus goes into that cell's editor. As the
	// session on the row ends, focus returns to the control, not to the cell. A
	// row with no editable column has nothing to open.
	const editRow = useCallback(
		(rowKey: string | number) => {
			const columns = cursorColumnsRef.current.filter((column) => !isPending(rowKey, column.id))

			const cell = firstEditorCell(rowKey, columns)

			if (!cell) return

			enterEdit(cell.rowKey, cell.columnId)

			placeOrigin(rowKey)
		},
		[cursorColumnsRef, enterEdit, isPending, placeOrigin],
	)

	// A cell-scoped session leaves its cell as the form of `rowKey` opens. A cell
	// on another row commits, and a cell on this row widens to the row. A
	// controlled binding applies the `null` later, so the request marks it as a
	// widen, and the transition keeps the row open for the form.
	const leaveHeldCell = useCallback(
		(rowKey: string | number) => {
			const active = session.cell()

			if (active === null) return

			if (active.rowKey !== rowKey) {
				exitSession(active.rowKey, 'save', false, active.columnId)

				return
			}

			writeActiveCell(null)

			session.widen()
		},
		[session, exitSession, writeActiveCell],
	)

	// Opens a row in the form. The row opens whole, with no active cell, so the
	// field of each column stages into an open cell, and a discard drops them
	// all. A cell-scoped session leaves its cell first: a cell on another row
	// commits, and a cell on this row widens to the row. Focus goes into the
	// field of `columnId`. With no column, it goes into the field of the cell in
	// use on the row: the cell that the session holds, else the cell of the
	// cursor. Focus returns to the control that opened the form, or to the cell
	// of the cursor. Under a controlled binding the form waits until the consumer
	// applies the leave, so a declined leave opens nothing.
	const expandRow = useCallback(
		(rowKey: string | number, columnId?: string | number) => {
			const columns = cursorColumnsRef.current

			const active = session.cell()

			const target =
				columnId ??
				columnInUse(rowKey, {
					held: active,
					cursor: readCursor(),
					rowKeys: rowKeysRef.current,
					columns,
				})

			const named = columns.find((column) => column.id === target)

			const cell =
				named && isColumnEditable(named)
					? { rowKey, columnId: named.id }
					: firstEditorCell(rowKey, columns)

			if (!cell) return

			leaveHeldCell(rowKey)

			session.onLand(() => {
				session.setExpanded(rowKey)

				session.intendFocus(cell)

				if (columnId === undefined) placeOrigin(rowKey)
				else session.setOrigin(rowKey, { cell })

				if (session.openRows().has(rowKey)) return

				session.holdRow({ rowKey, acquired: true })

				bump()

				setEditableRows((prev) => new Set(prev ?? EMPTY_SET).add(rowKey))
			})
		},
		[
			session,
			bump,
			cursorColumnsRef,
			leaveHeldCell,
			placeOrigin,
			readCursor,
			rowKeysRef,
			setEditableRows,
		],
	)

	// The form ends its row through its own Save and Cancel. It sits beside the
	// table, so a focus move into it is not a leave of the session.
	const formLeave = useMemo(
		() => ({
			blur: (event: ReactFocusEvent<HTMLTableElement>) => {
				if (session.expanded() === null) sessionLeave.blur(event)
			},
			focus: sessionLeave.focus,
		}),
		[session, sessionLeave],
	)

	// Whether the session holds a cell: its editor is open, or it holds a draft.
	// A write that no session staged skips such a cell, because the session owns
	// it. An async write would put its own draft in place of the draft of the
	// session, and lock the open editor until its commit settles. A draft that
	// stays would write over the new value at its next save.
	const held = useStableEvent(
		(rowKey: string | number, columnId: string | number) =>
			drafts.read(rowKey, columnId) !== undefined || isOpen(rowKey, columnId),
	)

	const { pasteCells, fillCells, stepHistory, historyKeys } = useGridEditWrites({
		held,
		editSourceRef,
		columnSample,
		rowKeysRef,
		cursorColumnsRef,
		moveTo,
		history,
		hasCommit,
		sendCommit,
		sendReject,
		trackBatch,
	})

	const editing = useMemo<GridEditingSession>(
		() => ({
			activeEditStore: session,
			stageDraft,
			unstageDraft,
			readDraft,
			columnKind,
			endSession,
			editRow,
			expandRow,
			collapseRow: () => session.setExpanded(null),
			entrySeed: session.entrySeed,
			hasEntry: session.hasEntry,
			claimFocus,
			settleControls,
			resumeCell,
			managed,
			overlay,
			form,
			saveSession,
			showOverlay: session.setShown,
			focusTarget,
		}),
		[
			session,
			stageDraft,
			unstageDraft,
			readDraft,
			columnKind,
			managed,
			endSession,
			editRow,
			expandRow,
			claimFocus,
			settleControls,
			resumeCell,
			overlay,
			form,
			saveSession,
			focusTarget,
		],
	)

	return {
		session: editing,
		enterEdit,
		sessionKeys: managed ? sessionKeys : undefined,
		historyKeys,
		stepHistory,
		pasteCells: managed ? pasteCells : undefined,
		pasteRows,
		fillCells: managed ? fillCells : undefined,
		sessionLeave: commitOn === 'explicit' || overlay !== null ? undefined : formLeave,
		newRow,
	}
}
