'use client'

import type { CSSProperties, RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { findRegionScroller } from '../../primitives/virtual/context'
import { useVirtualFocusKeep } from '../../primitives/virtual/use-virtual-focus-keep'
import { useVirtualTabReveal } from '../../primitives/virtual/use-virtual-tab-reveal'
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
	/** Whether the item at `index` renders. */
	shown: (index: number) => boolean
	/** Whether an item from `start` up to, not including, `end` renders. */
	reaches: (start: number, end: number) => boolean
	/**
	 * The style of the item at `index`. The window can keep an item out of
	 * view, such as the row that holds the focus. Between that item and the
	 * window, some items do not render. The next item that renders adds their
	 * height above itself.
	 */
	itemStyle: (index: number) => CSSProperties | undefined
	/** The height of the items above the window, which the log pads its top with. */
	paddingTop: number
	/** The height of the items below the window, which the log pads its bottom with. */
	paddingBottom: number
	/**
	 * The ref of each item that renders. The item carries its index in
	 * `data-index`. It is `undefined` outside a scroll region.
	 */
	measureRef: ((node: Element | null) => void) | undefined
}

/**
 * The reads of a window from its rendered items. `gaps` gives the index of
 * each, and the height of the items that do not render before it.
 * @internal
 */
function toWindowReads(gaps: ReadonlyMap<number, number>) {
	return {
		shown: (index: number) => gaps.has(index),
		reaches: (start: number, end: number) =>
			[...gaps.keys()].some((index) => index >= start && index < end),
		itemStyle: (index: number) => {
			const gap = gaps.get(index) ?? 0

			return gap > 0 ? { marginTop: gap } : undefined
		},
	}
}

/** The window of a log outside a scroll region, which renders each item. @internal */
const FULL: ChatActivityWindow = {
	shown: () => true,
	reaches: () => true,
	itemStyle: () => undefined,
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
 * In a scroll region, a log that renders `whole` keeps each item in the
 * window, so each item measures. A log that grows past 100 events then has
 * the height of each item, and the first window holds the item in view still.
 * The window also keeps the row that holds the focus (`useVirtualFocusKeep`),
 * so a scroll does not take the focus out of the log. A Tab from that row
 * first brings it into view (`useVirtualTabReveal`).
 *
 * The padding of the log stands in for the items outside the window, so the
 * log keeps its full height.
 *
 * @param enabled - Whether the log is in a scroll region. When it is false,
 * every item renders, and no item measures.
 * @param whole - Whether every item renders in the region, as for a log of
 * at most 100 events, or a print.
 * @param keys - The key of each item, in order.
 * @param logRef - The element that holds the items.
 * @internal
 */
export function useChatActivityWindow({
	enabled,
	whole,
	keys,
	logRef,
}: {
	enabled: boolean
	whole: boolean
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

	const findIndex = useCallback((key: string | number) => keys.indexOf(String(key)), [keys])

	const { keep: focusKeep } = useVirtualFocusKeep(logRef, { getItemKey, findIndex })

	const count = keys.length

	const every = useMemo(() => Array.from({ length: count }, (_, index) => index), [count])

	const { virtualItems, topSpacer, bottomSpacer, gaps, measureRef, reveal } = useVirtualWindow({
		count: enabled ? count : 0,
		getScrollElement,
		estimateSize: FIRST_ROW_ESTIMATE,
		overscan: OVERSCAN,
		scrollMargin,
		getItemKey,
		keep: whole ? every : focusKeep,
	})

	// A Tab from the focused row out of view first brings it into view, so the
	// focus goes on to the next row of the log.
	useVirtualTabReveal(logRef, reveal, enabled && !whole)

	if (!enabled) return FULL

	if (virtualItems.length === 0) {
		// The window holds no item until the scroller measures. A whole log draws
		// each item. A long log draws the first items, and pads the bottom for the
		// rest at the estimate, so a scroller that only a maximum height bounds is
		// at its cap when the virtualizer first measures it.
		const drawn = whole ? count : Math.min(count, UNMEASURED_ITEMS)

		return {
			...toWindowReads(new Map(Array.from({ length: drawn }, (_, index) => [index, 0]))),
			paddingTop: 0,
			paddingBottom: (count - drawn) * FIRST_ROW_ESTIMATE,
			measureRef,
		}
	}

	return {
		...toWindowReads(new Map(virtualItems.map((item, at) => [item.index, gaps[at] ?? 0]))),
		paddingTop: topSpacer,
		paddingBottom: bottomSpacer,
		measureRef,
	}
}
