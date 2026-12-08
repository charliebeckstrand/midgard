'use client'

import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'

/** Options for {@link useColumnPickerInitialScroll}. @internal */
type ColumnPickerInitialScrollOptions = {
	/** The list of the column that scrolls and holds the rows. */
	listRef: RefObject<HTMLDivElement | null>
	/** The rows have loaded. */
	loaded: boolean
	/** The opened row's index among the rows, or -1 when none is opened. */
	openedIndex: number
	rowHeight: number
}

/**
 * Once per mount of a {@link ColumnPicker} column (a column remounts for each
 * new parent), brings the opened row into view. Rows are uniform, so its
 * offset is arithmetic. It waits for the rows to load (a column can mount
 * before they arrive) and, when virtualized, for the commit in which the list
 * has grown tall enough to scroll.
 *
 * @internal
 */
export function useColumnPickerInitialScroll({
	listRef,
	loaded,
	openedIndex,
	rowHeight,
}: ColumnPickerInitialScrollOptions): void {
	const done = useRef(false)

	useEffect(() => {
		if (done.current || !loaded) return

		const list = listRef.current

		if (openedIndex >= 0 && (!list || list.scrollHeight < (openedIndex + 1) * rowHeight)) return

		done.current = true

		if (list && openedIndex >= 0)
			list.scrollTop = Math.max(0, (openedIndex + 0.5) * rowHeight - list.clientHeight / 2)
	})
}
