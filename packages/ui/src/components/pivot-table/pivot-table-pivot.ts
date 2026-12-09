import { reduceNumbers } from '../../utilities/aggregate'
import { getOrCompute } from '../../utilities/get-or-compute'
import { parseNumeric } from '../../utilities/parse-numeric'
import type { PivotAggregation, PivotTableKeys } from './types'

/**
 * Distinct axis values for `key`: any `explicit` ordering first, then remaining
 * values in row order, deduplicated.
 */
export function resolveAxis<T>(
	rows: readonly T[],
	key: keyof T & string,
	explicit: readonly string[] | undefined,
): string[] {
	return [...new Set([...(explicit ?? []), ...rows.map((row) => String(row[key]))])]
}

/**
 * Buckets each row's numeric `valueKey` into a `row → column → values` map. A
 * cell reads through {@link parseNumeric}, the rule the grid aggregates by, so
 * `$1,200` counts as `1200`. A cell that does not parse (`null`, `''`, text) is
 * dropped, not counted as `0`.
 */
export function groupValues<T>(
	rows: readonly T[],
	rowKey: keyof T & string,
	columnKey: keyof T & string,
	valueKey: keyof T & string,
): Map<string, Map<string, number[]>> {
	const groups = new Map<string, Map<string, number[]>>()

	for (const entry of rows) {
		const rowName = String(entry[rowKey])
		const columnName = String(entry[columnKey])

		const value = parseNumeric(entry[valueKey])

		if (value === null) continue

		const row = getOrCompute(groups, rowName, () => new Map<string, number[]>())

		getOrCompute(row, columnName, () => []).push(value)
	}

	return groups
}

/** Reduces `values` by `op`; `count` returns the length, the rest return 0 when empty. */
export function aggregate(values: readonly number[], op: PivotAggregation): number {
	if (op === 'count') return values.length

	if (values.length === 0) return 0

	return reduceNumbers(values, op)
}

/**
 * Aggregates one row across `columnKeys`; `undefined` when the row holds no
 * values.
 *
 * @remarks
 * Near-identical to {@link aggregateColumn}: fix one axis, walk the other. That
 * is deliberate: row and column are distinct boundaries, and each body is about
 * six lines. A shared walk would cost more in indirection than it saves
 * (CLAUDE.md 1.1).
 */
export function aggregateRow(
	groups: Map<string, Map<string, number[]>>,
	row: string,
	columnKeys: readonly string[],
	op: PivotAggregation,
): number | undefined {
	const values = columnKeys.flatMap((column) => groups.get(row)?.get(column) ?? [])

	return values.length > 0 ? aggregate(values, op) : undefined
}

/** Aggregates one column across `rowKeys`; `undefined` when the column holds no values. */
export function aggregateColumn(
	groups: Map<string, Map<string, number[]>>,
	rowKeys: readonly string[],
	column: string,
	op: PivotAggregation,
): number | undefined {
	const values = rowKeys.flatMap((row) => groups.get(row)?.get(column) ?? [])

	return values.length > 0 ? aggregate(values, op) : undefined
}

/** Aggregates every value in the grid; `undefined` when it holds none. */
export function aggregateAll(
	groups: Map<string, Map<string, number[]>>,
	op: PivotAggregation,
): number | undefined {
	// Collect as the siblings do. An argument spread (`push(...bucket)`) throws a
	// `RangeError` when one bucket passes the engine's argument limit.
	const values = [...groups.values()].flatMap((row) => [...row.values()].flat())

	return values.length > 0 ? aggregate(values, op) : undefined
}

/** Options for {@link pivot}: the aggregation and an explicit order of each axis. */
export type PivotOptions = {
	/** @defaultValue 'sum' */
	aggregation?: PivotAggregation
	/** Explicit order of the row values. The values of `rows` that it does not name come after it. */
	rowOrder?: readonly string[]
	/** Explicit order of the column values. The values of `rows` that it does not name come after it. */
	columnOrder?: readonly string[]
}

/** The model of a pivot: the keys of each axis, the value of each cell, and the totals. */
export type PivotModel = {
	/** The row values, in render order. */
	rowKeys: string[]
	/** The column values, in render order. */
	columnKeys: string[]
	/** The value of each `(row, column)` group. A group with no values has no entry. */
	cells: Map<string, Map<string, number>>
	/** The total of each row, by row value. A row with no values maps to `undefined`. */
	rowTotals: Map<string, number | undefined>
	/** The total of each column, in the order of `columnKeys`. A column with no values is `undefined`. */
	columnTotals: (number | undefined)[]
	/** The total of all values. `undefined` when the grid holds none. */
	grandTotal: number | undefined
}

/** The models of each source array, by the key of their options. */
const models = new WeakMap<readonly unknown[], Map<string, PivotModel>>()

/**
 * The model of a pivot of `rows`. It groups the rows by the row and the column
 * key, and reduces the value of each group, each row, each column, and the
 * whole grid by `aggregation`. A cell that does not parse as a number is not
 * counted.
 *
 * @remarks
 * A static component calls no hook, so the memo is a cache on the identity of
 * the `rows` array, not `useMemo`. A render that gives the same array and the
 * same options reads the model again and does not compute it. The cache holds
 * one model for each set of options, so two pivots of one array keep both.
 * Thus, as with `useMemo`, a change to the array in place does not compute
 * the model again: give a new array.
 *
 * @internal
 * @typeParam T - The shape of each source row.
 */
export function pivot<T>(
	rows: readonly T[],
	keys: PivotTableKeys<T>,
	{ aggregation = 'sum', rowOrder, columnOrder }: PivotOptions = {},
): PivotModel {
	const options = JSON.stringify([
		keys.row,
		keys.column,
		keys.value,
		aggregation,
		rowOrder,
		columnOrder,
	])

	return getOrCompute(
		getOrCompute(models, rows, () => new Map()),
		options,
		() => computePivot(rows, keys, aggregation, rowOrder, columnOrder),
	)
}

/** The model of {@link pivot}, computed with no cache. */
function computePivot<T>(
	rows: readonly T[],
	keys: PivotTableKeys<T>,
	aggregation: PivotAggregation,
	rowOrder: readonly string[] | undefined,
	columnOrder: readonly string[] | undefined,
): PivotModel {
	const rowKeys = resolveAxis(rows, keys.row, rowOrder)

	const columnKeys = resolveAxis(rows, keys.column, columnOrder)

	const groups = groupValues(rows, keys.row, keys.column, keys.value)

	const cells = new Map<string, Map<string, number>>()

	for (const [row, columns] of groups) {
		const rowCells = new Map<string, number>()

		// Each bucket of `groupValues` holds at least one value, because it is
		// made only when a value goes into it.
		for (const [column, values] of columns) {
			rowCells.set(column, aggregate(values, aggregation))
		}

		cells.set(row, rowCells)
	}

	const rowTotals = new Map<string, number | undefined>()

	for (const row of rowKeys) {
		rowTotals.set(row, aggregateRow(groups, row, columnKeys, aggregation))
	}

	return {
		rowKeys,
		columnKeys,
		cells,
		rowTotals,
		columnTotals: columnKeys.map((column) => aggregateColumn(groups, rowKeys, column, aggregation)),
		grandTotal: aggregateAll(groups, aggregation),
	}
}
