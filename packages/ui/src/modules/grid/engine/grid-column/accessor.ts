import type { GridColumn } from '../../types'

/**
 * A column's value accessor: its explicit {@link GridColumn.value}, else the
 * row field named by the column id. The sort, the aggregation, the export, the
 * grouping, the range figures, and the copy of cells read a cell through it,
 * so the value that a column sorts by is the value that it exports and
 * aggregates. The filter and the quick search read only an explicit `value`,
 * with no fallback to the field, so a column with no `value` takes no filter
 * and no search.
 *
 * Framework-free (only the {@link GridColumn} type), so every reader (including
 * the isolated aggregate reducers) can share it without pulling the engine.
 *
 * @internal
 */
export function columnAccessor<T>(col: GridColumn<T>): (row: T) => unknown {
	return col.value ?? ((row) => (row as Record<string | number, unknown>)[col.id])
}
