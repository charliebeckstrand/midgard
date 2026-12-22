'use client'

import type { RefObject } from 'react'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { announce } from '../../core/announcer'
import { useIntl } from '../../primitives/intl/context'
import { useMountRunner } from '../../primitives/mount/use-mount-runner'
import { describeDiscard, describeSettle } from './engine/grid-announcements'
import { EMPTY_SET } from './engine/grid-constants'
import type { InFlightBatch, SavedCells } from './engine/grid-edit/commit'
import {
	dropStrandedHolds,
	flushClosedCells,
	readLeftCells,
	rowLookup,
	settleDrafts,
} from './engine/grid-edit/commit'
import type { GridPendingEntry } from './engine/grid-edit/history'
import { recordWrite, settlePendingEntry } from './engine/grid-edit/history'
import type { GridEditSession } from './engine/grid-edit/session'
import type { GridActiveEdit, GridDraftStore } from './engine/grid-edit/utilities'
import { NEW_ROW_KEY, readRefusals, trackSink } from './engine/grid-edit/utilities'
import type { GridEditSource } from './grid-data-types'
import type { GridCellChange, GridEditableOptions } from './grid-editing-types'
import type { GridEditHistory } from './use-grid-edit-history'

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
	reopensRow,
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
}: {
	cellScoped: boolean
	/** Whether a refused commit opens its row again, for the errors of its cells. */
	reopensRow: boolean
	/** The rows that edit in this render. */
	editableRows: Set<string | number>
	/** The cell that a cell-scoped session edits in this render. */
	activeEdit: GridActiveEdit | null
	/** The count of the cells that ended while their row stays open (see `GridEditSession.leaveCell`). */
	leaves: number
	drafts: GridDraftStore
	/**
	 * The edit session. The sweep reads the open state at event time and the
	 * rows that the grid closed, and records the open state that it saw.
	 */
	session: GridEditSession
	editSourceRef: RefObject<GridEditSource<T>>
	setEditableRows: (next: (prev: Set<string | number> | undefined) => Set<string | number>) => void
	exitSession: (rowKey: string | number, outcome: 'save' | 'discard', reseatFocus: boolean) => void
	/** Forces one render of the grid. */
	bump: () => void
	/** The undo history, which records each save and takes back a refused step. */
	history: GridEditHistory
	/** Whether the config has an `onCommit` sink. */
	hasCommit: boolean
	sendCommit: GridEditableOptions['onCommit']
	sendReject: (refused: GridCellChange[]) => void
}) {
	const intl = useIntl()

	const { epochRef, record: recordEntry, restore: restoreStep } = history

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

				if (!waiters || !session.openRows().has(rowKey)) continue

				waitersByRow.delete(rowKey)

				for (const waiter of waiters) waiter()
			}
		},
		[session],
	)

	// The save of the overlay: the exit of Enter, settled when its commit does.
	// A row that is not open has nothing to commit.
	const saveSession = useCallback(
		(rowKey: string | number) =>
			new Promise<void>((resolve) => {
				if (!session.openRows().has(rowKey)) {
					resolve()

					return
				}

				const waiters = saveWaitersRef.current.get(rowKey) ?? []

				saveWaitersRef.current.set(rowKey, [...waiters, resolve])

				exitSession(rowKey, 'save', true)

				// A render must follow, even where the consumer declines the rows
				// write, so that the commit point sees the answer.
				bump()
			}),
		[session, exitSession, bump],
	)

	// Settles the saves whose exit the consumer declined, at the commit point of
	// the session. A controlled move waits for the binding, which settles after
	// this and settles a declined move itself. Any other exit has its answer in
	// this commit.
	const settleIdleSaves = useCallback(() => {
		if (!session.asking()) settleDeclinedSaves(saveWaitersRef.current.keys())
	}, [session, settleDeclinedSaves])

	// Runs the settle of a commit while the effects of the grid are mounted. A
	// commit that settles while a hidden Activity holds the grid settles when
	// the grid shows again. A commit that settles after the unmount changes
	// nothing and announces nothing.
	const runMounted = useMountRunner()

	// The refused rows that a settle asked `rows` to open again, each with the
	// number of its request. The request is state, so it forces the render that
	// tells an applied write from a declined one. A row is judged only in that
	// render: a settle that `runMounted` holds runs in an effect of the commit
	// that shows the grid, and that commit cannot answer it yet.
	const awaitingReopenRef = useRef(new Map<string | number, number>())

	const reopenCountRef = useRef(0)

	const [reopenRequest, setReopenRequest] = useState(0)

	// What the effects of one commit have to say: the count of the dropped edits,
	// and the cells that the sweep settled. A second `announce` in one task
	// replaces the first, so the last effect speaks both as one message.
	const noticeRef = useRef<{ dropped: number; saved: SavedCells | null }>({
		dropped: 0,
		saved: null,
	})

	// An effect event reads the newest intl, so a change of locale does not run an
	// effect again.
	const announceNotice = useEffectEvent(() => {
		const { dropped, saved } = noticeRef.current

		noticeRef.current = { dropped: 0, saved: null }

		const settled =
			saved && saved.columns.length + saved.refused.length > 0
				? describeSettle(intl, saved.columns, saved.refused, saved.row)
				: ''

		announce(dropped > 0 ? describeDiscard(intl, dropped, settled) : settled)
	})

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
			session.notify()

			noticeRef.current.dropped += dropped
		}
	}, [drafts, editableRows, reopenRequest, session])

	// Settles the history of one async batch. An accepted save goes into the entry
	// of its write. An undo or a redo moved its entry when it was sent, so only
	// its refused cells go back. The last batch settles the entry, so one action
	// stays one step.
	const settleHistory = useCallback(
		(
			batch: InFlightBatch,
			entry: GridPendingEntry,
			accepted: ReadonlySet<string | number>,
			refused: ReadonlyMap<string | number, string>,
		) => {
			const step = batch.outcome === 'undone' || batch.outcome === 'redone'

			const last = settlePendingEntry(entry, {
				accepted: step ? [] : batch.history.filter((cell) => accepted.has(cell.columnId)),
				refused: step ? batch.history.filter((cell) => refused.has(cell.columnId)) : [],
			})

			if (!last || entry.epoch !== epochRef.current) return

			if (step) restoreStep(batch.outcome === 'undone' ? 'undo' : 'redo', entry.refused)
			else recordEntry(entry.cells)
		},
		[epochRef, recordEntry, restoreStep],
	)

	// Settles one async batch. An accepted draft leaves the store, and the cell
	// reads the row again. A refused draft is staged again, with its error, and
	// focus stays where it is. Under row scope the refused row opens again.
	// Under cell scope a refused cell opens beside the session, unless the
	// session holds it. On a phone the overlay shows an open row and no cell
	// beside the session, so the refused row opens there too. One polite
	// announcement speaks the batches of one write, as the last of them settles
	// (see `tallySettle`).
	const settleBatch = useCallback(
		(batch: InFlightBatch, refused: Map<string | number, string>, entry: GridPendingEntry) => {
			const { rowKey } = batch

			// A cell-scoped session holds one cell, so a refused cell opens beside
			// it. A cell that the session holds already needs no mark.
			const reopen = (columnId: string | number) => cellScoped && !session.isOpen(rowKey, columnId)

			const { saved, failed, accepted } = settleDrafts({ batch, refused, drafts, reopen })

			settleHistory(batch, entry, accepted, refused)

			tallySettle(batch, entry, { saved, failed })

			if (saved.length + failed.length === 0) return

			session.notify()

			if (failed.length > 0 && reopensRow && !session.openRows().has(rowKey)) {
				const request = ++reopenCountRef.current

				awaitingReopenRef.current.set(rowKey, request)

				session.markOpened(rowKey)

				setEditableRows((prev) => new Set(prev ?? EMPTY_SET).add(rowKey))

				setReopenRequest(request)
			}
		},
		[cellScoped, reopensRow, drafts, session, setEditableRows, settleHistory, tallySettle],
	)

	// Puts the drafts of an async batch back as pending, and settles them when
	// the promise does. A rejection refuses the whole batch. A refusal counts
	// only for a draft of the batch, on the row of the batch.
	const trackBatch = useCallback(
		(batch: InFlightBatch, entry: GridPendingEntry) => {
			for (const [columnId, draft] of batch.drafts) drafts.pend(batch.rowKey, columnId, draft)

			session.notify()

			const takes = (refusal: { rowKey?: string | number; columnId: string | number }) =>
				refusal.rowKey === batch.rowKey && batch.drafts.has(refusal.columnId)

			trackSink(batch.result, runMounted, (outcome) =>
				settleBatch(batch, readRefusals(outcome, batch.drafts.keys(), takes), entry),
			)
		},
		[drafts, session, settleBatch, runMounted],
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
	// open state answers most of it. A cell that ends while its row stays open
	// reads as open again, so an exit names it, and the cell of the last sweep
	// shows the one that a move left.
	useEffect(() => {
		const source = editSourceRef.current

		// One lookup serves the sweep, so no row is found by a second scan.
		const getRow = rowLookup(source)

		const dropped = dropStrandedHolds({
			drafts,
			before: session.swept().rows,
			after: editableRows,
			gridClosed: session.closed(),
			keepsOpen: reopensRow,
			getRow,
		})

		// A dropped draft can change what a cell shows, so the cells read again.
		if (dropped > 0) {
			session.notify()

			noticeRef.current.dropped += dropped
		}

		const left = readLeftCells(session.takeLeft(leaves), session.swept().cell, activeEdit)

		session.sweep({ rows: editableRows, cell: activeEdit })

		const { saved, inFlight } = flushClosedCells({
			drafts,
			editableRows,
			activeEdit,
			left,
			source,
			getRow,
			onCommit: hasCommit ? sendCommit : undefined,
			onReject: sendReject,
		})

		noticeRef.current.saved = saved

		// The editor of such a cell stays, and its draft is gone.
		if (left.length > 0) session.notify()

		// One sweep is one user action, so its cells are one entry. With an async
		// batch, the entry records when the last batch settles.
		recordWrite(saved.history, inFlight, recordEntry, trackInFlight, epochRef.current)

		settleSaves(inFlight)
	}, [
		drafts,
		editableRows,
		activeEdit,
		leaves,
		reopensRow,
		editSourceRef,
		session,
		epochRef,
		recordEntry,
		hasCommit,
		sendCommit,
		sendReject,
	])

	// Announce the commit politely, without moving focus (WCAG 4.1.3). A cell that
	// `validate` refused did not save, and the message says so. An async batch
	// announces as it settles. The effects above run first.
	useEffect(() => announceNotice())

	return { saveSession, settleDeclinedSaves, settleIdleSaves, trackBatch }
}
