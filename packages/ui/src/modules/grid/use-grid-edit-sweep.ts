'use client'

import {
	type RefObject,
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { announce } from '../../core/announcer'
import { useRunMounted } from '../../hooks/use-run-mounted'
import { useIntl } from '../../primitives/intl/use-intl'
import { describeDiscard, describeSettle } from './engine/grid-announcements'
import { EMPTY_SET } from './engine/grid-constants'
import {
	dropStrandedHolds,
	flushClosedCells,
	type InFlightBatch,
	rowLookup,
	settleDrafts,
} from './engine/grid-edit/commit'
import {
	type GridHistoryCell,
	type GridHistoryEntry,
	type GridHistoryStep,
	type GridPendingEntry,
	recordWrite,
	settlePendingEntry,
} from './engine/grid-edit/history'
import type { createActiveEditStore } from './engine/grid-edit/store'
import type { CellRequest } from './engine/grid-edit/transition'
import {
	type GridActiveEdit,
	type GridDraftStore,
	NEW_ROW_KEY,
	readRefusals,
	trackSink,
} from './engine/grid-edit/utilities'
import type { GridEditSource } from './grid-data-types'
import type { GridCellChange, GridEditableConfig } from './grid-editing-types'

/**
 * The settled batches of one write: the column labels of the accepted and the
 * refused cells, the keys of their rows, and the name of the last row.
 * @internal
 */
type SettleTally = {
	saved: string[]
	failed: string[]
	rows: Set<string | number>
	row: string | undefined
}

/**
 * Commits the cells that the session closed, and settles what each commit
 * waits on. The sweep runs after each render, and sends the drafts of each
 * closed cell through `onCommit`, one batch per row. An async batch holds its
 * drafts as pending until its promise settles. A refused draft is staged again,
 * with its error. A Save of the phone overlay waits here for its row to commit,
 * and settles at once when the consumer declines the exit.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridEditSweep<T>({
	cellScoped,
	editableRows,
	activeEdit,
	drafts,
	activeEditStore,
	editableRowsRef,
	isOpen,
	sweptRef,
	gridClosedRef,
	requestRef,
	editSourceRef,
	setEditableRows,
	exitSession,
	bump,
	recordEntry,
	restoreStep,
	hasCommit,
	sendCommit,
	sendReject,
}: {
	cellScoped: boolean
	/** The rows that edit in this render. */
	editableRows: Set<string | number>
	/** The cell that a cell-scoped session edits in this render. */
	activeEdit: GridActiveEdit | null
	drafts: GridDraftStore
	activeEditStore: ReturnType<typeof createActiveEditStore>
	editableRowsRef: RefObject<Set<string | number>>
	/** Whether the session holds the cell open now, read at event time. */
	isOpen: (rowKey: string | number, columnId: string | number) => boolean
	/** The open state that the last sweep saw. The sweep writes it. */
	sweptRef: RefObject<{ rows: Set<string | number>; cell: GridActiveEdit | null }>
	/** The rows that the grid itself closed since the last sweep. */
	gridClosedRef: RefObject<Set<string | number>>
	/** The move that a controlled binding has yet to apply. */
	requestRef: RefObject<CellRequest | null>
	editSourceRef: RefObject<GridEditSource<T>>
	setEditableRows: (next: (prev: Set<string | number> | undefined) => Set<string | number>) => void
	exitSession: (rowKey: string | number, outcome: 'save' | 'discard', reseatFocus: boolean) => void
	/** Forces one render of the grid. */
	bump: () => void
	recordEntry: (entry: GridHistoryEntry) => void
	restoreStep: (step: GridHistoryStep, refused: readonly GridHistoryCell[]) => void
	/** Whether the config has an `onCommit` sink. */
	hasCommit: boolean
	sendCommit: GridEditableConfig['onCommit']
	sendReject: (refused: GridCellChange[]) => void
}) {
	const intl = useIntl()

	// The saves of the overlay that wait for their row to commit, by row key. The
	// commit sweep settles a save whose row closed. A save whose row stays open
	// was declined, and settles at once (see `settleDeclinedSaves`).
	const saveWaitersRef = useRef(new Map<string | number, (() => void)[]>())

	// Settles the saves of each row in `rowKeys` that is still open. The consumer
	// kept the row, or a controlled `cell` kept the session, so nothing commits
	// and the overlay stays open with its values.
	const settleDeclinedSaves = useCallback(
		(rowKeys: Iterable<string | number>) => {
			const waitersByRow = saveWaitersRef.current

			for (const rowKey of rowKeys) {
				const waiters = waitersByRow.get(rowKey)

				if (!waiters || !editableRowsRef.current.has(rowKey)) continue

				waitersByRow.delete(rowKey)

				for (const waiter of waiters) waiter()
			}
		},
		[editableRowsRef],
	)

	// The save of the overlay: the exit of Enter, settled when its commit does.
	// A row that is not open has nothing to commit.
	const saveSession = useCallback(
		(rowKey: string | number) =>
			new Promise<void>((resolve) => {
				if (!editableRowsRef.current.has(rowKey)) {
					resolve()

					return
				}

				const waiters = saveWaitersRef.current.get(rowKey) ?? []

				saveWaitersRef.current.set(rowKey, [...waiters, resolve])

				exitSession(rowKey, 'save', true)

				// A render must follow, even where the consumer declines the rows
				// write, so that the effect below sees the answer.
				bump()
			}),
		[editableRowsRef, exitSession, bump],
	)

	// Settles the saves whose exit the consumer declined. A controlled move
	// waits for `settleBinding`, which comes after this effect and settles a
	// declined move itself. Any other exit has its answer in this commit.
	useLayoutEffect(() => {
		if (requestRef.current === null) settleDeclinedSaves(saveWaitersRef.current.keys())
	})

	// Runs the settle of a commit while the effects of the grid are mounted. A
	// commit that settles while a hidden Activity holds the grid settles when
	// the grid shows again. A commit that settles after the unmount changes
	// nothing and announces nothing.
	const runMounted = useRunMounted()

	// The refused rows that a settle asked `rows` to open again, each with the
	// number of its request. The request is state, so it forces the render that
	// tells an applied write from a declined one. A row is judged only in that
	// render: a settle that `runMounted` holds runs in an effect of the commit
	// that shows the grid, and that commit cannot answer it yet.
	const awaitingReopenRef = useRef(new Map<string | number, number>())

	const reopenCountRef = useRef(0)

	const [reopenRequest, setReopenRequest] = useState(0)

	// The announcements of the effects below. An effect event reads the newest
	// intl, so a change of locale does not run an effect again.
	const announceDiscard = useEffectEvent((dropped: number) =>
		announce(describeDiscard(intl, dropped)),
	)

	const announceSweep = useEffectEvent(
		(columns: readonly string[], refused: readonly string[], row: string | undefined) =>
			announce(describeSettle(intl, columns, refused, row)),
	)

	// The settled batches of each write that has a batch in flight. One write
	// is one user action, and its batches settle one by one, each on its own
	// promise. A second `announce` in one task replaces the first, so one
	// message for each batch could lose a refusal behind the save of another
	// row. The write speaks once, as its last batch settles, with the sum of
	// its batches, as the sweep speaks the sync saves of all its rows.
	const settlesRef = useRef(new WeakMap<GridPendingEntry, SettleTally>())

	const tallySettle = useCallback(
		(
			batch: InFlightBatch,
			entry: GridPendingEntry,
			cells: { saved: readonly string[]; failed: readonly string[] },
		) => {
			const tallies = settlesRef.current

			const tally = tallies.get(entry) ?? { saved: [], failed: [], rows: new Set(), row: undefined }

			if (cells.saved.length + cells.failed.length > 0) {
				tally.saved.push(...cells.saved)

				tally.failed.push(...cells.failed)

				tally.rows.add(batch.rowKey)

				tally.row = batch.row
			}

			if (entry.open > 0) {
				tallies.set(entry, tally)

				return
			}

			tallies.delete(entry)

			if (tally.rows.size === 0) return

			const row = tally.rows.size === 1 ? tally.row : undefined

			announce(describeSettle(intl, tally.saved, tally.failed, row, batch.outcome))
		},
		[intl],
	)

	// A controlled `rows` that declines to open a refused row again chose to
	// close it, so the refused drafts of that row drop. Without this, they
	// would commit again at the next sweep of an unrelated transition.
	useEffect(() => {
		const awaiting = awaitingReopenRef.current

		const declined = new Set<string | number>()

		for (const [rowKey, request] of awaiting) {
			if (request > reopenRequest) continue

			awaiting.delete(rowKey)

			if (!editableRows.has(rowKey)) declined.add(rowKey)
		}

		if (declined.size === 0) return

		// An add settles the new-row slot, and never a batch, so the slot test never
		// fails. It narrows the key to a data row key for `declined`.
		const dropped = drafts.drop(
			(rowKey, _, draft) =>
				rowKey !== NEW_ROW_KEY && declined.has(rowKey) && draft.error !== undefined,
		)

		// A dropped draft can change what a cell shows, so the cells read again.
		if (dropped > 0) {
			activeEditStore.notify()

			announceDiscard(dropped)
		}
	}, [drafts, editableRows, reopenRequest, activeEditStore])

	// Settles one async batch. An accepted draft leaves the store, and the cell
	// reads the row again. A refused draft is staged again, with its error, and
	// focus stays where it is. Under row scope the refused row opens again.
	// Under cell scope a refused cell opens beside the session, unless the
	// session holds it. One polite announcement speaks the batches of one
	// write, as the last of them settles (see `tallySettle`).
	const settleBatch = useCallback(
		(batch: InFlightBatch, refused: Map<string | number, string>, entry: GridPendingEntry) => {
			const { rowKey } = batch

			// A cell-scoped session holds one cell, so a refused cell opens beside
			// it. A cell that the session holds already needs no mark.
			const reopen = (columnId: string | number) => cellScoped && !isOpen(rowKey, columnId)

			const { saved, failed, accepted } = settleDrafts({ batch, refused, drafts, reopen })

			const step = batch.outcome === 'undone' || batch.outcome === 'redone'

			// An accepted save goes into the entry of its write. An undo or a redo
			// moved its entry when it was sent, so it adds nothing.
			settlePendingEntry(
				entry,
				step ? [] : batch.history.filter((cell) => accepted.has(cell.columnId)),
				recordEntry,
			)

			tallySettle(batch, entry, { saved, failed })

			if (saved.length + failed.length === 0) return

			activeEditStore.notify()

			// A refused cell of an undo or a redo goes back.
			if (step) {
				restoreStep(
					batch.outcome === 'undone' ? 'undo' : 'redo',
					batch.history.filter((cell) => refused.has(cell.columnId)),
				)
			}

			if (failed.length > 0 && !cellScoped && !editableRowsRef.current.has(rowKey)) {
				const request = ++reopenCountRef.current

				awaitingReopenRef.current.set(rowKey, request)

				setEditableRows((prev) => new Set(prev ?? EMPTY_SET).add(rowKey))

				setReopenRequest(request)
			}
		},
		[
			cellScoped,
			drafts,
			activeEditStore,
			editableRowsRef,
			isOpen,
			setEditableRows,
			recordEntry,
			restoreStep,
			tallySettle,
		],
	)

	// Puts the drafts of an async batch back as pending, and settles them when
	// the promise does. A rejection refuses the whole batch. A refusal counts
	// only for a draft of the batch, on the row of the batch.
	const trackBatch = useCallback(
		(batch: InFlightBatch, entry: GridPendingEntry) => {
			for (const [columnId, draft] of batch.drafts) drafts.pend(batch.rowKey, columnId, draft)

			activeEditStore.notify()

			const takes = (refusal: { rowKey?: string | number; columnId: string | number }) =>
				refusal.rowKey === batch.rowKey && batch.drafts.has(refusal.columnId)

			trackSink(batch.result, runMounted, (outcome) =>
				settleBatch(batch, readRefusals(outcome, batch.drafts.keys(), takes), entry),
			)
		},
		[drafts, activeEditStore, settleBatch, runMounted],
	)

	// Settles each save whose row this sweep closed: at once for a commit that
	// ran, or when the async batches of its row settle. The batch settles its
	// drafts first, so a refused row is open again when the save settles. Both
	// settles go through `runMounted`, which keeps that order while a hidden
	// Activity holds the grid.
	const settleSaves = useEffectEvent((inFlight: readonly InFlightBatch[]) => {
		for (const [rowKey, waiters] of saveWaitersRef.current) {
			if (editableRows.has(rowKey)) continue

			saveWaitersRef.current.delete(rowKey)

			const settle = () => {
				for (const waiter of waiters) waiter()
			}

			const results = inFlight
				.filter((batch) => batch.rowKey === rowKey)
				.map((batch) => batch.result)

			if (results.length === 0) settle()
			else void Promise.allSettled(results).then(() => runMounted(settle))
		}
	})

	// Read by the sweep, so a new callback does not run the sweep again.
	const trackInFlight = useEffectEvent((batch: InFlightBatch, entry: GridPendingEntry) =>
		trackBatch(batch, entry),
	)

	// Commit the cells that the session closed in the render just past. The
	// drafts belong to the session, and this is where they land in the sink. The
	// open state answers it on its own, so no copy of the last render is kept to
	// diff against.
	useEffect(() => {
		const source = editSourceRef.current

		// One lookup serves the sweep, so no row is found by a second scan.
		const getRow = rowLookup(source)

		const dropped = dropStrandedHolds({
			drafts,
			before: sweptRef.current.rows,
			after: editableRows,
			gridClosed: gridClosedRef.current,
			getRow,
		})

		// A dropped draft can change what a cell shows, so the cells read again.
		if (dropped > 0) {
			activeEditStore.notify()

			announceDiscard(dropped)
		}

		sweptRef.current = { rows: editableRows, cell: activeEdit }

		const { saved, inFlight } = flushClosedCells({
			drafts,
			editableRows,
			activeEdit,
			source,
			getRow,
			onCommit: hasCommit ? sendCommit : undefined,
			onReject: sendReject,
		})

		// Announce the commit politely, without moving focus (WCAG 4.1.3). A cell
		// that `validate` refused did not save, and the message says so. An async
		// batch announces as it settles.
		if (saved.columns.length + saved.refused.length > 0) {
			announceSweep(saved.columns, saved.refused, saved.row)
		}

		// One sweep is one user action, so its cells are one entry. With an async
		// batch, the entry records when the last batch settles.
		recordWrite(saved.history, inFlight, recordEntry, trackInFlight)

		settleSaves(inFlight)
	}, [
		drafts,
		editableRows,
		activeEdit,
		editSourceRef,
		sweptRef,
		gridClosedRef,
		activeEditStore,
		recordEntry,
		hasCommit,
		sendCommit,
		sendReject,
	])

	return { saveSession, settleDeclinedSaves, trackBatch }
}
