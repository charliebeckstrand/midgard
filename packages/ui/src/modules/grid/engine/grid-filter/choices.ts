import type { ReactNode } from 'react'
import { foldText } from '../../../../core/fold-text'
import { isQueryActive } from '../../../query/engine/query-active'
import { evaluateQuery, isBlank } from '../../../query/engine/query-evaluate'
import { createGroup, createRule } from '../../../query/engine/query-node'
import type { QueryField, QueryGroup } from '../../../query/engine/types'
import type { GridColumnFacets } from '../grid-table/filter-view'
import { queryTexts } from '../grid-table/filter-view'

/** One value that the checklist of a `select` filter offers. @internal */
export type GridFilterChoice = {
	/** The text that the filter compares with the cell. */
	value: string
	/** The text that names the choice, and that the search of the checklist reads. */
	label: string
	/** The number of rows that hold the value, or `undefined` when the grid does not hold every row. */
	count: number | undefined
	/** Renders the choice as the cell of a row that holds it. Without it, the choice shows its label. */
	content?: () => ReactNode
}

/**
 * The values of `values` that a query keeps. A query with no constraint keeps
 * none, because a checklist with no checked value filters no row.
 *
 * @remarks The evaluator gives the answer, so a query of any shape has one, such
 * as `is not` or two rules that OR joins.
 *
 * @internal
 */
export function checkedValues(query: QueryGroup, values: readonly string[]): string[] {
	if (!isQueryActive(query)) return []

	return values.filter((value) => evaluateQuery(query, () => value))
}

/**
 * The query that keeps the rows that hold one of `values`: one `in` rule on
 * `field`. With no value, the query has no rule, so it filters no row.
 *
 * @internal
 */
export function choicesQuery(field: QueryField, values: readonly string[]): QueryGroup {
	if (values.length === 0) return createGroup()

	return createGroup('and', [{ ...createRule(field), operator: 'in', value: [...values] }])
}

/**
 * The choices of the checklist: the declared `options` of the column in their
 * order, else each faceted value. A declared option with a blank value is not a
 * choice, because an `in` rule with a blank member filters no row. A value that
 * one of `queries` keeps, and that no choice holds, comes last. Its count is 0
 * while another filter hides its rows. The reader can then see it and clear it.
 * No choice has a count while more rows can load.
 *
 * @param options - The declared options of the column.
 * @param facets - The facets of the column, or `null` when the consumer filters.
 * @param queries - The query that the sheet opened on, and the draft.
 * @internal
 */
export function filterChoices(
	options: QueryField['options'],
	facets: GridColumnFacets | null,
	queries: readonly (QueryGroup | undefined)[],
): GridFilterChoice[] {
	const values = facets?.values ?? []

	const counts = new Map(values.map(({ value, count }) => [foldText(value), count] as const))

	const countRows = (value: string) =>
		facets?.whole ? (counts.get(foldText(value)) ?? 0) : undefined

	const choices: GridFilterChoice[] = options
		? options
				.filter(({ value }) => !isBlank(value))
				.map(({ label, value }) => ({ label, value, count: countRows(value) }))
		: values.map((facet) => ({ ...facet, label: facet.value, count: countRows(facet.value) }))

	const listed = new Set(choices.map(({ value }) => foldText(value)))

	const held = queries.flatMap((query) => (query ? checkedValues(query, queryTexts(query)) : []))

	for (const value of held) {
		const folded = foldText(value)

		if (listed.has(folded)) continue

		listed.add(folded)

		choices.push({ label: value, value, count: countRows(value) })
	}

	return choices
}
