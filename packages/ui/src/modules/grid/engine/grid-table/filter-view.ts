import { foldText } from '../../../../core/fold-text'
import { parseNumeric } from '../../../../utilities/parse-numeric'
import { isQueryActive } from '../../../query/engine/query-active'
import { isBlank } from '../../../query/engine/query-evaluate'
import { isQueryGroup } from '../../../query/engine/query-node'
import type { QueryGroup, QueryNode } from '../../../query/engine/types'
import type { GridColumn, GridColumnFilterState } from '../../types'
import type { CellTally, ColumnTests, RowTest } from '../grid-filter/filter'
import { tallyValues } from '../grid-filter/filter'
import { compileSearch } from '../grid-search/search'
import { compareSmart, naturalCollator } from '../grid-sort/utilities'

/** One faceted value of a column, and what its rows give. @internal */
export type GridColumnFacet = CellTally & {
	/** The text of the value. */
	value: string
}

/**
 * The faceted values of a column: the values its cells hold in the rows that the
 * other filters leave.
 *
 * @internal
 */
export type GridColumnFacets = {
	/**
	 * The distinct cell values, sorted and de-duplicated: what a `select` filter
	 * offers when it declares no explicit `filterable.options`. Two values that differ
	 * only in case or accents are one value, because the filter matches them
	 * alike. The items of a cell that is a list are each a value. Empty for a
	 * column without a value accessor.
	 */
	values: GridColumnFacet[]
	/**
	 * The `[min, max]` of the numeric cell values, or `undefined` when there is
	 * none. A `number` filter's `between` editor clamps to it. It is also
	 * `undefined` when `whole` is false, because a later row can be outside it.
	 */
	span: readonly [number, number] | undefined
	/**
	 * Whether no more rows can load. It is false while infinite scroll has more
	 * rows to load. The counts of `values` are then not the counts of the set.
	 */
	whole: boolean
}

/**
 * Per-column filter controls the header filter sheets render from.
 *
 * @remarks A value with actions. The applied queries, the affordance, and the
 * open-request are a snapshot, and the grid gives a new object each time one
 * of them changes. The actions write the filter state of the grid or collect
 * the facets, so the render code calls them only from an event or an effect.
 *
 * @internal
 */
export type GridColumnFilter = {
	/** Whether the column accepts a filter (declared `filterable` with a `value`). */
	canFilter: (id: string | number) => boolean
	/** Current query tree for the column, or `undefined` when unfiltered. */
	getQuery: (id: string | number) => QueryGroup | undefined
	/**
	 * Whether any column carries a filter that actually constrains rows. It is the
	 * same row-constraining test the header buttons read for their active accent
	 * (a real value or a value-less operator, not a merely-seeded rule). Drives the
	 * toolbar's "Clear filters" affordance.
	 */
	active: boolean
	/** Set (or, with `undefined`, clear) the column's query tree. */
	setQuery: (id: string | number, query: QueryGroup | undefined) => void
	/** Lift every column's applied filter at once, recovering all hidden rows. */
	clear: () => void
	/**
	 * Reads the column's {@link GridColumnFacets}, which the grid computes from
	 * its own rows (see {@link columnFilterActions}). The facets change with the
	 * rows and the other filters, so a sheet reads them when it opens. `applied`
	 * is the query that the sheet opens on. Each text value of its rules is the
	 * spelling of its fold among the facets, so the sheet shows the value. It
	 * gives `null` under server-side (manual) filtering, because the grid then
	 * holds only the server page.
	 */
	facets: (id: string | number, applied?: QueryGroup) => GridColumnFacets | null
	/**
	 * How a filterable column surfaces its filter. `'header'` (default) shows the
	 * funnel button in every filterable column header. `'menu'` drops the resting
	 * funnel of a sortable column, reclaiming the header width, and offers the
	 * filter from the column's right-click menu instead. The funnel of a sortable
	 * column returns only once a filter is applied, as the edit/clear affordance.
	 * A column that does not sort keeps its funnel, because the keyboard cannot
	 * open its menu.
	 */
	affordance: 'header' | 'menu'
	/** The column whose filter sheet was asked to open (from the menu), or `null`. */
	openColumn: string | number | null
	/** Ask a column's filter sheet to open (or clear the request with `null`). */
	requestOpen: (id: string | number | null) => void
}

/** The actions of {@link GridColumnFilter}. @internal */
export type GridColumnFilterActions = Pick<GridColumnFilter, 'setQuery' | 'clear' | 'facets'>

/** Global-filter view the search input renders from. @internal */
export type GridGlobalFilterView = {
	value: string
	setValue: (value: string) => void
	/** The placeholder of {@link GridSearchOptions}. The search input says "Search" without one. */
	placeholder: string | undefined
}

/**
 * The `[min, max]` of the numbers among a column's faceted values, or
 * `undefined` when there is no number. A cell reads through
 * {@link parseNumeric}, the rule the grid sorts by, so a number or a numeric
 * string counts. A blank cell is no number, so it
 * does not pull the minimum to 0, as `getFacetedMinMaxValues` does.
 *
 * @internal
 */
export function facetSpan(values: Iterable<unknown>): readonly [number, number] | undefined {
	let min = Number.POSITIVE_INFINITY

	let max = Number.NEGATIVE_INFINITY

	for (const value of values) {
		const number = parseNumeric(value)

		if (number === null) continue

		if (number < min) min = number

		if (number > max) max = number
	}

	return min <= max ? [min, max] : undefined
}

/**
 * The text values of the rules of a query, the members of a set included. A
 * select filter writes its options as these values.
 *
 * @internal
 */
export function queryTexts(node: QueryNode | undefined): string[] {
	if (!node) return []

	if (isQueryGroup(node)) return node.children.flatMap(queryTexts)

	const values = Array.isArray(node.value) ? node.value : [node.value]

	return values.filter((value): value is string => typeof value === 'string')
}

/**
 * The texts of a cell that are not blank, by their folds: one for each item of a
 * list, else one for the value. A row that holds two spellings of one item then
 * counts one time, in the spelling that comes first.
 *
 * @internal
 */
function cellTexts(cell: unknown): Map<string, string> {
	const texts = new Map<string, string>()

	for (const item of Array.isArray(cell) ? cell : [cell]) {
		if (isBlank(item)) continue

		const text = String(item)

		const folded = foldText(text)

		if (!texts.has(folded)) texts.set(folded, text)
	}

	return texts
}

/**
 * The facets of a column from the distinct values of its cells. The facets
 * hold each value that is not blank as text, and the span of the numbers.
 * A cell that is a list, such as the tags of a row, gives one facet for each
 * item, because the `in` operator tests each item. The content of that cell
 * shows every item, so those facets take none.
 * Two texts with one fold ({@link foldText}) are one facet, because the
 * `equals` and `in` operators of a filter fold the text too. An option for
 * each spelling would select the same rows. The facet takes the spelling of
 * `preferred` for its fold, else the spelling that comes first. The text sorts
 * by {@link compareSmart}, as the column sort of the grid does, so "2" comes
 * before "10", and "-10" and "$900" sort by their numbers.
 *
 * @param cells - The distinct cell values and their tallies, in the order of the rows.
 * @param locale - The locale that the values collate in.
 * @param preferred - The spellings that win their fold, such as the values of
 *   the applied filter. A spelling whose fold no cell holds adds no facet.
 * @param whole - Whether no more rows can load (see {@link GridColumnFacets}).
 * @internal
 */
export function toColumnFacets(
	cells: ReadonlyMap<unknown, CellTally>,
	locale?: string,
	preferred: readonly string[] = [],
	whole = true,
): GridColumnFacets {
	const spellings = new Map(preferred.map((text) => [foldText(text), text] as const))

	const facets = new Map<string, GridColumnFacet>()

	for (const [cell, { count, content }] of cells) {
		for (const [folded, text] of cellTexts(cell)) {
			const facet = facets.get(folded)

			if (facet) facet.count += count
			else {
				facets.set(folded, {
					value: spellings.get(folded) ?? text,
					count,
					content: Array.isArray(cell) ? undefined : content,
				})
			}
		}
	}

	const collator = naturalCollator(locale)

	return {
		values: [...facets.values()].sort((a, b) => compareSmart(a.value, b.value, collator)),
		span: whole ? facetSpan(cells.keys()) : undefined,
		whole,
	}
}

/** The ids of the columns that filter: each declares `filterable` and a `value`. @internal */
export function filterableIds<T>(columns: readonly GridColumn<T>[]): Set<string> {
	return new Set(columns.filter((col) => col.filterable && col.value).map((col) => String(col.id)))
}

/**
 * Whether a filter entry filters no row, so the filter state drops it: an
 * absent value, a value that is not a query, or a query with no rule.
 *
 * @internal
 */
export function isVacantFilter(value: unknown): boolean {
	return !isQueryGroup(value) || value.children.length === 0
}

/**
 * The filter state after one column takes `query`. The entry of the column is
 * replaced in place, or appended. Each entry of a filterable column that filters
 * no row is dropped (see {@link isVacantFilter}).
 *
 * @param filterable - The ids of the columns that filter. An entry of another
 *   column stays, as a controlled binding gave it.
 * @internal
 */
export function withColumnQuery(
	prev: readonly GridColumnFilterState[],
	id: string,
	query: QueryGroup | undefined,
	filterable: ReadonlySet<string>,
): GridColumnFilterState[] {
	const others = prev.filter((filter) => filter.id !== id)

	let next: GridColumnFilterState[] = others

	if (query !== undefined) {
		const present = prev.some((filter) => filter.id === id)

		next = present
			? prev.map((filter) => (filter.id === id ? { id, value: query } : filter))
			: [...prev, { id, value: query }]
	}

	return next.filter((filter) => !(filterable.has(filter.id) && isVacantFilter(filter.value)))
}

/**
 * The actions of {@link GridColumnFilter}. The filter actions write the
 * filter state of the grid when they run.
 *
 * @param write - Writes the filter state of the grid with an updater.
 * @param filterable - The ids of the columns that filter.
 * @param manual - Whether the consumer filters. A manual grid holds only the
 *   server page, so its columns have no facets.
 * @param whole - Whether no more rows can load (see {@link GridColumnFacets}).
 * @param facetCells - The distinct cell values that the facets of a column
 *   read, which the grid collects itself (see `useFacetSource`).
 * @param locale - The locale that the facet values collate in.
 * @internal
 */
export function columnFilterActions(
	write: (update: (prev: GridColumnFilterState[]) => GridColumnFilterState[]) => void,
	filterable: ReadonlySet<string>,
	manual: boolean,
	whole: boolean,
	facetCells: (id: string) => ReadonlyMap<unknown, CellTally>,
	locale?: string,
): GridColumnFilterActions {
	return {
		setQuery: (id, query) => write((prev) => withColumnQuery(prev, String(id), query, filterable)),
		clear: () => write(() => []),
		facets: (id, applied) => {
			if (manual) return null

			return toColumnFacets(facetCells(String(id)), locale, queryTexts(applied), whole)
		},
	}
}

/**
 * The facet values of each column over one set of rows, filters, and query.
 * Each column collects its values on its first read, and keeps them. The
 * search compiles on the first read of any column.
 *
 * @remarks
 * A plain function, not a hook body, so that the cache of the values lives
 * with the source that fills it. The React Compiler can memoize an allocation
 * in a hook body on its own, which would share one cache among sources.
 *
 * @internal
 */
export function facetSource<T>(
	rows: readonly T[],
	columns: readonly GridColumn<T>[],
	columnTests: ColumnTests<T>,
	query: string,
): (id: string) => ReadonlyMap<unknown, CellTally> {
	const byId = new Map(columns.map((col) => [String(col.id), col] as const))

	const cache = new Map<string, ReadonlyMap<unknown, CellTally>>()

	// Compiled on the first read. A source that no sheet reads, such as each
	// source of a manual search, builds no haystack.
	let search: RowTest<T> | null | undefined

	return (id) => {
		let cells = cache.get(id)

		if (!cells) {
			const column = byId.get(id)

			const tests = [...columnTests].flatMap(([other, test]) => (other === id ? [] : [test]))

			if (search === undefined) search = compileSearch(rows, columns, query)

			if (search) tests.push(search)

			cells = column?.value ? tallyValues(rows, column.value, tests, column.cell) : new Map()

			cache.set(id, cells)
		}

		return cells
	}
}

/**
 * Assembles the {@link GridColumnFilter} value over the applied filters.
 *
 * @internal
 */
export function buildColumnFilters<T>(args: {
	columns: readonly GridColumn<T>[]
	applied: readonly GridColumnFilterState[]
	actions: GridColumnFilterActions
	affordance: GridColumnFilter['affordance']
	openColumn: string | number | null
	requestOpen: (id: string | number | null) => void
}): GridColumnFilter {
	const filterable = filterableIds(args.columns)

	// A controlled binding can carry any value, so each entry is checked as a
	// query. An entry on a column that cannot filter filters no row, so it
	// counts for nothing.
	const queries = new Map<string, QueryGroup>()

	for (const entry of args.applied) {
		if (filterable.has(entry.id) && isQueryGroup(entry.value)) queries.set(entry.id, entry.value)
	}

	return {
		canFilter: (id) => filterable.has(String(id)),
		getQuery: (id) => queries.get(String(id)),
		// The same test each header button reads for its accent, so the toolbar
		// affordance shows exactly when a header accent does. A seeded but blank
		// query constrains nothing and reads inactive in both places.
		active: [...queries.values()].some(isQueryActive),
		...args.actions,
		affordance: args.affordance,
		openColumn: args.openColumn,
		requestOpen: args.requestOpen,
	}
}
