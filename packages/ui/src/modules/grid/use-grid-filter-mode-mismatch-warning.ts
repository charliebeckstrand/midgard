'use client'

import { useDevWarning } from '../../hooks/use-dev-warning'

/** The warning for a global search and column filters with `manual` flags that disagree. @internal */
const FILTER_MODE_MISMATCH_WARNING =
	"Grid: the global search and column filters share one table-wide filtering mode, but their `manual` flags disagree. The grid runs manual (server) filtering for both, so the client-side surface won't filter locally. Set both `manual` the same."

/**
 * Warns in development when the global search and the column filters are both
 * configured, but their `manual` flags disagree. The grid filters both in one
 * client pass (see {@link useGridClientView}), so the mode is manual for both.
 * The client-side surface then silently stops filtering. It warns as the
 * mismatch starts. The hook keeps the condition off the complexity budget of
 * {@link useGridTable}.
 *
 * @internal
 */
export function useFilterModeMismatchWarning(args: {
	globalConfigured: boolean
	hasColumnFilters: boolean
	globalManual: boolean | undefined
	columnManual: boolean | undefined
}): void {
	const { globalConfigured, hasColumnFilters, globalManual, columnManual } = args

	useDevWarning(
		globalConfigured && hasColumnFilters && Boolean(globalManual) !== Boolean(columnManual),
		FILTER_MODE_MISMATCH_WARNING,
	)
}
