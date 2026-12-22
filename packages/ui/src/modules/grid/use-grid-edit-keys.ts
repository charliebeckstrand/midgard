'use client'

import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react'
import { useCallback } from 'react'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { ownerUnit } from './engine/grid-cell-controls'
import type { Coord } from './engine/grid-cursor/position'
import type { SessionMove } from './engine/grid-edit/keys'
import { claimedBySurface, editorMove, inNestedTable, pressOrigin } from './engine/grid-edit/keys'
import type { GridEditSession } from './engine/grid-edit/session'
import {
	findCoord,
	isColumnEditable,
	readKeyPress,
	stepEditableColumn,
} from './engine/grid-edit/utilities'
import type { GridRowStep } from './engine/grid-range/range'
import type { GridColumn } from './types'

/**
 * The session one key press names: its row, and the column of an open editor,
 * or `null` for a column with no open editor. @internal
 */
export type GridSessionTarget = { rowKey: string | number; columnId: string | number | null }

/**
 * Owns the keys of a grid-owned session, layered onto the grid `<table>`'s key
 * handler. Escape abandons the session. From an open editor, Enter commits and
 * moves down, and F2 commits and stays. Under cell scope, Tab and Shift+Tab
 * move to the next control in the same cell when there is one, else along the
 * row's editable cells, and the cell left behind commits. At the edge of the
 * row, the key commits as F2 does. Under row scope Tab
 * stays with the browser, and the row commits when it closes (see
 * `GridEditableOptions.scope`). Every editor therefore inherits the keys
 * without wiring of its own. A move that commits holds back while
 * `validate` refuses a cell that it closes: the editor stays open, and the
 * cursor and focus do not move.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridEditKeys<T>({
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
	newRowKeys,
}: {
	cellScoped: boolean
	controlled: boolean
	/** The grid `<table>`, whose own rows and cells the session reads. */
	tableRef: RefObject<HTMLTableElement | null>
	rowKeysRef: RefObject<(string | number)[]>
	/** The columns of the cursor: the visible columns, in display order. */
	cursorColumnsRef: RefObject<GridColumn<T>[]>
	/** The edit session, read and written at event time. */
	session: GridEditSession
	moveTo: (coord: Coord) => void
	/** The data row a number of rows away, over the rows that the cursor shows. */
	rowStep: GridRowStep
	/** Reseats focus on the tab stop, marked as the grid's own move. */
	reseat: () => void
	/** Whether the cell's commit is in flight. */
	isPending: (rowKey: string | number, columnId: string | number) => boolean
	enterEdit: (rowKey: string | number, columnId: string | number) => void
	endSession: (
		rowKey: string | number,
		outcome: 'save' | 'discard',
		columnId?: string | number,
	) => void
	/**
	 * Whether a save of the open cells of the row holds back, because
	 * `validate` refuses one of them. With a `columnId`, the save is an exit from
	 * that cell. The cell of `entersId` stays open, so it cannot hold the save.
	 * It speaks the error when it holds.
	 */
	holdsSave: (
		rowKey: string | number,
		columnId?: string | number,
		entersId?: string | number,
	) => boolean
	/** Whether the row stays open as a session on one of its cells ends. */
	keepsRow: (rowKey: string | number) => boolean
	/** The keys of the new-row slot, which return `true` for a press from the slot. */
	newRowKeys: (event: ReactKeyboardEvent<HTMLTableElement>) => boolean
}) {
	// The session one key press names. The press names its row when it came from
	// inside one, which is what picks the right row while several edit at once.
	// Elsewhere in the grid (the tab stop after a Tab back, a header control)
	// it names none, and the session the grid opened is the one it means. The
	// column comes from the press's cell, and only an open editor's cell names
	// one. Escape reads the row alone; Enter needs the editor. A row or a cell of
	// a grid nested in a detail row names nothing (see `ownerUnit`).
	const sessionTarget = useCallback(
		(target: Element): GridSessionTarget | null => {
			const table = tableRef.current

			const rowIndex = ownerUnit(target, table, 'tr[data-row-index]')?.getAttribute(
				'data-row-index',
			)

			const rowKey =
				rowIndex === null || rowIndex === undefined
					? session.sessionRow()?.rowKey
					: rowKeysRef.current[Number(rowIndex)]

			if (rowKey == null || !session.openRows().has(rowKey)) return null

			const colAttr = ownerUnit(target, table, 'td[data-grid-col]')?.getAttribute('data-grid-col')

			const col = cursorColumnsRef.current.find((candidate) => String(candidate.id) === colAttr)

			const open = col !== undefined && isColumnEditable(col) && session.isOpen(rowKey, col.id)

			return { rowKey, columnId: open ? col.id : null }
		},
		[rowKeysRef, cursorColumnsRef, tableRef, session],
	)

	// Enter commits the session and moves the cursor down one row, the next data
	// row that the cursor shows. Under cell scope it enters that row's cell,
	// which is the column-wise fill flow of a spreadsheet. On the last row the
	// cursor stays, and focus rests on the tab stop. The exit and the entry are
	// two writes, so a controlled binding can decline the entry and keep the
	// commit.
	const commitDown = useCallback(
		(rowKey: string | number, columnId: string | number) => {
			const rowKeys = rowKeysRef.current

			const { row, col } = findCoord(rowKeys, cursorColumnsRef.current, { rowKey, columnId })

			endSession(rowKey, 'save', columnId)

			const below = rowStep(row, 1)

			const next = below === undefined ? undefined : rowKeys[below]

			if (below === undefined || next === undefined) {
				moveTo({ row, col })

				return
			}

			moveTo({ row: below, col })

			if (cellScoped) enterEdit(next, columnId)
		},
		[cellScoped, endSession, enterEdit, moveTo, rowStep, rowKeysRef, cursorColumnsRef],
	)

	// F2 commits the session and leaves the cursor on the cell, with focus back on
	// the tab stop. It toggles edit off, as F2 on the tab stop toggles it on.
	const commitHere = useCallback(
		(rowKey: string | number, columnId: string | number) => {
			const coord = findCoord(rowKeysRef.current, cursorColumnsRef.current, { rowKey, columnId })

			endSession(rowKey, 'save', columnId)

			moveTo(coord)
		},
		[endSession, moveTo, rowKeysRef, cursorColumnsRef],
	)

	// Under cell scope, Tab and Shift+Tab move along the row's editable columns.
	// The move re-points the session, so the cell it leaves commits. At the edge
	// of the row the key has nowhere to go, so it commits there, as F2 does.
	// Focus goes back to the tab stop, and the next Tab leaves the grid.
	const commitAlong = useCallback(
		(rowKey: string | number, columnId: string | number, step: 1 | -1) => {
			const columns = cursorColumnsRef.current

			const { row, col } = findCoord(rowKeysRef.current, columns, { rowKey, columnId })

			// A cell whose commit is in flight cannot open, so the move steps past it.
			const next = stepEditableColumn(columns, col, step, (index) =>
				isPending(rowKey, columns[index]?.id ?? ''),
			)

			const target = columns[next]

			if (!target) {
				if (!holdsSave(rowKey, columnId)) commitHere(rowKey, columnId)

				return
			}

			// The move narrows the row to the next cell, which closes each other cell.
			if (holdsSave(rowKey, undefined, target.id)) return

			// Blur the editor while it is still mounted, so a value it stages on blur
			// reaches the draft before the sweep commits the cell. A controlled
			// binding can decline the move, so the request marks the blur, and the
			// transition effect does it once the move lands.
			if (!controlled) reseat()

			enterEdit(rowKey, target.id)

			session.blurOnSettle()

			// The cursor waits for the same answer, so it stays on the held cell when
			// the binding declines the move.
			session.onLand(() => moveTo({ row, col: next }))
		},
		[
			controlled,
			commitHere,
			holdsSave,
			isPending,
			enterEdit,
			moveTo,
			rowKeysRef,
			cursorColumnsRef,
			session,
			reseat,
		],
	)

	// Runs the move a key asked of the session from an open editor. Each move
	// commits the cells that it closes: the held cell under cell scope, and the
	// row under row scope. So a refusal holds every move.
	const runMove = useCallback(
		(move: SessionMove, rowKey: string | number, columnId: string | number) => {
			// Only a move along the row knows which cells it closes.
			if (move === 'next' || move === 'previous') {
				commitAlong(rowKey, columnId, move === 'previous' ? -1 : 1)

				return
			}

			if (holdsSave(rowKey, columnId)) return

			if (move === 'down') commitDown(rowKey, columnId)
			else commitHere(rowKey, columnId)
		},
		[commitDown, commitAlong, commitHere, holdsSave],
	)

	// Escape anywhere in an editing grid abandons its session, so it never reads
	// as dead while a draft stands. A press in a row that does not edit thus
	// abandons the row that the session holds. Escape with Ctrl, Cmd, or Alt is a
	// shortcut of the browser or of the platform. A row that stays open loses only
	// the edited cell, so a press with no such cell abandons nothing.
	const abandon = useCallback(
		(event: ReactKeyboardEvent<HTMLTableElement>, target: GridSessionTarget | null) => {
			const rowKey = target?.rowKey ?? session.sessionRow()?.rowKey

			if (rowKey == null || !session.openRows().has(rowKey) || hasBrowserModifier(event)) return

			const held = session.cell()

			const columnId = held?.rowKey === rowKey ? held.columnId : target?.columnId

			if (columnId == null && keepsRow(rowKey)) return

			event.preventDefault()

			endSession(rowKey, 'discard', columnId ?? undefined)
		},
		[session, endSession, keepsRow],
	)

	// Hands each key press of the table to the session. The move keys act only
	// from an open editor (see `editorMove`). Every key stands down while the
	// press belongs to a floating surface (see `claimedBySurface`) or to an input
	// method. The first press closes that surface, and the next reaches the
	// session.
	const sessionKeys = useCallback(
		(event: ReactKeyboardEvent<HTMLTableElement>) => {
			// The new-row slot keeps its own keys, and no data session reads them.
			if (claimedBySurface(event) || readKeyPress(event).composing || newRowKeys(event)) return

			const origin = pressOrigin(event) ?? (event.target as Element)

			// A grid nested in a detail row keeps its own keys.
			if (inNestedTable(origin, event.currentTarget)) return

			const target = sessionTarget(origin)

			if (event.key === 'Escape') {
				abandon(event, target)

				return
			}

			const move = editorMove(event, cellScoped)

			if (move === null || target === null || target.columnId === null) return

			event.preventDefault()

			runMove(move, target.rowKey, target.columnId)
		},
		[cellScoped, abandon, sessionTarget, runMove, newRowKeys],
	)

	return { sessionKeys, sessionTarget }
}
