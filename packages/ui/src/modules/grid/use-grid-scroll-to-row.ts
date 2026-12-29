'use client'

import type { RefObject } from 'react'
import { useCallback } from 'react'
import { leafItemKey, rowItemKey } from './engine/grid-items/items'
import { stickyEdgeInsets } from './engine/grid-sticky-insets'
import type { GridHandle } from './grid-data-types'
import type { GridScrollRowIntoView } from './use-grid-navigation'

/** The parts of the grid that {@link useGridScrollToRow} reads when the app sends the command. @internal */
type GridScrollToRowInput = {
	/** The scroller of the windowed body, or null when the body renders each row. */
	scrollRowIntoViewRef: RefObject<GridScrollRowIntoView | null>
	/** The scroll region, or null when the page scrolls the rows. */
	scrollRef: RefObject<HTMLElement | null>
	tableRef: RefObject<HTMLTableElement | null>
	/** Whether the rows are leaves of groups. */
	grouped: boolean
}

/**
 * The `scrollToRow` command of {@link GridHandle}. A windowed body scrolls
 * through its window, because the row can have no node. Every other body
 * scrolls to the node of the row.
 *
 * @internal
 */
export function useGridScrollToRow({
	scrollRowIntoViewRef,
	scrollRef,
	tableRef,
	grouped,
}: GridScrollToRowInput): GridHandle['scrollToRow'] {
	return useCallback(
		(key) => {
			const scrollRow = scrollRowIntoViewRef.current

			if (scrollRow) {
				scrollRow(grouped ? leafItemKey(String(key)) : rowItemKey(key), 'start')

				return
			}

			// A row of a closed group is hidden from assistive tech.
			const row = tableRef.current?.querySelector<HTMLElement>(
				`:scope > tbody > tr[data-grid-row="${CSS.escape(String(key))}"]:not([aria-hidden="true"])`,
			)

			if (!row) return

			const region = scrollRef.current

			if (!region) {
				row.scrollIntoView({ block: 'start', behavior: 'instant' })

				return
			}

			region.scrollTop +=
				row.getBoundingClientRect().top -
				region.getBoundingClientRect().top -
				stickyEdgeInsets(row).top
		},
		[scrollRowIntoViewRef, scrollRef, tableRef, grouped],
	)
}
