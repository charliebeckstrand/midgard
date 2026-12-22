import type { GridEditableOptions } from '../grid-editing-types'
import type { GridNewRowPosition } from './grid-cursor/position'
import type { EditableColumn, GridDraft, GridDraftStore, NewRowEntry } from './grid-edit/utilities'
import { NEW_ROW_KEY, isBlankDraft, isColumnEditable } from './grid-edit/utilities'

/**
 * Where the new-row slot shows, or `null` when the config cannot show it. The
 * slot needs a grid-owned session, whose keys add and clear it, and an
 * `onRowAdd` to take the row. `managed` is whether the grid owns the session.
 * @internal
 */
export function resolveNewRow(
	config: GridEditableOptions | undefined,
	managed: boolean,
): GridNewRowPosition {
	if (!managed || config?.newRow == null || config.onRowAdd == null) return null

	return config.newRow
}

/**
 * The column whose cursor cell a key from a cell of the slot leaves on, from
 * the cell's `data-grid-new-col`. The Add column is a column of the cursor, so
 * a key from its control leaves on its own cell.
 *
 * @internal
 */
export function findSlotColumn(
	attr: string | null,
	columns: readonly { id: string | number }[],
): string | number | undefined {
	return columns.find((column) => String(column.id) === attr)?.id
}

/** What became of an add of the new-row slot that settled. @internal */
export type GridRowAddSettled = 'added' | 'refused'

/**
 * What became of an add of the new-row slot: `empty` for a row with no value,
 * `busy` while another add is in flight, or a promise of the settled result
 * for an add that `onRowAdd` returned as a promise. @internal
 */
export type GridRowAddResult = GridRowAddSettled | 'empty' | 'busy' | Promise<GridRowAddSettled>

/**
 * An add that `onRowAdd` returned as a promise, with the drafts it holds as
 * pending. A `quiet` add is one row of a paste, which speaks once for all of
 * its rows. `done` hears the result when the add settles. @internal
 */
export type NewRowFlight = {
	cells: [string | number, GridDraft][]
	quiet: boolean
	done?: (result: GridRowAddSettled) => void
}

/**
 * Stages an empty draft that carries its error for each refused cell that
 * `drafted` does not hold, such as a required field with no value. The editor
 * of such a cell has no value to check, so the draft shows the error. @internal
 */
export function stageEmptyRefusals(
	drafts: GridDraftStore,
	refused: ReadonlyMap<string | number, string>,
	drafted: ReadonlySet<string | number>,
): void {
	for (const [columnId, error] of refused) {
		if (drafted.has(columnId)) continue

		drafts.stage(NEW_ROW_KEY, columnId, undefined, null)

		const record = drafts.read(NEW_ROW_KEY, columnId)

		if (record) record.error = error
	}
}

/**
 * Drops the errors of the last add from the drafts of `entry` with no value,
 * and gives whether it dropped one. Such a draft does not go in the next add,
 * so the settle of that add does not reach its error. @internal
 */
export function clearEmptyRefusals(entry: NewRowEntry): boolean {
	let cleared = false

	for (const draft of entry.drafts?.values() ?? []) {
		if (draft.error === undefined || !isBlankDraft(draft.value)) continue

		draft.error = undefined

		cleared = true
	}

	return cleared
}

/**
 * Stages the values of a refused add again, with the errors. A refusal can
 * name a cell with no value, such as a required field. That cell gets an
 * empty draft that carries the error (see {@link stageEmptyRefusals}). @internal
 */
export function restoreRefused(
	drafts: GridDraftStore,
	flight: NewRowFlight,
	refused: Map<string | number, string>,
): void {
	for (const [columnId, draft] of flight.cells)
		drafts.settle(NEW_ROW_KEY, columnId, draft, { error: refused.get(columnId), reopen: false })

	stageEmptyRefusals(drafts, refused, new Set(flight.cells.map(([columnId]) => columnId)))
}

/** A column as the checks of an add read it. @internal */
type CheckedColumn = EditableColumn & {
	id: string | number
	required?: boolean
	validate?: (value: unknown, row: never) => string | null
}

/**
 * The cells of the new-row slot that `validate` refuses, keyed by column id,
 * with the error of each. `validate` checks each cell with a value. It also
 * checks a cell of a `required` column with no value, so a required field
 * that is empty can block the add. `validate` reads the row of `entry`.
 * `columns` are the shown columns: a hidden column shows no editor and no
 * error, so it does not block the add, as on the save of a data row.
 * @internal
 */
export function refuseNewRow(
	entry: NewRowEntry,
	columns: readonly CheckedColumn[],
): Map<string | number, string> {
	const refused = new Map<string | number, string>()

	for (const column of columns) {
		if (!column.validate || !isColumnEditable(column)) continue

		const value = entry.drafts?.get(column.id)?.value

		if (isBlankDraft(value) && !column.required) continue

		const error = column.validate(value, entry.values as never)

		if (error != null) refused.set(column.id, error)
	}

	return refused
}

/**
 * The first column in `columns`, in display order, that `refused` names, or
 * `null` when it names none. Focus goes to its cell after a refused add.
 * @internal
 */
export function firstRefused(
	columns: readonly { id: string | number }[],
	refused: ReadonlyMap<string | number, string>,
): string | number | null {
	return columns.find((column) => refused.has(column.id))?.id ?? null
}
