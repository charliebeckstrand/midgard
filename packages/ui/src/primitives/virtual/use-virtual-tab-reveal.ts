'use client'

import type { RefObject } from 'react'
import { useEffect } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { readRowIndex } from './use-virtual-focus-keep'

/**
 * Keeps the Tab order of a windowed list equal to the order of its items.
 *
 * The window keeps the row that holds the focus when a scroll moves it out of
 * view (`useVirtualFocusKeep`). The rows between that row and the window do
 * not render. The next element in the Tab order is thus in the first row of
 * the window, not in the next row of the list. Shift+Tab has the same fault
 * in the other direction.
 *
 * A Tab from a row of the list first brings that row into view, through
 * `reveal` of `useVirtualWindow`. The window renders around the row before the
 * browser moves the focus, so the next row and the row before it are in the
 * DOM, in order. A row in view takes no move. A Tab with a modifier counts
 * too, because Safari on macOS moves to links and buttons with Option+Tab.
 *
 * @param listRef - The element that holds the rows. Each row carries the index
 * of its item in `data-index` (see {@link readRowIndex}).
 * @param reveal - `reveal` of `useVirtualWindow`.
 * @param enabled - Whether the list windows its items.
 * @internal
 */
export function useVirtualTabReveal(
	listRef: RefObject<HTMLElement | null>,
	reveal: (index: number) => void,
	enabled = true,
) {
	const onKeyDown = useStableEvent((event: KeyboardEvent, list: Element) => {
		if (event.key !== 'Tab' || event.defaultPrevented) return

		const index = readRowIndex(event.target, list)

		if (index !== null) reveal(index)
	})

	useEffect(() => {
		const list = listRef.current

		if (!enabled || !list) return

		const listener = (event: KeyboardEvent) => onKeyDown(event, list)

		list.addEventListener('keydown', listener)

		return () => list.removeEventListener('keydown', listener)
	}, [enabled, listRef, onKeyDown])
}
