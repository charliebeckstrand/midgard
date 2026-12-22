/**
 * The undo history of an editable grid: a record of the saved values of each
 * cell, with no copy of the rows. The consumer owns the data. An undo is
 * therefore a save of the old values through the same sink, and a redo saves
 * the new values again.
 *
 * The history reads values, not identities (see `sameValues`), so a date that
 * a refetch builds again is the same date. A consumer that applies a save
 * immutably gives the grid a new `rows` array on each save. A change of
 * identity therefore cannot tell a refetch from a save. A step writes a cell
 * only when the cell still holds the value that the last save wrote. A cell
 * that changed since keeps its value.
 */

import { sameValues } from '../../../../utilities/same-values'
import type { GridKeyPress } from './utilities'
import { shortcutLetter } from './utilities'

/** One saved cell: its address, and its value before and after the save. @internal */
export type GridHistoryCell = {
	rowKey: string | number
	columnId: string | number
	before: unknown
	after: unknown
}

/**
 * The saved cells of one user action: one commit sweep, or one write such as
 * a paste or a fill. @internal
 */
export type GridHistoryEntry = readonly GridHistoryCell[]

/**
 * The entry of one user action while its async batches are in flight. `cells`
 * holds the cells saved so far, and `refused` the cells that a refused undo or
 * redo puts back. `open` counts the batches that have not settled. `epoch` is
 * the count of the history switches when the action was sent. A settle after a
 * switch thus reaches no history of a later switch. @internal
 */
export type GridPendingEntry = {
	cells: GridHistoryCell[]
	refused: GridHistoryCell[]
	open: number
	epoch: number
}

/**
 * Records the entry of one user action. Its sync cells are `cells`, and
 * `batches` are its async batches, one for each row. With no batch, the entry
 * records now. Otherwise each batch goes to `track` with the pending entry,
 * and the entry records when the last batch settles (see
 * {@link settlePendingEntry}). A write in many rows thus gives one entry, not
 * one for each row, and undo cannot reach it while a batch is in flight.
 * `epoch` is the current count of the history switches.
 *
 * @internal
 */
export function recordWrite<B>(
	cells: readonly GridHistoryCell[],
	batches: readonly B[],
	record: (entry: GridHistoryEntry) => void,
	track: (batch: B, entry: GridPendingEntry) => void,
	epoch: number,
): void {
	if (batches.length === 0) {
		record(cells)

		return
	}

	const entry: GridPendingEntry = {
		cells: [...cells],
		refused: [],
		open: batches.length,
		epoch,
	}

	for (const batch of batches) track(batch, entry)
}

/**
 * Adds the cells of one settled batch to its pending entry. A save adds its
 * accepted cells, and an undo or a redo adds its refused cells. It returns
 * whether the batch was the last one in flight, so the entry goes to the
 * history as one.
 * @internal
 */
export function settlePendingEntry(
	entry: GridPendingEntry,
	cells: { accepted: readonly GridHistoryCell[]; refused: readonly GridHistoryCell[] },
): boolean {
	entry.cells.push(...cells.accepted)

	entry.refused.push(...cells.refused)

	entry.open -= 1

	return entry.open === 0
}

/** The two stacks of the history, with the newest entry last in each. @internal */
export type GridHistory = {
	undo: readonly GridHistoryEntry[]
	redo: readonly GridHistoryEntry[]
}

/** A step through the history. @internal */
export type GridHistoryStep = 'undo' | 'redo'

/** The most entries that the undo stack holds. The oldest entry goes first. @internal */
const HISTORY_LIMIT = 100

/** A history with no entries. @internal */
export const EMPTY_HISTORY: GridHistory = { undo: [], redo: [] }

/**
 * Adds a saved entry to the undo stack, and clears the redo stack, because a
 * new save starts a new branch. An empty entry changes nothing. Past `limit`,
 * the oldest entry goes.
 *
 * @internal
 */
export function recordHistory(
	history: GridHistory,
	entry: GridHistoryEntry,
	limit = HISTORY_LIMIT,
): GridHistory {
	if (entry.length === 0) return history

	return { undo: [...history.undo, entry].slice(-limit), redo: [] }
}

/**
 * What the history reads from the grid at a step. `current` gives the live
 * value of a cell, or `null` when its row or its column is gone, or when the
 * column cannot edit now. `drafted` says whether the session holds the cell:
 * its editor is open, or it holds a draft, staged or pending.
 *
 * @internal
 */
export type GridHistoryRead = {
	current: (cell: GridHistoryCell) => { value: unknown } | null
	drafted: (cell: GridHistoryCell) => boolean
}

/**
 * The result of one step. `'empty'` means the stack holds no entry.
 * `'blocked'` means the session holds a cell of the newest entry, so the entry
 * stays. `'stale'` means no cell of the entry holds the value that the entry
 * wrote, so the entry goes. `'applied'` names the cells to write.
 *
 * @internal
 */
export type GridHistoryResult =
	| { status: 'empty' | 'blocked' | 'stale'; history: GridHistory }
	| { status: 'applied'; history: GridHistory; cells: GridHistoryCell[] }

/** The value that `step` expects a cell to hold now. */
function expected(cell: GridHistoryCell, step: GridHistoryStep): unknown {
	return step === 'undo' ? cell.after : cell.before
}

/**
 * Takes the newest entry of the stack that `step` names. The result names the
 * cells that still hold the value that the entry wrote. The entry moves to the
 * other stack with those cells only. An entry with a cell that the session
 * holds waits, and an entry with no cell left goes.
 *
 * @internal
 */
export function takeHistory(
	history: GridHistory,
	step: GridHistoryStep,
	read: GridHistoryRead,
): GridHistoryResult {
	const from = step === 'undo' ? history.undo : history.redo

	const entry = from.at(-1)

	if (entry === undefined) return { status: 'empty', history }

	if (entry.some(read.drafted)) return { status: 'blocked', history }

	const cells = entry.filter((cell) => {
		const live = read.current(cell)

		return live !== null && sameValues(live.value, expected(cell, step))
	})

	const rest = from.slice(0, -1)

	if (cells.length === 0) {
		const next = step === 'undo' ? { ...history, undo: rest } : { ...history, redo: rest }

		return { status: 'stale', history: next }
	}

	const next =
		step === 'undo'
			? { undo: rest, redo: [...history.redo, cells] }
			: { undo: [...history.undo, cells], redo: rest }

	return { status: 'applied', history: next, cells }
}

/**
 * Puts back the cells of a step that the sink refused. The step moved its
 * entry to the other stack when it was sent. The refused cells leave that
 * entry, and an entry with no cell left goes. They go back to the stack that
 * `step` took from, as its newest entry, so the step can run again.
 *
 * @internal
 */
export function restoreHistory(
	history: GridHistory,
	step: GridHistoryStep,
	refused: readonly GridHistoryCell[],
): GridHistory {
	if (refused.length === 0) return history

	const out = new Set(refused)

	const moved = step === 'undo' ? history.redo : history.undo

	const kept = moved
		.map((entry) =>
			entry.some((cell) => out.has(cell)) ? entry.filter((cell) => !out.has(cell)) : entry,
		)
		.filter((entry) => entry.length > 0)

	return step === 'undo'
		? { undo: [...history.undo, refused], redo: kept }
		: { undo: kept, redo: [...history.redo, refused] }
}

/** The value that `step` writes to a cell. @internal */
export function historyValue(cell: GridHistoryCell, step: GridHistoryStep): unknown {
	return step === 'undo' ? cell.before : cell.after
}

/**
 * The step that a key press asks for, or `null`. Ctrl or Cmd with Z undoes.
 * Ctrl or Cmd with Shift and Z redoes, and so does Ctrl or Cmd with Y. A press
 * with Alt is not a step, and neither is a press that an input method composes.
 * Under a layout with no Latin letters, the physical Z and Y keys count.
 *
 * @internal
 */
export function historyStep(
	press: Omit<GridKeyPress, 'altGraph'> & { shiftKey: boolean },
): GridHistoryStep | null {
	if (press.composing || press.altKey || !(press.ctrlKey || press.metaKey)) return null

	const key = shortcutLetter(press)

	if (key === 'y') return 'redo'

	if (key !== 'z') return null

	return press.shiftKey ? 'redo' : 'undo'
}
