import type { FormRowChange } from '../../../primitives/form/context'
import { formatFormPath, parseFormPath, readRows } from '../../../primitives/form/form-path'
import { clamp } from '../../../utilities/clamp'
import { moveItem } from '../../../utilities/move-item'
import type { FormRow, FormState } from './types'

/** The maps of the form state that hold an entry for each field, by its name. @internal */
type FieldMap = Exclude<
	keyof FormState<unknown>,
	'values' | 'defaults' | 'rows' | 'nextRow' | 'settledIssues' | 'formError' | 'submitted'
>

/**
 * Each {@link FieldMap}. A row that moves takes its entries with it in each of
 * them. The type refuses a new map of the state until it is here, or until
 * `FieldMap` excludes it.
 */
const FIELD_MAPS: Record<FieldMap, true> = {
	errors: true,
	touched: true,
	external: true,
	dirty: true,
	checks: true,
}

/** The rows of `items`, with keys that start at `nextRow`. */
function createRows(items: readonly unknown[], nextRow: number): FormRow[] {
	return items.map((start, index) => ({ key: String(nextRow + index), start }))
}

/**
 * The rows of each list in `values`, with new keys that start at `nextRow`.
 *
 * @internal
 */
export function seedRows(
	values: Record<string, unknown>,
	nextRow: number,
): Pick<FormState<unknown>, 'rows' | 'nextRow'> {
	const rows: Record<string, FormRow[]> = {}

	let next = nextRow

	for (const name in values) {
		const items = values[name]

		if (!Array.isArray(items)) continue

		rows[name] = createRows(items, next)

		next += items.length
	}

	return { rows, nextRow: next }
}

/** Whether `name` is not the path of a field in an absent row. @internal */
export function hasRow(values: Record<string, unknown>, name: string): boolean {
	const path = parseFormPath(values, name)

	return !path || path.index < readRows(values, path).length
}

/**
 * Gives `values` with `value` at the field `name`. The caller makes sure that
 * the row of a path is there.
 *
 * @internal
 */
export function writeField<T extends Record<string, unknown>>(
	values: T,
	name: string,
	value: unknown,
): T {
	const path = parseFormPath(values, name)

	if (!path) return { ...values, [name]: value }

	const rows = readRows(values, path)

	return {
		...values,
		[path.list]: rows.with(path.index, { ...rows[path.index], [path.field]: value }),
	}
}

/**
 * Gives `map` with the entries of the rows of `list` at their new names. It
 * gives the same reference when the map has no entry of a row of the list.
 */
function renameEntries<V>(
	map: Record<string, V>,
	values: Record<string, unknown>,
	list: string,
	order: readonly number[],
): Record<string, V> {
	const next: Record<string, V> = {}

	let renamed = false

	for (const name in map) {
		const path = parseFormPath(values, name)

		if (path?.list !== list) {
			next[name] = map[name] as V

			continue
		}

		renamed = true

		const index = order.indexOf(path.index)

		if (index !== -1) next[formatFormPath({ ...path, index })] = map[name] as V
	}

	return renamed ? next : map
}

/**
 * Moves the entries of each row of `list` to the name that the row has after a
 * change of the rows. The entries of a row that is not in `order` drop.
 *
 * @param order - For each row after the change, its index before the change, or
 * `-1` for a new row.
 * @internal
 */
export function moveRowEntries<T extends Record<string, unknown>>(
	state: FormState<T>,
	list: string,
	order: readonly number[],
): FormState<T> {
	const maps: Record<string, unknown> = {}

	for (const key of Object.keys(FIELD_MAPS) as FieldMap[]) {
		maps[key] = renameEntries<unknown>(state[key], state.values, list, order)
	}

	return { ...state, ...maps }
}

/**
 * The order of the rows after `change`, in the form of {@link moveRowEntries},
 * or `null` when the change names a row that is not there or changes nothing.
 */
function changedOrder(count: number, change: FormRowChange): number[] | null {
	const order = Array.from({ length: count }, (_, index) => index)

	if (change.type === 'insert') {
		return order.toSpliced(clamp(change.index ?? count, 0, count), 0, -1)
	}

	if (change.type === 'remove') {
		return change.index in order ? order.toSpliced(change.index, 1) : null
	}

	const { from, to } = change

	if (from === to || !(from in order) || !(to in order)) return null

	return moveItem(order, from, to)
}

/**
 * Applies `change` to the rows of `list`: the values, the keys, and the entries
 * of each row in each map. It gives the same state when the change changes no
 * row.
 *
 * @internal
 */
export function changeRows<T extends Record<string, unknown>>(
	state: FormState<T>,
	list: string,
	change: FormRowChange,
): FormState<T> {
	// A list that holds no value yet, such as an optional one, starts empty.
	const items = state.values[list] ?? []

	if (!Array.isArray(items)) return state

	const rows = state.rows[list] ?? []

	const order = changedOrder(items.length, change)

	if (!order) return state

	const added = change.type === 'insert' ? change.row : undefined

	const [row] = createRows([added], state.nextRow)

	return {
		...moveRowEntries(state, list, order),
		values: {
			...state.values,
			[list]: order.map((index) => (index === -1 ? added : items[index])),
		},
		rows: { ...state.rows, [list]: order.map((index) => rows[index] ?? (row as FormRow)) },
		nextRow: state.nextRow + 1,
	}
}

/**
 * Makes new rows for a write of the whole field `name`. The entries of the old
 * rows drop, because nothing tells which new row is an old one. A field that
 * holds no list before and after the write changes nothing.
 *
 * @internal
 */
export function replaceRows<T extends Record<string, unknown>>(
	state: FormState<T>,
	name: string,
	value: unknown,
): FormState<T> {
	if (!Array.isArray(value) && !Object.hasOwn(state.rows, name)) return state

	const rows = { ...state.rows }

	const items: readonly unknown[] = Array.isArray(value) ? value : []

	if (Array.isArray(value)) rows[name] = createRows(items, state.nextRow)
	else delete rows[name]

	return { ...moveRowEntries(state, name, []), rows, nextRow: state.nextRow + items.length }
}

/**
 * Fits the rows of each list to `values`, for a sync of the controlled values.
 * A row keeps its key and its entries by its position, as a field keeps its
 * entries by its name. The entries of a row past the end of its list drop.
 *
 * @internal
 */
export function syncRows<T extends Record<string, unknown>>(
	state: FormState<T>,
	values: T,
): FormState<T> {
	const seeded = seedRows(values, state.nextRow)

	let next: FormState<T> = { ...state, nextRow: seeded.nextRow }

	for (const list in state.rows) {
		const count = seeded.rows[list]?.length ?? 0

		if (count >= (state.rows[list]?.length ?? 0)) continue

		next = moveRowEntries(
			next,
			list,
			Array.from({ length: count }, (_, index) => index),
		)
	}

	const rows: Record<string, FormRow[]> = {}

	for (const list in seeded.rows) {
		const prev = state.rows[list]

		rows[list] = (seeded.rows[list] as readonly FormRow[]).map((row, index) => ({
			...row,
			key: prev?.[index]?.key ?? row.key,
		}))
	}

	return { ...next, rows }
}
