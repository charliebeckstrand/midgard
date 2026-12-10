'use client'

import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { pitchLength, useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { FIRST_ROW_ESTIMATE, OVERSCAN } from '../../primitives/virtual/virtual-policy'
import { observeAncestors, readScrollMargin } from '../../utilities/scroll-margin'
import { isScrollOverflow } from '../../utilities/scroll-overflow'

/**
 * The height of a row and the gap after it, as CSS gives them (`kata/list.ts`).
 * The spacers count the rows outside the window at this pitch, so a server
 * render paints the scroll height that the rows give after hydration.
 *
 * @internal
 */
const ROW_PITCH = 'calc(var(--list-row) + var(--list-row-gap, 0px))'

/**
 * Rows drawn while the window holds none: the first this many.
 *
 * @remarks
 * In a mount after the hydration, the window is empty until the scroller
 * measures. The window is also empty while the scroller measures zero, such as
 * in jsdom or under a `display: none` ancestor. The rows from the top stand in
 * for it.
 *
 * @internal
 */
const UNMEASURED_ROWS = 12

/**
 * Where the list sits in its scroller, and the height of a row, in pixels.
 * `scrollMargin` is the distance from the top of the scroll content to the
 * first row, `gap` is the space between two rows, and `row` is the height that
 * CSS gives each row.
 *
 * @internal
 */
type ListFrame = { scrollMargin: number; gap: number; row: number }

/**
 * The scroller that the list windows over: the nearest ancestor of the list
 * that scrolls on the block axis, up to the scroll region. A box in the region
 * that scrolls on its own, such as a box with a maximum height, holds the list
 * in place of the region. The list knows that it is in a region from its first
 * render (`ScrollRegionContext`), and the region marks its scroller with
 * `data-scroll-region`. The ref of the region attaches after the layout effects
 * of the list in a commit, so the list finds the scroller in the DOM.
 * @internal
 */
function findScroller(list: HTMLElement | null): HTMLElement | null {
	const region = list?.closest<HTMLElement>('[data-scroll-region]') ?? null

	for (let node = list?.parentElement ?? null; node && node !== region; node = node.parentElement) {
		if (isScrollOverflow(getComputedStyle(node).overflowY)) return node
	}

	return region
}

/** The frame until the list lays out. @internal */
const FIRST_FRAME: ListFrame = { scrollMargin: 0, gap: 0, row: FIRST_ROW_ESTIMATE }

/** What {@link useListWindow} hands back to {@link List}. @internal */
export type ListWindow = {
	/** The indexes of the rows to render, in order, or `null` for every row. */
	indexes: readonly number[] | null
	/** The height of the rows above the window, which the list pads its top with. */
	paddingTop: number | string
	/** The height of the rows below the window, which the list pads its bottom with. */
	paddingBottom: number | string
}

/**
 * Windows the rows of a long read-only vertical {@link List} over its scroll
 * region.
 *
 * The scroller is that of the nearest scroll region (`ScrollRegionContext`),
 * such as the body of a drawer, a sheet, or a dialog, or a box in the region
 * that scrolls on its own. The list does not own it, because the content above the list scrolls with it. So the hook measures
 * where the list starts in the scroll content, and the flex gap between the
 * rows. A resize of the list, or of each ancestor of the list from its parent
 * up to the child of the scroller that holds it, measures again. This covers
 * content above the list that grows or shrinks. A move with no resize of an
 * ancestor is not covered: for example, a sibling above the list grows while a
 * sibling below it shrinks by the same distance, or an ancestor has a fixed
 * height.
 *
 * CSS gives each row one height, so the hook reads the height of one row and
 * measures no row. The rows keep their keys, so a change of the items holds
 * the first row in view still (`useVirtualWindow`).
 *
 * The padding of the list stands in for the rows outside the window, so the
 * list keeps its full height and a scroller that only a maximum height bounds
 * grows to its cap.
 *
 * @param enabled - Whether the list windows its rows. When it is false, every
 * row renders.
 * @internal
 */
export function useListWindow({
	enabled,
	count,
	getItemKey,
	listRef,
}: {
	enabled: boolean
	count: number
	getItemKey: (index: number) => string | number
	listRef: RefObject<HTMLUListElement | null>
}): ListWindow {
	const [frame, setFrame] = useState(FIRST_FRAME)

	useLayoutEffect(() => {
		const list = listRef.current

		const scroller = findScroller(list)

		if (!enabled || !list || !scroller) return

		const measure = () => {
			const scrollMargin = readScrollMargin(list, scroller)

			const gap = Number.parseFloat(getComputedStyle(list).rowGap) || 0

			// The used height of a row, which a transform, such as the scale of a
			// panel that enters, does not change. Each row has this height.
			const first = list.firstElementChild

			const height = first ? Number.parseFloat(getComputedStyle(first).height) : 0

			// A change under one pixel moves no row, so it does not render again. A
			// row that has no height, such as in jsdom, keeps the last height.
			setFrame((prev) => {
				const row = height > 0 ? height : prev.row

				const same =
					Math.abs(prev.scrollMargin - scrollMargin) < 1 && prev.gap === gap && prev.row === row

				return same ? prev : { scrollMargin, gap, row }
			})
		}

		measure()

		if (typeof ResizeObserver === 'undefined') return

		const observer = new ResizeObserver(measure)

		observer.observe(list)

		observeAncestors(observer, list, scroller)

		return () => observer.disconnect()
	}, [enabled, listRef])

	const getScrollElement = useCallback(
		() => (enabled ? findScroller(listRef.current) : null),
		[enabled, listRef],
	)

	const { virtualItems, topSpacer, bottomSpacer } = useVirtualWindow({
		count: enabled ? count : 0,
		getScrollElement,
		estimateSize: frame.row,
		overscan: OVERSCAN,
		scrollMargin: frame.scrollMargin,
		gap: frame.gap,
		getItemKey,
		pitch: ROW_PITCH,
	})

	// The window is a range of indexes. An empty window draws the first rows.
	const first = virtualItems[0]?.index ?? 0

	const last = virtualItems.at(-1)?.index ?? Math.min(count, UNMEASURED_ROWS) - 1

	// One array for each range, so a render that keeps the range lets the list
	// keep its row elements.
	const indexes = useMemo(
		() => Array.from({ length: Math.max(0, last - first + 1) }, (_, at) => first + at),
		[first, last],
	)

	if (!enabled) return { indexes: null, paddingTop: 0, paddingBottom: 0 }

	// The padding stands in for the rows that the empty window does not draw, so a
	// scroller that only a maximum height bounds is at its cap when the virtualizer
	// first measures it. Without it, the first window fills only the height of the
	// first rows, and the growth of the scroller renders the list again.
	if (virtualItems.length === 0) {
		const rest = Math.max(0, count - indexes.length)

		return { indexes, paddingTop: 0, paddingBottom: pitchLength(rest, ROW_PITCH) }
	}

	return { indexes, paddingTop: topSpacer, paddingBottom: bottomSpacer }
}
