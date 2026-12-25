'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { getScroller } from '../../utilities/get-scroller'

/**
 * Finds the pages of `list` that are in view, or within 200px of it, through one observer. The
 * list is the thumbnail rail, or the column of pages of a continuous scroll, and each item has the
 * 0-based index of its page in `data-index`.
 *
 * @remarks One observer for the whole list, not one for each item. The root of the observer is
 * the scroll container of the list, so an item scrolled out of the list is out of view, and the
 * 200px margin grows the list. For a rail in the Sheet, the root is inside the Sheet, so the slide
 * of the Sheet does not change what the observer sees.
 * Where nothing can observe (the server, and jsdom without a stub), every item counts as in
 * view. The cleanup reports none to `onVisibleChange`, because a list that unmounts or hides
 * shows nothing. An item with another React key is a new node, so `keys` has the key of each item, and
 * the observer starts again when they change.
 * @returns The 0-based indices of the pages in view, in order.
 * @internal
 */
export function usePdfViewerVisiblePages(
	list: RefObject<HTMLElement | null>,
	keys: readonly (string | number)[],
	onVisibleChange: ((indices: number[]) => void) | null | undefined,
) {
	const [visible, setVisible] = useState<readonly number[]>([])

	const { length } = keys

	const identity = JSON.stringify(keys)

	useEffect(() => {
		const element = list.current

		if (!element || identity === '[]') return

		const report = (indices: number[]) => {
			setVisible(indices)

			onVisibleChange?.(indices)
		}

		if (typeof IntersectionObserver === 'undefined') {
			report(Array.from({ length }, (_, index) => index))

			return () => onVisibleChange?.([])
		}

		const seen = new Set<number>()

		// The root is the node that scrolls the items: the rail itself in the list
		// layout, the body of the Sheet in the grid layout, and the viewport for the
		// pages. A margin grows the root only, and the scroller clips each item before
		// the margin of the viewport can apply.
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					const index = Number((entry.target as HTMLElement).dataset.index)

					if (entry.isIntersecting) seen.add(index)
					else seen.delete(index)
				}

				report([...seen].sort((a, b) => a - b))
			},
			{ root: getScroller(element), rootMargin: '200px' },
		)

		for (const item of element.querySelectorAll('[data-index]')) observer.observe(item)

		return () => {
			observer.disconnect()

			onVisibleChange?.([])
		}
	}, [list, length, identity, onVisibleChange])

	return visible
}
