'use client'

import type { FocusEvent as ReactFocusEvent, RefObject } from 'react'
import { useCallback, useRef } from 'react'
import { ownerUnit } from './engine/grid-cell-controls'
import type { PendingLeave } from './engine/grid-edit/leave'
import { readLeave } from './engine/grid-edit/leave'
import type { GridEditSession } from './engine/grid-edit/session'
import { inGrid } from './engine/grid-edit/utilities'
import type { CommitOn } from './use-grid-commit-on'
import type { GridSessionTarget } from './use-grid-edit-keys'

/**
 * Owns the commit on leave of a grid-owned session, layered onto the grid
 * `<table>`'s focus handlers. `blur` reads each focus move out of an editor,
 * or out of the grid, against `commitOn`, and commits the session when the
 * move leaves what that policy watches. `focus` tells a surface that the grid
 * renders from an unrelated element, through the React tree.
 *
 * @internal
 */
export function useGridEditLeave({
	commitOn,
	cellScoped,
	reseatingRef,
	session,
	sessionTarget,
	exitSession,
}: {
	commitOn: CommitOn
	/** Whether the session holds one cell, not the whole row. */
	cellScoped: boolean
	/** Set while the grid moves focus itself. */
	reseatingRef: RefObject<boolean>
	/** The edit session, read at event time. */
	session: GridEditSession
	/** The session that an element of the grid names (see `useGridEditKeys`). */
	sessionTarget: (target: Element) => GridSessionTarget | null
	exitSession: (
		rowKey: string | number,
		outcome: 'save' | 'discard',
		reseatFocus: boolean,
		columnId?: string | number,
	) => void
}) {
	// The row a focus move out of `from` would commit: the editing row that
	// `from` sits in, else the row the grid-owned session holds. A move from a
	// row that is not editing, or from a surface outside the table's DOM, names
	// the held row.
	const leaveRow = useCallback(
		(from: Element, grid: HTMLElement): string | number | null => {
			const hit = grid.contains(from) ? sessionTarget(from) : null

			if (hit) return hit.rowKey

			const held = session.sessionRow()?.rowKey

			return held != null && session.openRows().has(held) ? held : null
		},
		[sessionTarget, session],
	)

	// A focus move out of the table's DOM, while its focus event is due.
	const pendingLeaveRef = useRef<PendingLeave | null>(null)

	// Commits the rows of a leave. Focus that leaves the grid leaves each row
	// that the grid opened, and row scope can hold more than one open. A row that
	// the consumer opened commits only when focus leaves it.
	const commitLeave = useCallback(
		(rowKey: string | number) => {
			const rows = commitOn === 'leaveGrid' ? [...session.acquiredRows()] : []

			const held = session.cell()

			for (const row of new Set([...rows, rowKey]))
				exitSession(row, 'save', false, held?.rowKey === row ? held.columnId : undefined)
		},
		[commitOn, session, exitSession],
	)

	// Settles a pending leave once its focus event has run. A surface that the
	// grid renders owns the move, and the session stays. Anything else leaves.
	const settleLeave = useCallback(
		(pending: PendingLeave) => {
			if (pendingLeaveRef.current !== pending) return

			pendingLeaveRef.current = null

			if (!pending.owned) commitLeave(pending.rowKey)
		},
		[commitLeave],
	)

	// Commits the session when focus leaves what `commitOn` watches (see
	// `readLeave`). The commit is the commit of Enter, without the cursor move
	// and without the focus reseat: focus stays where the user sent it. The
	// grid's own reseat is not a leave. Under `'leaveEditor'` and cell scope,
	// the watched part is the held cell, where the settle controls sit. Under
	// row scope it is the whole open row: a row of fields (see `entryScope`), so
	// a move from an editor to an action of the row, such as discard, stays.
	//
	// A move to an element outside the table's DOM waits for its `focusin`. The
	// browser fires `focusin` in the same task, after this `focusout`. React
	// gives it to the table's `onFocus` from its own listener on the root or on
	// the portal container, below the document. A one-time `focusin` listener
	// on the document therefore runs after that `onFocus`, and settles the move.
	// A microtask is not reliable. After a click, the browser runs microtasks
	// between the two events.
	const blur = useCallback(
		(event: ReactFocusEvent<HTMLTableElement>) => {
			if (reseatingRef.current || commitOn === 'explicit') return

			const from = event.target

			const grid = event.currentTarget

			const rowKey = leaveRow(from, grid)

			if (rowKey === null) return

			const inEditors = (node: Element) => {
				const hit = inGrid(node, grid) ? sessionTarget(node) : null

				if (hit === null || hit.rowKey !== rowKey) return false

				// A target outside the rows names the held row too, so the row must hold it.
				return cellScoped
					? hit.columnId !== null
					: ownerUnit(node, grid, 'tr[data-row-index]') !== null
			}

			const next = event.relatedTarget instanceof Element ? event.relatedTarget : null

			const verdict = readLeave({ commitOn, grid, from, next, inEditors })

			if (verdict === 'leave') commitLeave(rowKey)

			if (verdict !== 'ask' || next === null) return

			const pending: PendingLeave = { next, rowKey, owned: false }

			pendingLeaveRef.current = pending

			document.addEventListener('focusin', () => settleLeave(pending), { once: true })
		},
		[commitOn, cellScoped, reseatingRef, leaveRow, sessionTarget, commitLeave, settleLeave],
	)

	// Marks a pending leave as owned when its focus event reaches the table
	// through the React tree. Only a surface that the grid renders does that.
	const focus = useCallback((event: ReactFocusEvent<HTMLTableElement>) => {
		const pending = pendingLeaveRef.current

		if (pending && event.target === pending.next) pending.owned = true
	}, [])

	return { blur, focus }
}
