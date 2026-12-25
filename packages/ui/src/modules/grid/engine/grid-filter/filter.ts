import type { ReactNode } from 'react'
import { compileQuery } from '../../../query/engine/query-evaluate'
import { isQueryGroup } from '../../../query/engine/query-node'
import type { GridColumn, GridColumnFilterState } from '../../types'

/** A test that one row passes or fails. `index` is the position of the row in its data. @internal */
export type RowTest<T> = (row: T, index: number) => boolean

/** The compiled column filters, by column id. @internal */
export type ColumnTests<T> = ReadonlyMap<string, RowTest<T>>

/**
 * Compiles the applied column filters into row tests, one for each filter
 * that puts a constraint on the rows. The compile runs one time for each
 * change of the filters, not one time for each row.
 *
 * @remarks
 * The rules for each applied filter:
 *
 * - A filter on a filterable column with a `value` tests the query against
 *   the cell, which it reads through that `value`.
 * - A filter whose value is not a query puts no constraint on the rows.
 * - A filter on a column that is not filterable, or whose id names no column,
 *   puts no constraint on the rows.
 * - When two filters have the same id, the last one applies.
 *
 * `grid-column-filter.test.ts` holds the parity with the filtered row model
 * of a stock engine table.
 *
 * @returns The row tests by column id.
 * @internal
 */
export function compileColumnFilters<T>(
	columns: readonly GridColumn<T>[],
	filters: readonly GridColumnFilterState[],
): ColumnTests<T> {
	const byId = new Map(columns.map((col) => [String(col.id), col] as const))

	// The last filter for an id wins, as the engine writes one flag per id.
	const last = new Map(filters.map((filter) => [filter.id, filter.value as unknown] as const))

	const tests = new Map<string, RowTest<T>>()

	for (const [id, value] of last) {
		const col = byId.get(id)

		const read = col?.filterable ? col.value : undefined

		if (!read) continue

		const query = isQueryGroup(value) ? compileQuery(value) : null

		if (!query) continue

		// The query reads every field as this cell, as the engine filter does.
		let cell: unknown

		const getCell = () => cell

		tests.set(id, (row) => {
			cell = read(row)

			return query(getCell)
		})
	}

	return tests
}

/**
 * The indices of the rows that pass every test, in data order. With no test,
 * every row stays.
 *
 * @internal
 */
export function filterRowIndices<T>(rows: readonly T[], tests: readonly RowTest<T>[]): number[] {
	if (tests.length === 0) return rows.map((_, index) => index)

	const kept: number[] = []

	for (let index = 0; index < rows.length; index++) {
		const row = rows[index] as T

		if (passes(row, index, tests)) kept.push(index)
	}

	return kept
}

/** Whether a row passes every test. It stops at the first test that fails. @internal */
function passes<T>(row: T, index: number, tests: readonly RowTest<T>[]): boolean {
	for (const test of tests) {
		if (!test(row, index)) return false
	}

	return true
}

/** What the rows that hold one cell value give a facet. @internal */
export type CellTally = {
	/** The number of rows that hold the value. */
	count: number
	/** Renders the cell of the first row that holds the value. */
	content?: () => ReactNode
}

/**
 * The distinct values that a column gives for the rows that pass every test,
 * each with its {@link CellTally}. Two values are the same when a `Map` holds
 * them as one key.
 *
 * @remarks
 * `useFacetSource` in `use-grid-facet-source.ts` passes the filters that the facets
 * of a column read. The result then holds the keys and the counts of the faceted
 * unique values of the engine.
 *
 * @internal
 */
export function tallyValues<T>(
	rows: readonly T[],
	read: (row: T) => unknown,
	tests: readonly RowTest<T>[],
	cell?: (row: T) => ReactNode,
): Map<unknown, CellTally> {
	const tallies = new Map<unknown, CellTally>()

	for (let index = 0; index < rows.length; index++) {
		const row = rows[index] as T

		if (!passes(row, index, tests)) continue

		const value = read(row)

		const tally = tallies.get(value)

		if (tally) tally.count++
		else tallies.set(value, { count: 1, content: cell && (() => cell(row)) })
	}

	return tallies
}
