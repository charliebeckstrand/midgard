'use client'

import { useEffect, useRef, useState } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { GRID_STATUS_DEBOUNCE_MS } from './engine/grid-constants'
import { gridMessages } from './engine/grid-messages'
import type { GridFooterScope } from './grid-data-resolvers'

/** What the region says: a load, its failure, or a row count and what it counts. */
type GridStatus = 'loading' | 'failed' | { count: number; scope: GridFooterScope }

/**
 * The polite live-region message for the grid: `Loading` while loading, then
 * (after a short debounce so a fast filter/search doesn't chatter) a settled
 * row-count summary. Assistive tech hears the load start, its result, and later
 * result-count changes from filtering, search, or paging. A count of one page
 * of a server set whose total the grid does not know says so (`'25 rows on this
 * page'`), and so does a count of the rows that infinite scroll has loaded.
 * While the grid shows its `error` in place of the body, the region is empty: a
 * row count would contradict the error, and the error slot speaks for itself
 * (the default is an error `Alert`). A failed infinite-scroll load says so at
 * once, because the trailing row that shows its error is not a live region. The
 * region then says the latest event: a new count replaces the failure, and each
 * later failure is said again. A failure also drops a count that still waits.
 *
 * @internal
 */
function useStatusMessage(
	loading: boolean,
	rowCount: number,
	scope: GridFooterScope,
	errorShown: boolean,
	failed: boolean,
): string {
	const intl = useIntl()

	// The state holds what the region says, not its text, so the text follows
	// the locale of the reader.
	const [said, setSaid] = useState<GridStatus | null>(null)

	// The timer of the count that is not yet said.
	const countTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

	useEffect(() => {
		if (errorShown) {
			setSaid(null)

			return
		}

		if (loading) {
			setSaid('loading')

			return
		}

		countTimerRef.current = setTimeout(
			() => setSaid({ count: rowCount, scope }),
			GRID_STATUS_DEBOUNCE_MS,
		)

		return () => clearTimeout(countTimerRef.current)
	}, [errorShown, loading, rowCount, scope])

	useEffect(() => {
		if (!failed || loading) return

		// A count that still waits is older than the failure. This effect comes
		// after the effect of the count, so it also drops a count of the same render.
		clearTimeout(countTimerRef.current)

		setSaid('failed')

		return () => setSaid(null)
	}, [failed, loading])

	if (errorShown || said === null) return ''

	if (said === 'failed') return intl.formatMessage(gridMessages.loadFailed)

	if (said === 'loading') return intl.formatMessage(intlMessages.loading)

	const { count } = said

	if (said.scope === 'loaded' && count > 0) {
		return intl.formatMessage(gridMessages.rowsLoaded, { rows: count })
	}

	return intl.formatMessage(
		said.scope === 'page' ? gridMessages.rowsResultOnPage : gridMessages.rowsResult,
		{ count },
	)
}

/**
 * Visually-hidden polite status backing the grid's `aria-busy`: a stable live
 * region announcing the load start and, on completion, the result count (see
 * {@link useStatusMessage}).
 *
 * Carries `data-slot` because it is the only element that distinguishes "the
 * grid is still fetching" from "the grid has answered". That makes it the
 * settle signal end-to-end tests wait on. `role="status"` alone cannot address
 * it. {@link GridFooterOptions}'s row total is also a `role="status"` and its text is
 * also `'500 rows'` / `'1 row'`, so a role query matches both and trips strict
 * mode. Only this one ever reads `'Loading'`.
 *
 * @internal
 */
export function GridBusyStatus({
	loading,
	rowCount,
	scope,
	errorShown,
	failed,
}: {
	loading: boolean
	rowCount: number
	/** What `rowCount` counts (see `resolveStatusScope`). */
	scope: GridFooterScope
	/** Says that the grid shows its `error` in place of the body. */
	errorShown: boolean
	/** Says that an infinite-scroll load failed: the binding holds an `error`. */
	failed: boolean
}) {
	const message = useStatusMessage(loading, rowCount, scope, errorShown, failed)

	return (
		<span role="status" data-slot="grid-busy-status" className="sr-only">
			{message}
		</span>
	)
}
