/** One sorted column: its id and direction. The grid's sort is an ordered list of these. */
export type GridSortState = {
	column: string | number
	direction: 'asc' | 'desc'
}

/** Stable empty sort list; the unsorted state, read-only and replaced wholesale. @internal */
export const EMPTY_SORT: GridSortState[] = []

/**
 * Whether two column ids name one column. An id compares by its text, as the
 * row sort reads it, because a sort that a URL restores holds a number id as
 * text.
 *
 * @internal
 */
export function sameColumn(a: string | number | null, b: string | number | null): boolean {
	return String(a) === String(b)
}

/**
 * Next sort list after cycling `column`. A Shift-click (`additive`) folds the
 * column into the existing sort, and keeps the others in their priority order.
 * It appends the column ascending, flips it to descending, then drops it. A
 * plain click collapses the sort to this column alone and cycles it per `cycle`.
 * The `'tri-state'` default runs ascending → descending → unsorted, so a lone
 * sorted column clears on its third click. The `'toggle'` cycle flips ascending
 * ↔ descending and never clears (see `GridSortOptions.cycle`).
 *
 * @internal
 */
export function nextSort(
	sort: GridSortState[],
	column: string | number,
	additive: boolean,
	cycle: 'tri-state' | 'toggle' = 'tri-state',
): GridSortState[] {
	const existing = sort.find((entry) => sameColumn(entry.column, column))

	if (additive) {
		if (!existing) return [...sort, { column, direction: 'asc' }]

		if (existing.direction === 'asc') {
			return sort.map((entry) =>
				sameColumn(entry.column, column) ? { column, direction: 'desc' } : entry,
			)
		}

		return sort.filter((entry) => !sameColumn(entry.column, column))
	}

	// Cycling applies only when this column is already the sole sort; otherwise a
	// plain click on any other (or additional) column resets to just this one,
	// ascending. Under 'toggle' the descending click wraps back to ascending
	// instead of clearing to unsorted.
	if (sort.length === 1 && existing) {
		if (existing.direction === 'asc') return [{ column, direction: 'desc' }]

		// Descending: tri-state clears, toggle falls through to the ascending reset.
		if (cycle === 'tri-state') return EMPTY_SORT
	}

	return [{ column, direction: 'asc' }]
}

/**
 * Value equality for two sort lists: the same columns in the same priority
 * order, each at the same direction. Compares by value, not identity. The grid
 * clears a sort to a shared `EMPTY_SORT` constant. A caller therefore can't lean
 * on reference to tell "returned to the sort order" from "a fresh sort". The
 * unsorted `[]` a cleared sort resolves to is the most visible case.
 *
 * @internal
 */
export function sameSorts(a: GridSortState[], b: GridSortState[]): boolean {
	if (a === b) return true

	if (a.length !== b.length) return false

	return a.every((entry, index) => {
		const other = b[index]

		return (
			other !== undefined &&
			sameColumn(entry.column, other.column) &&
			entry.direction === other.direction
		)
	})
}

/**
 * A column's place in the priority-ordered sort: its direction, which is
 * `undefined` when the column does not sort, and its 1-based priority. The priority is surfaced only under a
 * multi-column sort, where the ranking is meaningful (a single sort needs no
 * badge).
 *
 * @internal
 */
export function columnSort(
	sort: GridSortState[],
	columnId: string | number,
): {
	direction: GridSortState['direction'] | undefined
	priority: number | undefined
} {
	const index = sort.findIndex((entry) => sameColumn(entry.column, columnId))

	if (index === -1) return { direction: undefined, priority: undefined }

	return {
		direction: sort[index]?.direction,
		priority: sort.length > 1 ? index + 1 : undefined,
	}
}

/**
 * `aria-sort` for a column: the active direction, `'none'` when sortable but not
 * the sort column, and `undefined` when not sortable.
 *
 * @internal
 */
export function ariaSortValue(
	sortable: boolean | undefined,
	direction: GridSortState['direction'] | undefined,
): 'ascending' | 'descending' | 'none' | undefined {
	if (!sortable) return undefined

	if (!direction) return 'none'

	return direction === 'asc' ? 'ascending' : 'descending'
}
