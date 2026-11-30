'use client'

import { useDeferredQuery, useQuery } from '../../primitives/query/context'

/**
 * Live and deferred query of the enclosing `CommandPalette`. Filter items
 * against `deferredQuery` to keep typing responsive; `query` tracks every
 * keystroke.
 *
 * @see {@link useCommandPaletteDeferredQuery} for a consumer that reads only
 *   `deferredQuery`.
 *
 * @internal
 */
export function useCommandPaletteQuery() {
	return useQuery()
}

/**
 * Deferred query of the enclosing `CommandPalette`. Filter the items against it
 * to keep typing responsive.
 *
 * @returns The deferred text of the query.
 * @remarks A consumer of this hook renders only when the deferred query
 *   changes, and not for each keystroke.
 */
export function useCommandPaletteDeferredQuery() {
	return useDeferredQuery()
}
