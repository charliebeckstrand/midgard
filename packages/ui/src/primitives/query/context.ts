'use client'

import { createContext } from '../../core/create-context'

/** Query state a type-ahead root shares with its descendants. @internal */
export type QueryContextValue = {
	/** Live query text, updated on every keystroke. */
	query: string
	/** Deferred copy of `query`; filter heavy lists against this to keep typing responsive. */
	deferredQuery: string
}

/**
 * Query context for type-ahead roots (Combobox, CommandPalette): the root
 * provides {@link QueryContextValue}; descendants read it through {@link useQuery}
 * to filter their items.
 *
 * @remarks
 * `QueryContext` is the provider context; `useQuery` reads it and throws when
 * called outside a query-scoped root.
 *
 * @internal
 */
export const [QueryContext, useQuery] = createContext<QueryContextValue>('Query', {
	error: 'useQuery must be used within a query-scoped root (Combobox, CommandPalette)',
})

/**
 * Deferred-query context for type-ahead roots (Combobox, CommandPalette). The
 * root gives the same text as `deferredQuery` of {@link QueryContextValue}, and
 * descendants read it through {@link useDeferredQuery}.
 *
 * @remarks
 * A consumer of {@link QueryContext} renders when the live query changes and
 * again when the deferred query follows it. A consumer that filters on the
 * deferred query reads this context, so it renders one time for each change of
 * the deferred query.
 *
 * @internal
 */
export const [DeferredQueryContext, useDeferredQuery] = createContext<string>('DeferredQuery', {
	error: 'useDeferredQuery must be used within a query-scoped root (Combobox, CommandPalette)',
})
