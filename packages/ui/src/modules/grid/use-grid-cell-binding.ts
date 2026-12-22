'use client'

import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import type { GridEditSession } from './engine/grid-edit/session'
import type {
	CellRequest,
	CrossRowEntry,
	SettledCell,
	TransitionPlan,
} from './engine/grid-edit/transition'
import {
	mustReplan,
	planTransition,
	readSettled,
	settleOn,
	settledAt,
	writeRowsPlan,
} from './engine/grid-edit/transition'
import type { GridActiveEdit } from './engine/grid-edit/utilities'
import { sameCell } from './engine/grid-edit/utilities'
import type { GridEditSource } from './grid-data-types'
import { UNEDITABLE_CELL_WARNING } from './use-grid-editing-warnings'

/**
 * Gives the settle of the session's cell, which the commit point of the
 * session runs after each commit. Under a controlled `cell` it acts on each
 * new value, whether the grid asked for it or the consumer set it, and writes
 * the rows that the value needs. Uncontrolled, it settles the cross-row entry
 * that the last event recorded. It warns once for a consumer's cell that is
 * not editable. @internal
 */
export function useGridCellBinding<T>({
	controlled,
	settled,
	setSettled,
	activeEdit,
	initialUneditable,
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
}: {
	controlled: boolean
	settled: SettledCell
	setSettled: (next: SettledCell) => void
	/** The resolved cell of this render. */
	activeEdit: GridActiveEdit | null
	/** Whether the binding's first value names a cell that is not editable. */
	initialUneditable: boolean
	entry: CrossRowEntry | null
	setEntry: (next: CrossRowEntry | null) => void
	setActiveCellValue: (next: GridActiveEdit | null) => void
	setEditableRows: (next: (prev: Set<string | number> | undefined) => Set<string | number>) => void
	/** The edit session, which the settle reads and moves. */
	session: GridEditSession
	editSourceRef: RefObject<GridEditSource<T>>
	bump: () => void
	settleFocus: (plan: TransitionPlan, blur: boolean) => void
	unstageDraft: (rowKey: string | number, columnId: string | number) => void
	/** Whether the row stays open as a session on one of its cells ends. */
	keepsRow: (rowKey: string | number) => boolean
	/** Ends the session on one cell of a row that stays open. */
	endCell: (cell: GridActiveEdit, outcome: 'save' | 'discard') => void
	settleDeclinedSaves: (rowKeys: Iterable<string | number>) => void
}): (raw: GridActiveEdit | null) => void {
	// Warns once for a consumer's cell that is not editable: the initial value
	// here, and each later value in the transition effect below.
	const warnedRef = useRef(false)

	const warnUneditable = useCallback(() => {
		if (process.env.NODE_ENV === 'production' || warnedRef.current) return

		warnedRef.current = true

		console.warn(UNEDITABLE_CELL_WARNING)
	}, [])

	useEffect(() => {
		if (initialUneditable) warnUneditable()
	}, [initialUneditable, warnUneditable])

	// Acts on each new value of a controlled `cell`, whether the grid asked
	// for it or the consumer set it. It runs at the commit point, a layout
	// effect, so the editor the value names is open before paint.
	//
	// - A value equal to the settled one moves nothing, unless its cell can open
	//   only now (see `mustReplan`). A request that did not land was declined, so
	//   its intents drop.
	// - A value the grid asked for keeps the intents of its entry, and carries out
	//   the exits and the discard recorded with it.
	// - Any other value is a set from outside. Focus follows it into the grid only
	//   when focus is already there (WCAG 3.2.1).
	//
	// The rows follow the rules of a grid entry. The new cell's row opens, and a
	// row the session acquired closes as the session leaves it. `null` ends the
	// held cell, as a save does, and a row that the consumer opened stays open.
	const applyTransition = useCallback(
		(raw: GridActiveEdit | null, from: SettledCell, request: CellRequest | null) => {
			const rows = session.openRows()

			const plan = planTransition({
				from,
				raw,
				request,
				rows,
				sessionRow: session.sessionRow(),
				keepsRow,
				endCell,
				source: editSourceRef.current,
			})

			if (raw !== null && plan.next === null) warnUneditable()

			setSettled(settleOn(plan, raw, readSettled(from, rows)))

			settleFocus(plan, request?.blur === true)

			if (plan.discard) unstageDraft(plan.discard.rowKey, plan.discard.columnId)

			// A waiting value keeps the session row until its row opens. An exit on
			// the way still takes the row that it closes.
			const sessionRow = session.sessionRow()

			if (!plan.opens) session.holdRow(plan.sessionRow)
			else if (sessionRow && plan.endRows.has(sessionRow.rowKey)) session.holdRow(null)

			writeRowsPlan(plan, setEditableRows, session.markClosed)

			// The render held the settled cell while this value waited for its row. A
			// render must follow, even where the consumer declines the rows write.
			if (raw === null || !rows.has(raw.rowKey)) bump()

			// Work that lands with the move can open a form, whose field takes the
			// focus intent in the next render. So the intent waits for it too.
			session.awaitRow(plan.opens || plan.land !== null)

			plan.land?.()
		},
		[
			session,
			editSourceRef,
			setSettled,
			warnUneditable,
			settleFocus,
			unstageDraft,
			keepsRow,
			endCell,
			setEditableRows,
			bump,
		],
	)

	// Lands a settled value that waits for its row, once that row is open. The
	// session then holds the new cell and the session row that it planned.
	const landWait = useCallback(
		(current: SettledCell): SettledCell => {
			const wait = current.wait

			if (!wait || !session.openRows().has(wait.cell.rowKey)) return current

			session.holdRow(wait.sessionRow)

			const landed = { raw: current.raw, cell: wait.cell }

			setSettled(landed)

			return landed
		},
		[session, setSettled],
	)

	// Settles an uncontrolled binding: the entry the last event recorded, and the
	// settled value that a switch to a controlled binding starts from.
	const settleUncontrolled = useCallback(
		(raw: GridActiveEdit | null) => {
			if (entry === null) return

			setEntry(null)

			// The render read a declined entry as the cell it left. Write the
			// state back to that cell, and report it, as the entry was reported.
			if (sameCell(raw, entry.to) && sameCell(session.cell(), entry.from)) {
				session.holdRow(entry.sessionRow)

				setActiveCellValue(entry.from)
			}
		},
		[entry, setEntry, session, setActiveCellValue],
	)

	// The cell that an uncontrolled binding held at its last commit, for a
	// switch to a controlled binding. A ref, not the settled state: the render
	// reads the settled value only while controlled, so a write on each move
	// would render the host once more for nothing.
	// Only an uncontrolled commit writes it, and a switch always follows one.
	const uncontrolledRef = useRef<GridActiveEdit | null>(activeEdit)

	const wasControlledRef = useRef(controlled)

	const settleBinding = useCallback(
		(raw: GridActiveEdit | null) => {
			const request = session.takeRequest()

			const switched = controlled && !wasControlledRef.current

			wasControlledRef.current = controlled

			if (!controlled) {
				settleUncontrolled(raw)

				uncontrolledRef.current = session.cell()

				return
			}

			// A switch to a controlled binding starts from the cell that the
			// uncontrolled binding held.
			const held = uncontrolledRef.current

			const base = switched && !settledAt(settled, held) ? { raw: held, cell: held } : settled

			if (base !== settled) setSettled(base)

			const from = landWait(base)

			const moves =
				!sameCell(raw, from.raw) ||
				mustReplan(from, request?.to ?? null, session.openRows(), editSourceRef.current)

			// An equal value moves nothing. A request that did not land was declined.
			if (moves) applyTransition(raw, from, request)
			else if (request) {
				session.dropIntents()

				settleDeclinedSaves(request.endRows)
			}
		},
		[
			session,
			controlled,
			settled,
			setSettled,
			settleUncontrolled,
			applyTransition,
			landWait,
			editSourceRef,
			settleDeclinedSaves,
		],
	)

	// The settle runs after each commit. It acts on a moved value, on a request,
	// whose render `bump` forces, so a declined move drops its intents, and on a
	// waiting value whose row has opened. With none of those, it changes nothing.
	return settleBinding
}
