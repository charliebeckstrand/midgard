'use client'

import type { ComponentProps } from 'react'
import { Fragment } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/query-summary'
import type { QuerySummaryToken } from './engine/query-summary'
import { spacedBefore, summarizeQuery } from './engine/query-summary'
import type { QueryField, QueryGroup } from './engine/types'

/**
 * Props for {@link QuerySummary}: the query `value` to describe and the `fields` resolving each rule's labels.
 * The `<span>` takes the rest. The summary writes its text itself, so it takes no `children`.
 */
export type QuerySummaryProps = Omit<ComponentProps<'span'>, 'children'> & {
	/** The query tree to describe. */
	value: QueryGroup
	/** The fields that give the label, the operators, and the options of each rule. */
	fields: QueryField[]
}

/** Renders one summary token: a muted combinator or bracket, or a rule as field · operator · value. @internal */
function SummaryToken({ token }: { token: QuerySummaryToken }) {
	if (token.kind === 'combinator') {
		return <span className={k().combinator}>{token.label}</span>
	}

	if (token.kind === 'group-open') return <span className={k().bracket}>(</span>

	if (token.kind === 'group-close') return <span className={k().bracket}>)</span>

	return (
		<span>
			<span className={k().field}>{token.field}</span>{' '}
			<span className={k().operator}>{token.operator}</span>
			{token.value != null && (
				<>
					{' '}
					<span className={k().value}>{token.value}</span>
				</>
			)}
		</span>
	)
}

/**
 * A read-only, human-readable rendering of a query tree: each active rule as
 * `field operator value`, joined by AND/OR and bracketed per nested group. It
 * reads the same `engine/` the builder edits. Renders `null` when the query
 * imposes no constraint, in step with {@link isQueryActive}. It can therefore
 * sit beside a filter affordance and appear only once a filter is set.
 *
 * @remarks
 * A blank or half-built rule drops out, mirroring the evaluator; a `select`
 * value shows its option label and a one-sided range a `≥`/`≤` bound. An
 * operator that the field does not offer shows the built-in label of the field
 * type, so `equals` on a `date` field reads `on`. When that type has no such
 * operator, the first built-in label shows, so `isEmpty` on a `number` field
 * reads `is Empty`. For a plain string (a `title`, an aria-label, a log), reach
 * for `formatQuerySummary`.
 */
export function QuerySummary({ value, fields, className, ...props }: QuerySummaryProps) {
	const tokens = summarizeQuery(value, fields, useIntl())

	if (tokens.length === 0) return null

	return (
		<span data-slot="query-summary" {...props} className={cn(k().base, className)}>
			{tokens.map((token, index) => (
				// The kind and the source node name a token, as they do in QueryChips.
				<Fragment key={`${token.kind}:${token.id}`}>
					{spacedBefore(tokens[index - 1], token) && ' '}
					<SummaryToken token={token} />
				</Fragment>
			))}
		</span>
	)
}
