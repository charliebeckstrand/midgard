import { foldText } from '../../../../core/fold-text'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import type { GridColumn } from '../../types'
import type { RowTest } from '../grid-filter/filter'
import { filterRowIndices } from '../grid-filter/filter'

/**
 * The text that joins the cells of a row in its haystack. A query that holds
 * no separator therefore cannot match across two cells.
 *
 * @internal
 */
const SEPARATOR = '\u0000'

/**
 * The haystacks already built, by the rows, then by the columns. A `WeakMap`
 * holds no rows or columns alive, so a haystack goes with the data or the
 * accessors that it was built from.
 *
 * @internal
 */
const haystacks = new WeakMap<readonly unknown[], WeakMap<object, string[]>>()

/**
 * The searched text of each row, by position: the text of each cell that is
 * not `null` or `undefined`, folded ({@link foldText}), joined by
 * {@link SEPARATOR}.
 *
 * @remarks
 * The haystacks build one time for each row array and column set, on the
 * first search. Each later keystroke then makes one substring check for each
 * row, and reads no cell. Each cell folds before the join, because the lower
 * case of a character can depend on the next one.
 *
 * @internal
 */
function buildHaystacks<T>(
	rows: readonly T[],
	columns: readonly GridColumn<T>[],
	readers: ((row: T) => unknown)[],
): string[] {
	const byColumns = getOrCompute(haystacks, rows, () => new WeakMap<object, string[]>())

	return getOrCompute(byColumns, columns, () =>
		rows.map((row) => {
			const cells: string[] = []

			for (const read of readers) {
				const value = read(row)

				if (value != null) cells.push(foldText(String(value)))
			}

			return cells.join(SEPARATOR)
		}),
	)
}

/**
 * Compiles the quick search over `rows` into a row test, or gives `null` when
 * the search keeps every row. A row passes when the text of one of its
 * searched cells contains the query, with the case and the accents ignored
 * ({@link foldText}). Thus the query "cafe" finds the cell "Café".
 *
 * @remarks
 * It searches each column that declares a `value`, and reads the cell through
 * that `value`. A cell that is `null` or `undefined` matches nothing. A grid
 * with no searched column keeps every row, and so does a query that folds to
 * no text. On folded text, it gives the same rows as the `includesString`
 * global filter of a stock engine table. `grid-search.test.ts` holds that
 * parity.
 *
 * The test reads the cached haystack of each row (see {@link buildHaystacks}), so
 * it holds for the rows at the positions of `rows` only. A query that holds
 * the separator of the haystack reads the cells instead.
 *
 * @param query - The search text. An empty query keeps every row.
 * @internal
 */
export function compileSearch<T>(
	rows: readonly T[],
	columns: readonly GridColumn<T>[],
	query: string,
): RowTest<T> | null {
	const readers = columns.flatMap((col) => (col.value ? [col.value] : []))

	const needle = foldText(query)

	if (needle === '' || readers.length === 0) return null

	if (!needle.includes(SEPARATOR)) {
		const text = buildHaystacks(rows, columns, readers)

		return (_, index) => (text[index] as string).includes(needle)
	}

	return (row) => {
		for (const read of readers) {
			const value = read(row)

			if (value != null && foldText(String(value)).includes(needle)) return true
		}

		return false
	}
}

/**
 * The indices of the rows that the quick search keeps, in data order. See
 * {@link compileSearch} for the rows that stay. The grid runs `compileSearch`
 * and `filterRowIndices` itself, with the column filters in the same pass. This
 * call composes them for the tests.
 *
 * @param query - The search text. An empty query keeps every row.
 * @internal
 */
export function searchRowIndices<T>(
	rows: readonly T[],
	columns: readonly GridColumn<T>[],
	query: string,
): number[] {
	const test = compileSearch(rows, columns, query)

	return filterRowIndices(rows, test ? [test] : [])
}
