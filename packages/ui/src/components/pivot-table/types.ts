import type { Aggregation } from '../../utilities/aggregate'

/** Reduction applied to the value field within each `(row × column)` group. */
export type PivotAggregation = Aggregation

/**
 * The fields naming the pivot's row dimension, column dimension, and aggregated
 * value, as keys of `T`.
 *
 * @typeParam T - The shape of each source row.
 */
export type PivotTableKeys<T> = {
	row: keyof T & string
	column: keyof T & string
	value: keyof T & string
}
