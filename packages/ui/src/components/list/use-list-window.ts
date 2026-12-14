'use client'

import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { findRegionScroller } from '../../primitives/virtual/context'
import {
	createKeyFinder,
	useVirtualFocusKeep,
} from '../../primitives/virtual/use-virtual-focus-keep'
import { useVirtualTabReveal } from '../../primitives/virtual/use-virtual-tab-reveal'
import { pitchLength, useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { FIRST_ROW_ESTIMATE, OVERSCAN } from '../../primitives/virtual/virtual-policy'
import { observeAncestors, readScrollMargin } from '../../utilities/scroll-margin'
import type { ListRowPosition } from './context'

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
 * The rows that an empty window draws: the first rows, and each kept row
 * after them (`keepKey`, the kept indexes joined by commas). @internal
 */
function standInRows(count: number, keepKey: string) {
	const first = Math.min(count, UNMEASURED_ROWS)

	const kept = keepKey === '' ? [] : keepKey.split(',').map(Number)

	const indexes = [
		...Array.from({ length: first }, (_, index) => index),
		...kept.filter((index) => index >= first && index < count).sort((a, b) => a - b),
	]

	return indexes.map((index) => ({ index, count, gap: 0 }))
}

/**
 * Where the list sits in its scroller, and the height of a row, in pixels.
 * `scrollMargin` is the distance from the top of the scroll content to the
 * first row, `gap` is the space between two rows, and `row` is the height that
 * CSS gives each row.
 *
 * @internal
 */
type ListFrame = { scrollMargin: number; gap: number; row: number }

/** The frame until the list lays out. @internal */
const FIRST_FRAME: ListFrame = { scrollMargin: 0, gap: 0, row: FIRST_ROW_ESTIMATE }

/** What {@link useListWindow} hands back to {@link List}. @internal */
export type ListWindow = {
	/**
	 * The rows to render, in order, or `null` for every row. Each row has its
	 * index, the row count, and the height of the rows that do not render
	 * between it and the row before it.
	 */
	rows: readonly (ListRowPosition & { index: number })[] | null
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
 * measures no row. The window keeps the row that holds the focus
 * (`useVirtualFocusKeep`), so a scroll does not take the focus out of the list.
 * A Tab from that row first brings it into view (`useVirtualTabReveal`), so
 * the focus goes on to the next row of the list. The rows keep their keys, so a change of the items holds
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

		const scroller = findRegionScroller(list)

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
		() => (enabled ? findRegionScroller(listRef.current) : null),
		[enabled, listRef],
	)

	const findIndex = useMemo(() => createKeyFinder(count, getItemKey), [count, getItemKey])

	const { keep } = useVirtualFocusKeep(listRef, { getItemKey, findIndex, enabled })

	const { virtualItems, topSpacer, bottomSpacer, gaps, reveal } = useVirtualWindow({
		count: enabled ? count : 0,
		getScrollElement,
		estimateSize: frame.row,
		overscan: OVERSCAN,
		scrollMargin: frame.scrollMargin,
		gap: frame.gap,
		getItemKey,
		pitch: ROW_PITCH,
		keep,
	})

	useVirtualTabReveal(listRef, reveal, enabled)

	// One array for each window, so a render that keeps the window lets the list
	// keep its row elements. An empty window draws the first rows, and each
	// kept row after them. The list can start to window with the focus in a row
	// past the first rows. The scroller measures before the paint, so the kept
	// row is not seen at that place.
	const keepKey = keep.join(',')

	const rows = useMemo(
		() =>
			virtualItems.length === 0
				? standInRows(count, keepKey)
				: virtualItems.map((item, at) => ({ index: item.index, count, gap: gaps[at] ?? 0 })),
		[virtualItems, gaps, count, keepKey],
	)

	if (!enabled) return { rows: null, paddingTop: 0, paddingBottom: 0 }

	// The padding stands in for the rows that the empty window does not draw, so a
	// scroller that only a maximum height bounds is at its cap when the virtualizer
	// first measures it. Without it, the first window fills only the height of the
	// first rows, and the growth of the scroller renders the list again.
	if (virtualItems.length === 0) {
		const rest = Math.max(0, count - rows.length)

		return { rows, paddingTop: 0, paddingBottom: pitchLength(rest, ROW_PITCH) }
	}

	return { rows, paddingTop: topSpacer, paddingBottom: bottomSpacer }
}
