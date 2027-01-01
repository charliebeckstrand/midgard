'use client'

import type { VirtualItem } from '@tanstack/virtual-core'
import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { createKeyFinder } from '../../primitives/virtual/use-virtual-focus-keep'
import { useVirtualTabReveal } from '../../primitives/virtual/use-virtual-tab-reveal'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { whenLanded } from '../../utilities/transition-landed'
import { useGridNavContext } from './context'
import type { GridItemList, GridItemMotion, GridItemPhase } from './engine/grid-items/items'
import type { ResolvedInfiniteScroll } from './grid-data-resolvers'
import type { GridScrollRowIntoView } from './use-grid-navigation'
import { REVEAL_PROPERTY } from './use-grid-reveal-hold'
import { useGridRowsRendered } from './use-grid-rows-rendered'
import { useGridWindowKeep } from './use-grid-window-keep'
import { useGridWindowOffsets } from './use-grid-window-offsets'

/**
 * The window wiring that the grid passes to a windowed body.
 *
 * @internal
 */
export type GridWindowOptions = {
	scrollRef: RefObject<HTMLDivElement | null>
	/**
	 * The row height: the measured row (see `useGridRowHeight`), else a first
	 * guess until a row measures. The window
	 * uses it as the first guess for each row that is not closing.
	 */
	estimateSize: number
	/**
	 * The height that CSS gives a row, as a CSS length: `GRID_ROW_PITCH`, or
	 * `GRID_EXPANDER_ROW_PITCH` with a detail expander. It is `undefined` when a
	 * row measures. The window gives its
	 * spacers as CSS lengths of this height. Thus the server paint has the
	 * scroll height that those rows give after hydration.
	 */
	pitch: string | undefined
	/** Whether a row of a flat body differed from the estimate, so its window measures each row. */
	mixed: boolean
	overscan: number
	/**
	 * Called once the window's rows render. It re-fits the columns, for the fit
	 * that had no rows to measure (see `useGridColumnSizing`), and reads the row
	 * height (see `useGridRowHeight`). Called from a layout effect, so the widths
	 * and the height land before those rows paint.
	 */
	onRowsRendered: () => void
	/**
	 * Whether the window also renders its first window, for the fit that reads
	 * those rows again (see `useGridColumnSizing`).
	 */
	firstWindow: boolean
	/** Whether the header sticks, so the window aligns a row below it. */
	stickyHeader: boolean
	/** The cursor's row scroller. The body sets it while it is mounted, so the cursor can reach a row outside the window. */
	scrollIntoViewRef: RefObject<GridScrollRowIntoView | null>
	/** Infinite-scroll gates driving end-detection and the trailing loading/end/error row, or `null` when off. Only a flat body reads them. */
	infiniteScroll: ResolvedInfiniteScroll | null
}

/**
 * The closing rows of a windowed body, as {@link useGridWindow} reads
 * them, by the React key of each item. `motions` holds the motion of each row.
 * `release` drops a closing row whose reveal landed. `retain` drops each
 * closing row whose key is not in the set.
 *
 * @internal
 */
export type GridWindowClosing = {
	motions: ReadonlyMap<string, GridItemMotion>
	release: (key: string) => void
	retain: (keys: ReadonlySet<string>) => void
}

/** The part of a window item that the window reads. @internal */
type WindowItem = { key: string; reactKey: string; size?: number; phase: GridItemPhase }

/**
 * What each commit records of its window: the rendered items, the index of an
 * item key, and the height of the sticky head. A commit writes only these
 * references. {@link gridWindowView} reads them when a toggle needs them.
 * @internal
 */
export type GridWindowRecord = {
	virtualItems: readonly VirtualItem[]
	findIndex: (key: string) => number
	paddingStart: number
}

/** The record before the first commit, which holds no rendered item. @internal */
export const NO_WINDOW_RECORD: GridWindowRecord = {
	virtualItems: [],
	findIndex: () => -1,
	paddingStart: 0,
}

/**
 * Where an item sat in the last commit, against the top edge of the part of
 * the scroller that the reader sees. That edge is the scroll offset plus the
 * sticky head, which covers the rows under it.
 *
 * - `above` ends at or above the top edge. An item outside the window before
 *   its first row is above too.
 * - `top` crosses the top edge.
 * - `in` starts at or below the top edge.
 * - `below` is outside the window after its last row.
 *
 * @internal
 */
type GridItemEdge = 'above' | 'top' | 'in' | 'below'

/**
 * The last committed window as a toggle reads it. It gives the edge of an
 * item, the height of a rendered item, and the height of the viewport. @internal
 */
export type GridWindowView = {
	edge: (key: string) => GridItemEdge | undefined
	size: (key: string) => number | undefined
	viewport: number
}

/**
 * Builds the {@link GridWindowView} of a record. It reads the scroll offset
 * and the viewport height from the scroller once.
 *
 * @internal
 */
export function gridWindowView(
	record: GridWindowRecord,
	scroller: HTMLElement | null,
): GridWindowView {
	const top = (scroller?.scrollTop ?? 0) + record.paddingStart

	// The first rendered item that ends below the top edge. An item outside the
	// window before it is above the view. A kept row above the window ends above
	// the edge, so the rows between it and the window are above the view too.
	const first =
		(record.virtualItems.find((virtualItem) => virtualItem.end > top) ?? record.virtualItems[0])
			?.index ?? -1

	let rendered: Map<string, VirtualItem> | null = null

	const item = (key: string) => {
		rendered ??= new Map(
			record.virtualItems.map((virtualItem) => [String(virtualItem.key), virtualItem]),
		)

		return rendered.get(key)
	}

	return {
		viewport: scroller?.clientHeight ?? 0,
		size: (key) => item(key)?.size,
		edge: (key) => {
			const virtualItem = item(key)

			if (virtualItem) {
				if (virtualItem.end <= top) return 'above'

				return virtualItem.start < top ? 'top' : 'in'
			}

			const index = record.findIndex(key)

			if (index < 0 || first < 0) return undefined

			return index < first ? 'above' : 'below'
		},
	}
}

/**
 * Drives the window of a Grid body over its item list. It returns the body ref,
 * the rendered items, the two spacer heights, and the measure ref that each
 * rendered row of a measured window attaches. After each commit it writes the
 * window to `recordRef`. It releases a closing row when its reveal lands, and
 * it drops each closing row that the commit does not render (see
 * {@link GridWindowClosing}).
 *
 * @remarks A `measured` window caches each measured height against the item
 * key. Before a row measures, a closing row guesses the height that it had in
 * view, so its new key moves no row. Every other row guesses `estimateSize`. A
 * window that does not measure assumes `estimateSize` for each row, and it keys
 * each row by its index. This is the window of a flat body while no row differs
 * from the estimate. The scroll margin and the paddings come from {@link useGridWindowOffsets}, and the
 * columns fit again through {@link useGridRowsRendered}.
 *
 * An insert or a removal above the first row in view does not move that row.
 * The start anchor of a measured `useVirtualWindow` holds it still.
 *
 * The window keeps the row of the cursor and the row that holds focus mounted
 * out of view (see {@link useGridWindowKeep}). The cursor names a row by its
 * item key, or by its data row index when it walks data rows only, which in a
 * flat body is the index of its item. Each row carries its index as
 * `data-index`.
 *
 * The scroller of a measured window has
 * `overflow-anchor: none` (see `k.sticky.wrapper.windowed`), so the start anchor is
 * the only correction. The native scroll anchoring of the browser can keep a
 * stale correction after a clamp at the scroll end. A panel that opens there
 * then moves the rows in view by its height.
 *
 * @internal
 */
export function useGridWindow<I extends WindowItem>(
	list: GridItemList<I>,
	options: Omit<GridWindowOptions, 'mixed'> & { measured: boolean },
	recordRef: RefObject<GridWindowRecord>,
	closing: GridWindowClosing,
) {
	const {
		scrollRef,
		estimateSize,
		pitch,
		overscan,
		onRowsRendered,
		firstWindow,
		stickyHeader,
		measured,
	} = options

	const bodyRef = useRef<HTMLTableSectionElement>(null)

	const getScrollElement = useCallback(() => scrollRef.current, [scrollRef])

	const offsets = useGridWindowOffsets(bodyRef, scrollRef, stickyHeader)

	const { count, at } = list

	// Each new item list gives a new estimate. The virtualizer then rebuilds the
	// row positions, which a new list needs.
	const estimate = useCallback(
		(index: number) => at(index)?.size ?? estimateSize,
		[at, estimateSize],
	)

	// The key of a row that holds the focus stays with the row when the list
	// changes around it, in a flat body too. The finder builds the index of the
	// keys at its first call, so a flat body that holds no focus builds none.
	const getItemKey = useCallback((index: number) => at(index)?.key ?? index, [at])

	const findKey = useMemo(() => createKeyFinder(count, getItemKey), [count, getItemKey])

	const findIndex = useCallback(
		(key: string | number) => {
			if (typeof key === 'number') return key < count ? key : -1

			return findKey(key)
		},
		[count, findKey],
	)

	const keep = useGridWindowKeep(bodyRef, { getItemKey, findIndex })

	const virtualWindow = useVirtualWindow({
		count,
		getScrollElement,
		estimateSize: measured ? estimate : estimateSize,
		overscan,
		...offsets,
		getItemKey: measured ? getItemKey : undefined,
		keep,
		keepFirst: firstWindow,
		pitch,
	})

	// A Tab from a kept row first brings the row into view, so the focus goes to
	// the next row. The controls of a cursor grid are not tab stops
	// (`useGridTabStops`): a Tab there moves the cursor or leaves the grid.
	useVirtualTabReveal(bodyRef, virtualWindow.reveal, !useGridNavContext().enabled)

	// Once the window's rows render, the autosizer fits the columns again, and the
	// grid reads the row height.
	useGridRowsRendered(virtualWindow.virtualItems.length, onRowsRendered)

	// Each commit records its window by reference. A toggle reads it later
	// through `gridWindowView`, so a commit with no toggle reads nothing.
	useLayoutEffect(() => {
		recordRef.current = {
			virtualItems: virtualWindow.virtualItems,
			findIndex,
			paddingStart: offsets.scrollPaddingStart,
		}
	})

	// A closing row leaves the list when its reveal lands. After each commit, the
	// body reads the reveal transitions under each closing row that it renders
	// (`whenLanded`), and releases the row when they land. A cancel lands too, as
	// when an ancestor's `display: none` interrupts the close. A close that
	// reverses an open reads only the close, because the open is canceled before
	// the read. A closing row that this commit does not render has no node, so its
	// reveal cannot land. This is so for a row that left the window, and for a row
	// whose item left the list, as after a filter. If the row comes back, it mounts
	// closed and runs no transition. The body thus drops it in the commit that
	// does not render it.
	useLayoutEffect(() => {
		const keys = [...closing.motions].flatMap(([key, motion]) =>
			motion.phase === 'closing' ? [key] : [],
		)

		if (keys.length === 0) return

		const rendered = new Set<string>()

		const cancels: (() => void)[] = []

		for (const virtualItem of virtualWindow.virtualItems) {
			const item = at(virtualItem.index)

			if (item?.phase !== 'closing') continue

			const key = item.reactKey

			rendered.add(key)

			const row = bodyRef.current?.querySelector(`:scope > tr[data-index="${virtualItem.index}"]`)

			cancels.push(whenLanded(row ?? null, REVEAL_PROPERTY, () => closing.release(key)))
		}

		if (keys.some((key) => !rendered.has(key))) closing.retain(rendered)

		return () => {
			for (const cancel of cancels) cancel()
		}
	})

	// While this body is mounted, it scrolls the row that the cursor names into
	// the window before the cursor points at it.
	const { scrollIntoViewRef } = options

	const { scrollToIndex } = virtualWindow

	// The app can send the grid to a row in the commit that mounts it. The window
	// has no scroller and no rows then, so the last such request waits.
	const ready = virtualWindow.virtualItems.length > 0

	const waiting = useRef<Parameters<GridScrollRowIntoView> | null>(null)

	useLayoutEffect(() => {
		const scroll: GridScrollRowIntoView = (row, align = 'auto') => {
			if (!ready) {
				waiting.current = [row, align]

				return
			}

			const index = findIndex(row)

			if (index >= 0) scrollToIndex(index, { align })
		}

		scrollIntoViewRef.current = scroll

		if (ready && waiting.current) {
			scroll(...waiting.current)

			waiting.current = null
		}

		return () => {
			scrollIntoViewRef.current = null
		}
	}, [scrollIntoViewRef, scrollToIndex, findIndex, ready])

	return { bodyRef, ...virtualWindow }
}
