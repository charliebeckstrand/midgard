'use client'

import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useState } from 'react'
import { findRegionScroller } from '../../primitives/virtual/context'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { FIRST_ROW_ESTIMATE, OVERSCAN } from '../../primitives/virtual/virtual-policy'
import { observeAncestors, readScrollMargin } from '../../utilities/scroll-margin'

/**
 * Items drawn while the window holds none: the first this many.
 *
 * @remarks
 * In a mount after the hydration, the window is empty until the scroller
 * measures. The window is also empty while the scroller measures zero, such as
 * in jsdom or under a `display: none` ancestor. The items from the top stand
 * in for it.
 *
 * @internal
 */
const UNMEASURED_ITEMS = 12

/** What {@link useChatActivityWindow} hands back to `ChatActivity`. @internal */
export type ChatActivityWindow = {
	/** The index of the first item that renders. */
	first: number
	/** The index of the last item that renders. */
	last: number
	/** The height of the items above the window, which the log pads its top with. */
	paddingTop: number
	/** The height of the items below the window, which the log pads its bottom with. */
	paddingBottom: number
	/**
	 * The ref of each item that renders. The item carries its index in
	 * `data-index`. It is `undefined` when every item renders.
	 */
	measureRef: ((node: Element | null) => void) | undefined
}

/** The window of a log that renders each item. @internal */
const FULL: ChatActivityWindow = {
	first: 0,
	last: Number.POSITIVE_INFINITY,
	paddingTop: 0,
	paddingBottom: 0,
	measureRef: undefined,
}

/**
 * Windows the items of a long `ChatActivity` over its scroll region.
 *
 * The items are the names of the phases and the rows, in order
 * (`activityItemKeys`). The scroller is that of the nearest scroll region,
 * such as the body of a sheet, or a box in the region that scrolls on its own
 * (`findRegionScroller`). The log does not own it, because the content above
 * the log scrolls with it. So the hook measures where the log starts in the
 * scroll content. A resize of the log, or of each ancestor of the log up to the
 * child of the scroller that holds it, measures again.
 *
 * The text of a row can wrap, and a row can hold a quote, so each item
 * measures its height. Each item keeps its height under its key, so a new
 * event holds the first item in view still (`useVirtualWindow`).
 *
 * The padding of the log stands in for the items outside the window, so the
 * log keeps its full height.
 *
 * @param enabled - Whether the log windows its items. When it is false, every
 * item renders.
 * @param keys - The key of each item, in order.
 * @param logRef - The element that holds the items.
 * @internal
 */
export function useChatActivityWindow({
	enabled,
	keys,
	logRef,
}: {
	enabled: boolean
	keys: readonly string[]
	logRef: RefObject<HTMLElement | null>
}): ChatActivityWindow {
	const [scrollMargin, setScrollMargin] = useState(0)

	useLayoutEffect(() => {
		const log = logRef.current

		const scroller = findRegionScroller(log)

		if (!enabled || !log || !scroller) return

		// A change under one pixel moves no item, so it does not render again.
		const measure = () => {
			const next = readScrollMargin(log, scroller)

			setScrollMargin((prev) => (Math.abs(prev - next) < 1 ? prev : next))
		}

		measure()

		if (typeof ResizeObserver === 'undefined') return

		const observer = new ResizeObserver(measure)

		observer.observe(log)

		observeAncestors(observer, log, scroller)

		return () => observer.disconnect()
	}, [enabled, logRef])

	const getScrollElement = useCallback(
		() => (enabled ? findRegionScroller(logRef.current) : null),
		[enabled, logRef],
	)

	const getItemKey = useCallback((index: number) => keys[index] ?? index, [keys])

	const count = keys.length

	const { virtualItems, topSpacer, bottomSpacer, measureRef } = useVirtualWindow({
		count: enabled ? count : 0,
		getScrollElement,
		estimateSize: FIRST_ROW_ESTIMATE,
		overscan: OVERSCAN,
		scrollMargin,
		getItemKey,
	})

	if (!enabled) return FULL

	// The window is a range of indexes. An empty window draws the first items,
	// and pads the bottom for the rest at the estimate, so a scroller that only
	// a maximum height bounds is at its cap when the virtualizer first measures it.
	const first = virtualItems[0]?.index ?? 0

	const last = virtualItems.at(-1)?.index ?? Math.min(count, UNMEASURED_ITEMS) - 1

	const paddingBottom =
		virtualItems.length === 0 ? Math.max(0, count - last - 1) * FIRST_ROW_ESTIMATE : bottomSpacer

	return {
		first,
		last,
		paddingTop: virtualItems.length === 0 ? 0 : topSpacer,
		paddingBottom,
		measureRef,
	}
}
