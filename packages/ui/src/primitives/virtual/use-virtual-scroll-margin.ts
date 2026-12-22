'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useState } from 'react'
import { observeAncestors, readScrollMargin } from '../../utilities/scroll-margin'

/**
 * The scroll margin of a windowed list that does not own its scroller: the
 * distance in pixels from the top of the scroll content to the list
 * (`readScrollMargin`). The list passes it to `useVirtualWindow`, which places
 * each row by it.
 *
 * A resize of the list, or of each ancestor of the list up to the child of the
 * scroller that holds it, measures again. This covers content above the list
 * that grows or shrinks, also when the list does not render. A move with no
 * resize of an ancestor is not covered: for example, a sibling above the list
 * grows while a sibling below it shrinks by the same distance, or an ancestor
 * has a fixed height.
 *
 * @param listRef - The element that holds the rows.
 * @param getScrollElement - The scroller of the list, or `null` for a list that
 * does not window. The hook then measures nothing and keeps the last margin.
 * Keep its identity stable, because a new one measures and observes again.
 * @param onMeasure - Reads more of the list at each measure, such as the height
 * of a row. Keep its identity stable, as for `getScrollElement`.
 * @returns The scroll margin, or 0 until the first measure.
 * @internal
 */
export function useVirtualScrollMargin(
	listRef: RefObject<HTMLElement | null>,
	getScrollElement: () => HTMLElement | null,
	onMeasure?: (list: HTMLElement) => void,
): number {
	const [scrollMargin, setScrollMargin] = useState(0)

	useLayoutEffect(() => {
		const list = listRef.current

		const scroller = getScrollElement()

		if (!list || !scroller) return

		const measure = () => {
			const next = readScrollMargin(list, scroller)

			// A change under one pixel moves no row, so it does not render again.
			setScrollMargin((prev) => (Math.abs(prev - next) < 1 ? prev : next))

			onMeasure?.(list)
		}

		measure()

		if (typeof ResizeObserver === 'undefined') return

		const observer = new ResizeObserver(measure)

		observer.observe(list)

		observeAncestors(observer, list, scroller)

		return () => observer.disconnect()
	}, [listRef, getScrollElement, onMeasure])

	return scrollMargin
}
