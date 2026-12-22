/**
 * The transitions of a cell-scoped session under a controlled `cell`: the plan
 * for each new value, the rows that the plan writes, and the cell that the
 * session settles on. Each function reads its inputs. The editing hook owns
 * the state and the effect that apply a plan.
 */

import type { GridEditSource } from '../../grid-data-types'
import type { GridEditableOptions } from '../../grid-editing-types'
import { declaredCell } from '../grid-column/ids'
import { EMPTY_SET } from '../grid-constants'
import type { GridActiveEdit } from './utilities'
import { findColumn, isColumnEditable, sameCell } from './utilities'

/**
 * Whether a cell that a consumer names can hold a session: its row is in the
 * source rows, and its column is editable. The grid's own entries pass this by
 * construction. A consumer's `cell` does not, so it is read here. @internal
 */
function isEditableCell<T>(cell: GridActiveEdit, source: GridEditSource<T>): boolean {
	const col = findColumn(source.columns, cell.columnId)

	if (!col || !isColumnEditable(col)) return false

	return source.rows.some((row, index) => source.getKey(row, index) === cell.rowKey)
}

/**
 * The cell a controlled binding last settled on. `raw` is the value that the
 * consumer passed, with the id of its column as the column declares it. `cell`
 * is that value after the editable check. The check runs as the value settles,
 * and not again while the session holds the cell. A held cell whose row pages
 * out thus keeps its session.
 *
 * `wait` is set when `raw` names a cell whose row the transition asked to
 * open. Until that row opens, `cell` is still the cell that the session held
 * before, so a declined rows write leaves the session on it. `wait` holds the
 * new cell and the session row that it lands with. @internal
 */
export type SettledCell = {
	raw: GridActiveEdit | null
	cell: GridActiveEdit | null
	wait?: { cell: GridActiveEdit; sessionRow: SessionRow | null }
}

/**
 * The cell that a settled value reads as: the cell it waits for once that
 * row is open, else the cell the session held. @internal
 */
export function readSettled(
	settled: SettledCell,
	rows: ReadonlySet<string | number>,
): GridActiveEdit | null {
	const wait = settled.wait

	return wait && rows.has(wait.cell.rowKey) ? wait.cell : settled.cell
}

/**
 * Whether the settle must plan the settled value again, though the consumer
 * passes the same value. There are two such cases. The value named a cell that
 * was not editable, and the cell is editable now, as when its row arrives. Or
 * the grid asked for the value again (`asked`) while its row is closed, so the
 * row must open. @internal
 */
export function mustReplan<T>(
	settled: SettledCell,
	asked: GridActiveEdit | null,
	rows: ReadonlySet<string | number>,
	source: GridEditSource<T>,
): boolean {
	const { raw, cell, wait } = settled

	if (raw === null) return false

	if (sameCell(asked, raw) && !rows.has(raw.rowKey)) return true

	return cell === null && !wait && isEditableCell(raw, source)
}

/** Whether a settled value holds `cell`, as its value and its cell, with no wait. @internal */
export function settledAt(settled: SettledCell, cell: GridActiveEdit | null): boolean {
	return !settled.wait && sameCell(settled.raw, cell) && sameCell(settled.cell, cell)
}

/**
 * An uncontrolled entry into a row that is not open yet, made while the
 * session holds a cell. A controlled `rows` can decline the rows write that
 * opens the row. The session then goes back to `from` and its session row,
 * so the declined move changes nothing. @internal
 */
export type CrossRowEntry = {
	to: GridActiveEdit
	from: GridActiveEdit
	sessionRow: SessionRow | null
}

/**
 * A move that the grid asked of a controlled `cell`, which waits for the
 * consumer to apply it. `endRows` holds the rows that an exit on the way
 * closes, and `discard` the cell whose draft an Escape drops. `blur` marks a
 * key move that reseats focus before the cell it leaves commits, as the
 * uncontrolled path does at event time. `widen` marks a move that widens the
 * held cell to its row, so the row stays open: for the form, or because the
 * consumer opened the row. `land` holds the work that waits for the move, such
 * as the open of that form. @internal
 */
export type CellRequest = {
	to: GridActiveEdit | null
	endRows: Set<string | number>
	discard: GridActiveEdit | null
	blur: boolean
	widen: boolean
	land: (() => void) | null
}

/** The row a grid-owned session holds, and whether the session put it in the set. @internal */
export type SessionRow = { rowKey: string | number; acquired: boolean }

/**
 * The {@link CrossRowEntry} of an uncontrolled entry, or `null` when the entry
 * opens no row or leaves no held cell. @internal
 */
export function crossRowEntry(
	to: GridActiveEdit | null,
	from: GridActiveEdit | null,
	rows: ReadonlySet<string | number>,
	sessionRow: SessionRow | null,
): CrossRowEntry | null {
	return to && from && !rows.has(to.rowKey) ? { to, from, sessionRow } : null
}

/**
 * Moves the held session row onto the row of `rowKey`. A move within the held
 * row keeps its provenance. A move onto another row records how the session
 * came by it, before the set is written and can no longer answer. `leaving` is
 * the held row when the session acquired it: only that row leaves the set with
 * the session. A borrowed row stays, row-shaped. @internal
 */
export function moveSessionRow(
	held: SessionRow | null,
	rowKey: string | number,
	rows: ReadonlySet<string | number>,
): { leaving: string | number | null; row: SessionRow } {
	if (held?.rowKey === rowKey) return { leaving: null, row: held }

	return {
		leaving: held?.acquired ? held.rowKey : null,
		row: { rowKey, acquired: !rows.has(rowKey) },
	}
}

/**
 * The session row of the initial cell, or `null` with no initial cell. The row
 * counts as acquired only when the grid seeds it into an uncontrolled set that
 * `defaultRows` lacks. A controlled `rows` gets no seed. @internal
 */
export function initialSessionRow(
	cell: GridActiveEdit | null,
	config: GridEditableOptions | undefined,
): SessionRow | null {
	if (!cell) return null

	const seeded = config?.rows === undefined && !(config?.defaultRows ?? EMPTY_SET).has(cell.rowKey)

	return { rowKey: cell.rowKey, acquired: seeded }
}

/**
 * The cell the binding opens the grid with, read once on mount: the controlled
 * value, else the default. A cell that is not editable opens nothing, and is
 * flagged for the development warning. @internal
 */
export function readInitialCell<T>(
	config: GridEditableOptions | undefined,
	cellScoped: boolean,
	source: GridEditSource<T>,
): { cell: GridActiveEdit | null; uneditable: boolean } {
	const named = declaredCell(
		config?.cell !== undefined ? config.cell : config?.defaultCell,
		source.columns,
	)

	if (!cellScoped || named == null) return { cell: null, uneditable: false }

	const editable = isEditableCell(named, source)

	return { cell: editable ? named : null, uneditable: !editable }
}

/**
 * The cell a controlled binding reads as in this render. A value the transition
 * effect has settled reads as it settled (see {@link readSettled}). A new value
 * reads at once when its row is open and its cell is editable. Otherwise the
 * settled cell stays until the effect opens the row, so no row widens for a
 * render. @internal
 */
export function readControlledCell<T>(
	raw: GridActiveEdit | null,
	settled: SettledCell,
	rows: ReadonlySet<string | number>,
	source: GridEditSource<T>,
): GridActiveEdit | null {
	const held = readSettled(settled, rows)

	if (sameCell(raw, settled.raw)) return held

	return raw !== null && rows.has(raw.rowKey) && isEditableCell(raw, source) ? raw : held
}

/** What the transition effect does for one new value of a controlled binding. @internal */
export type TransitionPlan = {
	/** The value after the editable check. */
	next: GridActiveEdit | null
	/** Whether the grid asked for this value, rather than the consumer set it. */
	asked: boolean
	/** The rows the transition closes, as a save does. */
	endRows: Set<string | number>
	/** Whether the held cell widens to its row, which stays open. */
	widens: boolean
	/** The acquired row the session leaves. */
	leaving: string | number | null
	/** The session row after the transition. */
	sessionRow: SessionRow | null
	/** Whether the new cell's row is not open yet. */
	opens: boolean
	/** Whether the transition writes the set at all. */
	writesRows: boolean
	/** The cell whose draft an asked-for Escape drops. */
	discard: GridActiveEdit | null
	/**
	 * The work that waits for the move to land: the work of an asked-for move, or
	 * the end of a cell whose row stays open.
	 */
	land: (() => void) | null
}

/**
 * How a value with no new cell ends the held cell. `endRows` holds the rows that
 * close, and `left` the cell that ends while its row stays open. An exit that
 * the grid asked for names the row that it closes, and a widen ends nothing.
 * @internal
 */
function planExit(
	cell: GridActiveEdit | null,
	request: CellRequest | null,
	rows: ReadonlySet<string | number>,
	keepsRow: (rowKey: string | number) => boolean,
): { endRows: Set<string | number>; left: GridActiveEdit | null } {
	const endRows = new Set(request?.endRows)

	if (!cell || request?.widen || !rows.has(cell.rowKey)) return { endRows, left: null }

	if (!request && keepsRow(cell.rowKey)) return { endRows, left: cell }

	return { endRows: endRows.add(cell.rowKey), left: null }
}

/**
 * Plans the transition from the settled cell to a new controlled value. It
 * follows the rules of a grid entry and exit. `null` ends the held cell, as a
 * save does. It closes the row of that cell too, unless `keepsRow` keeps the
 * row open. @internal
 */
export function planTransition<T>(args: {
	from: SettledCell
	raw: GridActiveEdit | null
	request: CellRequest | null
	rows: ReadonlySet<string | number>
	sessionRow: SessionRow | null
	/** Whether the row stays open as a session on one of its cells ends. */
	keepsRow: (rowKey: string | number) => boolean
	/** Ends one cell of a row that stays open. */
	endCell: (cell: GridActiveEdit, outcome: 'save' | 'discard') => void
	source: GridEditSource<T>
}): TransitionPlan {
	const { from, raw, request, rows } = args

	const next = raw !== null && isEditableCell(raw, args.source) ? raw : null

	const applied = request !== null && sameCell(request.to, raw) ? request : null

	const { endRows, left } = planExit(next ? null : from.cell, applied, rows, args.keepsRow)

	const held =
		args.sessionRow !== null && endRows.has(args.sessionRow.rowKey) ? null : args.sessionRow

	const move = next === null ? null : moveSessionRow(held, next.rowKey, rows)

	const leaving = move?.leaving ?? null

	const opens = next !== null && !rows.has(next.rowKey)

	return {
		next,
		asked: applied !== null,
		endRows,
		widens: applied?.widen === true,
		leaving,
		sessionRow: move?.row ?? held,
		opens,
		writesRows: endRows.size > 0 || leaving !== null || opens,
		discard: applied?.discard ?? null,
		land: left ? () => args.endCell(left, 'save') : (applied?.land ?? null),
	}
}

/**
 * The row that an exit the grid asked for closes, or `undefined` when the plan
 * is no such exit. Focus returns to the origin of that row. @internal
 */
export function askedExitRow(plan: TransitionPlan, blur: boolean): string | number | undefined {
	if (!plan.asked || !blur || plan.next !== null) return undefined

	const [row] = plan.endRows

	return row
}

/**
 * The editable-row set after a {@link TransitionPlan}, or after one part of
 * it. The `'exit'` step closes only the rows of the exits. The `'entry'` step
 * applies the rest. @internal
 */
function applyRowsPlan(
	prev: Set<string | number> | undefined,
	plan: TransitionPlan,
	step: 'exit' | 'entry' | 'all',
): Set<string | number> {
	const set = new Set(prev ?? EMPTY_SET)

	if (step !== 'entry') for (const row of plan.endRows) set.delete(row)

	if (step === 'exit') return set

	if (plan.leaving !== null) set.delete(plan.leaving)

	return plan.next ? set.add(plan.next.rowKey) : set
}

/**
 * The settled cell after a {@link TransitionPlan} acts on `raw`. `held` is the
 * cell that the session held before. A value whose row is not open yet waits
 * for it. The session keeps its held cell until that row opens, so a declined
 * rows write changes nothing. An exit on the way still ends its cell, so the
 * session does not keep a cell that the exit ended. @internal
 */
export function settleOn(
	plan: TransitionPlan,
	raw: GridActiveEdit | null,
	held: GridActiveEdit | null,
): SettledCell {
	if (!plan.opens || !plan.next) return { raw, cell: plan.next }

	return {
		raw,
		cell: held && (plan.widens || plan.endRows.has(held.rowKey)) ? null : held,
		wait: { cell: plan.next, sessionRow: plan.sessionRow },
	}
}

/**
 * Writes the rows of a {@link TransitionPlan}. An exit that comes with an
 * entry into a row that is not open is two writes, the exit and then the
 * entry. That is the order of Enter under an uncontrolled cell. A `rows`
 * binding that declines the entry therefore keeps the commit of the exit.
 * Any other plan is one write. Each row that the plan closes goes to
 * `markClosed`, so the sweep does not read it as closed by the consumer.
 * @internal
 */
export function writeRowsPlan(
	plan: TransitionPlan,
	setRows: (update: (prev: Set<string | number> | undefined) => Set<string | number>) => void,
	markClosed: (rowKey: string | number) => void,
): void {
	if (!plan.writesRows) return

	for (const row of plan.endRows) markClosed(row)

	if (plan.leaving !== null) markClosed(plan.leaving)

	if (plan.opens && plan.endRows.size > 0) {
		setRows((prev) => applyRowsPlan(prev, plan, 'exit'))

		setRows((prev) => applyRowsPlan(prev, plan, 'entry'))

		return
	}

	setRows((prev) => applyRowsPlan(prev, plan, 'all'))
}
