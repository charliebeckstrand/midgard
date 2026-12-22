'use client'

import type { Range, VirtualItem, VirtualizerOptions } from '@tanstack/virtual-core'
import {
	Virtualizer,
	defaultRangeExtractor,
	elementScroll,
	measureElement,
	observeElementOffset,
	observeElementRect,
} from '@tanstack/virtual-core'
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useHydrated } from '../../hooks/use-hydrated'
import { clamp } from '../../utilities/clamp'

/**
 * Options for {@link useVirtualWindow}: the item count, the size estimate, and the overscan.
 *
 * @internal
 */
export type VirtualWindowOptions = {
	/** Total number of items in the full (unvirtualized) list. */
	count: number
	/** Returns the scroll container, or null before it mounts. */
	getScrollElement: () => HTMLElement | null
	/**
	 * Row height in pixels, as one number or as a function of the index. On the
	 * uniform path every row must match it. On the measured path it is only the
	 * first guess for a row that has not measured yet. Keep a function's identity
	 * stable, because each new identity makes a new estimate getter.
	 */
	estimateSize: number | ((index: number) => number)
	/** Rows to render outside the viewport on each side. */
	overscan: number
	/**
	 * The distance in pixels from the top of the scroll content to the first
	 * item. Content above the list, such as a table head, sets it. Without it,
	 * `scrollToIndex` misplaces each row by that distance.
	 *
	 * @defaultValue 0
	 */
	scrollMargin?: number
	/**
	 * The space in pixels between two rows, such as the `gap` of a flex column.
	 * A measured row does not include it, so without it each row lands one gap
	 * higher per row above it.
	 *
	 * @defaultValue 0
	 */
	gap?: number
	/**
	 * The height in pixels of sticky content over the top edge of the scroller,
	 * such as a sticky table head. `scrollToIndex` aligns a row below it, so the
	 * row does not go under it.
	 *
	 * @defaultValue 0
	 */
	scrollPaddingStart?: number
	/**
	 * The height in pixels of sticky content over the bottom edge of the
	 * scroller, such as a sticky footer row. `scrollToIndex` aligns a row above
	 * it, so the row does not go under it.
	 *
	 * @defaultValue 0
	 */
	scrollPaddingEnd?: number
	/**
	 * The indices of the items that the window renders also when they are out of
	 * view. A list keeps the row that holds focus, or the row that
	 * `aria-activedescendant` names, so a scroll does not unmount it. Each kept
	 * item renders at its true position, and `gaps` gives the height of the rows
	 * between it and the window. The window ignores an index outside the list.
	 *
	 * @defaultValue []
	 */
	keep?: readonly number[]
	/**
	 * Whether the window also renders the items of its first window. The first
	 * window is the items that a window at the scroll offset 0 renders, plus
	 * the overscan. Its height is the larger of the scroller height now and the
	 * height of the first commit that held items. In a server render and in the
	 * hydration render, that height is {@link FIRST_WINDOW_RECT}. A caller that
	 * measures the rendered items sets it for the commit of a measurement. The
	 * measurement then sees the items at the start of the list, as a fresh
	 * mount does. Each item renders at its true position, as a kept item does
	 * (see `keep`). Before the first window, it adds no item.
	 *
	 * @defaultValue false
	 */
	keepFirst?: boolean
}

/**
 * Options for the measured path of {@link useVirtualWindow}: the uniform options
 * plus the stable row key that turns measurement on.
 *
 * @internal
 */
export type MeasuredVirtualWindowOptions = VirtualWindowOptions & {
	/**
	 * Returns a stable key for the row at `index`. The virtualizer caches each
	 * measured height against this key, so a height stays with its row when rows
	 * are inserted above it. Memoize it over the data it reads: a new identity
	 * rebuilds every row position, and a stale one keeps the old keys.
	 */
	getItemKey: (index: number) => VirtualItem['key']
	/**
	 * The edge the window holds when rows change size or the list changes
	 * length. With `'end'`, a row that grows while the reader sits at the end
	 * keeps the end in view. A list that is pinned to its newest row, such as a
	 * chat transcript, sets it. With `'start'`, the first row in view holds
	 * still when rows above it are inserted or removed.
	 *
	 * @remarks The anchor has no mount arm. A list that must open at its end
	 * calls `scrollToIndex(count - 1, { align: 'end' })` once its window holds rows.
	 *
	 * @defaultValue 'start'
	 */
	anchorTo?: VirtualizerOptions<HTMLElement, Element>['anchorTo']
	/**
	 * How the window follows a row appended at the end. It follows only when the
	 * reader sat at the end before the append, so a reader who scrolled up stays
	 * where they are. `true` jumps, and a `ScrollBehavior` names the motion.
	 * It acts only with `anchorTo: 'end'`.
	 *
	 * @defaultValue false
	 */
	followOnAppend?: VirtualizerOptions<HTMLElement, Element>['followOnAppend']
}

/**
 * The row pitch of {@link useVirtualWindow}, on either path.
 *
 * @internal
 */
export type VirtualWindowPitch = {
	/**
	 * The height of a row plus the gap after it, as a CSS length, such as
	 * `calc(var(--row) + var(--gap))`, or `undefined` for pixel spacers. Each row
	 * must have this height in CSS while the caller gives it. On the measured
	 * path, the spacers also go back to pixels when a row measures to a size that
	 * is not its estimate. They also do so while the virtualizer holds a scroll
	 * correction. The uniform path does not measure, so a caller whose
	 * rows can be taller gives the pitch only until it knows the row height.
	 * Until then each spacer is a CSS length: its rows times this pitch. A server
	 * render thus paints the scroll height that the rows give after hydration.
	 */
	pitch: string | undefined
}

/**
 * Tells the virtualizer to adjust the scroll offset when a row above the
 * viewport changes size, in each scroll direction. The library default makes
 * no adjustment while the reader scrolls up, so the content in view drifts by
 * the height difference. The measured path sets this, and the uniform path
 * keeps the default. A row under sticky content at the top edge, which
 * `scrollPaddingStart` names, is above the viewport too, because the reader
 * cannot see it. An empty row that ends at the top edge is above it as well.
 * Rows that an insert adds there at 0 pixels sit before the first row in view.
 *
 * A row that spans the top edge counts only on its first measurement, as in
 * the library default. Its estimate is then wrong over its full height, and
 * that height starts above the edge. A later measurement changes the row
 * below its start, such as a chat reply that grows while it streams. An
 * adjustment there moves the text in view by the growth (TanStack/virtual#1218).
 * The library calls this predicate before it caches the new size, so a key
 * that the cache does not hold is a first measurement.
 *
 * @internal
 */
const adjustAboveViewport = (
	item: VirtualItem,
	_delta: number,
	instance: Virtualizer<HTMLElement, Element>,
): boolean => {
	const top = viewTop(instance)

	return item.end <= top || (item.start < top && !instance.itemSizeCache.has(item.key))
}

/**
 * Tells the virtualizer to keep the scroll offset, whatever row measures. A
 * window that changes from the uniform path to the measured path measures rows
 * that the browser laid out at their real height already. Their measurement
 * moves no content, so an adjustment would move the rows in view. @internal
 */
const keepOffset = (): boolean => false

/** The top edge of the part of the scroller that the reader sees. @internal */
function viewTop(instance: Virtualizer<HTMLElement, Element>): number {
	return (instance.scrollOffset ?? 0) + instance.options.scrollPaddingStart
}

/**
 * The private method of the virtualizer that applies a scroll correction. A
 * scroll correction is a move that keeps the content in view still when the
 * content above it changes. It writes the offset, and it records the write, so that the
 * `scroll` handler reads the next event as the result of this write. It adds
 * the move to `scrollOffset` at once. While a touch on iOS or a wheel in Safari
 * controls the scroller, or the scroller bounces past an edge, it holds the
 * move. It renders the rows shifted by the move, and it writes the move when it can.
 * @internal
 */
type ScrollCorrection = {
	applyScrollAdjustment: (delta: number, behavior?: ScrollBehavior) => boolean
	/** The end of the scroller, live from the DOM, plus the held move. */
	getMaxScrollOffset: () => number
}

/**
 * Measures a row as `measureElement` of virtual-core does, but a measurement
 * without a `ResizeObserver` entry reads the DOM. Since 3.17 the library
 * returns the cached size of the key there. A row that attaches again, such
 * as a row of a group that opens again, then keeps the size that it had when
 * it detached. The `ResizeObserver` callback corrects it only after the
 * commit, and that correction renders the list again. `measureOnAttach` also
 * needs the size of the DOM. @internal
 */
function measureLive(
	element: Element,
	entry: ResizeObserverEntry | undefined,
	instance: Virtualizer<HTMLElement, Element>,
): number {
	return entry ? measureElement(element, entry, instance) : (element as HTMLElement).offsetHeight
}

/**
 * Set while the virtualizer applies a row measurement. A change that a
 * row ref causes renders plainly, not in a `flushSync`, because a row ref
 * measures inside the commit of React, where `flushSync` cannot flush and warns.
 * The plain render lands in that commit, before the paint.
 *
 * The flag does not cover a `ResizeObserver` callback. The library measures each
 * entry of the callback first, and it notifies one time after them, when the
 * flag is off. A callback that moved the scroll offset thus renders in a
 * `flushSync`, and the rows and the offset land in one paint. That render mounts
 * and unmounts rows inside the observation loop of the browser. The library
 * observes a row that mounts there from the next frame on, so the browser does
 * not report a loop with undelivered notifications.
 *
 * @internal
 */
let measuring = false

/**
 * The size in pixels that a window anchored to its start assumes for the
 * scroller in a server render and in the hydration render. A server render thus
 * paints the first rows, and the hydration render matches them. A window that
 * mounts after the hydration assumes no size, because no server markup waits
 * for it. Its first window then holds no rows, and the scroller measures before
 * the paint. A larger first window there costs the mount of each row past the
 * real height. The window needs only an upper bound of the height in view,
 * because the rows past the real height unmount out of view when the scroller
 * measures. The height is that of a tall screen. A scroller that shows more of
 * its height than this, such as a full-height list on a zoomed-out page, still
 * gets its lower rows after hydration. A window anchored to its end assumes no
 * size, because its first rows are the last rows. Its caller draws them until
 * the scroller measures, as a chat transcript does.
 *
 * @internal
 */
const FIRST_WINDOW_RECT = { width: 0, height: 1440 }

/**
 * Returns the ref callback that measures each row in the commit that attaches
 * it. The library's `measureElement` does not measure a row that attaches
 * while its `isScrolling` flag is set. Each `scroll` event sets that flag for
 * 150 ms, and a start-anchor move or a scroll adjustment sends a `scroll`
 * event. Such a row keeps its size estimate until a `ResizeObserver` callback
 * measures it. Until then the rendered rows do not agree with the item
 * positions. A start-anchor move then holds the row at a position that the
 * layout does not have. A render between the commit and that callback can
 * also attach more rows that did not measure. This callback measures the row
 * at once. Its scroll adjustment and the render that follows it then land in
 * the same commit.
 *
 * @internal
 */
function measureOnAttach(
	virtualizer: Virtualizer<HTMLElement, Element>,
): (node: Element | null) => void {
	return (node) => {
		virtualizer.measureElement(node)

		// The library measured the row already when it did not count a scroll.
		if (!node?.isConnected || !virtualizer.isScrolling) return

		const index = virtualizer.indexFromElement(node)

		virtualizer.resizeItem(index, virtualizer.options.measureElement(node, undefined, virtualizer))
	}
}

/**
 * The item positions after each measurement so far. `measurementsCache` is a
 * view that the virtualizer updates only when it computes its positions again.
 * A row that measures in a commit leaves that view stale until then.
 * `getTotalSize` computes the positions again. @internal
 */
function freshMeasurements(instance: Virtualizer<HTMLElement, Element>): VirtualItem[] {
	instance.getTotalSize()

	return instance.measurementsCache
}

/**
 * A row that the start anchor can hold: its index, its key, and its distance
 * from the scroll offset. @internal
 */
type StartAnchorRow = { index: number; key: VirtualItem['key']; offset: number }

/**
 * What a commit records for the start anchor. It holds the count and the key
 * getter of that render. It also holds the rendered rows that end below the
 * top edge, in order. The layout effect reads each distance after the rows of
 * the commit measure. @internal
 */
type StartAnchorRecord = {
	count: number
	getItemKey: (index: number) => VirtualItem['key']
	rows: readonly StartAnchorRow[]
}

/**
 * Records the rendered rows that end below the top edge, with fresh positions.
 * At the offset zero it records no row, so the next list change keeps the top.
 * The native scroll anchoring of the browser keeps no anchor there too. A
 * reader at the top of a filtered list then sees the top of the full list when
 * the filter clears. The first row in view does not stay at the top.
 * @internal
 */
function recordStartAnchor(
	instance: Virtualizer<HTMLElement, Element>,
	count: number,
	getItemKey: (index: number) => VirtualItem['key'],
	renderedItems: readonly VirtualItem[],
): StartAnchorRecord {
	const measurements = freshMeasurements(instance)

	const offset = instance.scrollOffset ?? 0

	const top = offset + instance.options.scrollPaddingStart

	const rows: StartAnchorRow[] = []

	if (offset < 1) return { count, getItemKey, rows }

	for (const { index, key } of renderedItems) {
		const item = measurements[index]

		if (item && item.end > top) rows.push({ index, key, offset: item.start - offset })
	}

	return { count, getItemKey, rows }
}

/**
 * The index of `key` in the new list. It tries the old index, then the
 * rendered window, and only then the whole list, through `listIndex`. @internal
 */
function indexOfKey(
	key: VirtualItem['key'],
	oldIndex: number,
	count: number,
	getItemKey: (index: number) => VirtualItem['key'],
	renderedItems: readonly VirtualItem[],
	listIndex: () => ReadonlyMap<VirtualItem['key'], number>,
): number {
	if (oldIndex < count && getItemKey(oldIndex) === key) return oldIndex

	const rendered = renderedItems.find((item) => item.key === key)

	if (rendered) return rendered.index

	return listIndex().get(key) ?? -1
}

/** The index of each key of the list, the first one where a key repeats. @internal */
function buildKeyIndex(
	count: number,
	getItemKey: (index: number) => VirtualItem['key'],
): Map<VirtualItem['key'], number> {
	const index = new Map<VirtualItem['key'], number>()

	for (let at = 0; at < count; at++) {
		const key = getItemKey(at)

		if (!index.has(key)) index.set(key, at)
	}

	return index
}

/**
 * Holds the first recorded row that is still in the list at the distance it
 * had from the scroll offset. It moves the scroller, and takes the new offset
 * into the virtualizer as its `scroll` handler does. The next render then
 * places its window at the new offset, before the paint. The positions include
 * each row that measured in this commit.
 *
 * @param renderedItems - The rendered items of the render.
 * @returns The record of the new list, or `null` when the list did not change.
 * @internal
 */
function holdStartAnchor(
	virtualizer: Virtualizer<HTMLElement, Element>,
	record: StartAnchorRecord,
	count: number,
	getItemKey: (index: number) => VirtualItem['key'],
	renderedItems: readonly VirtualItem[],
): StartAnchorRecord | null {
	if (record.count === count && record.getItemKey === getItemKey) return null

	const element = virtualizer.scrollElement

	const correction = virtualizer as unknown as ScrollCorrection

	const measurements = freshMeasurements(virtualizer)

	// A recorded row that left the list misses both fast paths. The first miss
	// builds one index of the list, and each later miss reads it, so a change
	// that drops many rows scans the list once, not once for each row.
	let keyIndex: Map<VirtualItem['key'], number> | null = null

	const listIndex = () => {
		keyIndex ??= buildKeyIndex(count, getItemKey)

		return keyIndex
	}

	for (const row of record.rows) {
		const index = indexOfKey(row.key, row.index, count, getItemKey, renderedItems, listIndex)

		const start = index < 0 ? undefined : measurements[index]?.start

		if (start === undefined) continue

		if (element) {
			// The commit is in the layout, so the height of the scroller is the new
			// height. The bound includes a held move, as the offset does. A scroller
			// that cannot move to the target goes to the nearest
			// offset that it can reach. A scroller that does not scroll thus takes
			// no change. The virtualizer gets no `scroll` event for a write that
			// does not move the scroller, so it must not get such a move.
			const max = Math.max(0, correction.getMaxScrollOffset())

			const delta = clamp(start - row.offset, 0, max) - (virtualizer.scrollOffset ?? 0)

			if (Math.abs(delta) >= 1) {
				correction.applyScrollAdjustment(delta)
			}
		}

		const offset = start - (virtualizer.scrollOffset ?? 0)

		return { count, getItemKey, rows: [{ index, key: row.key, offset }] }
	}

	return { count, getItemKey, rows: [] }
}

/**
 * The state of the virtualizer that a render reads, less `isScrolling`: the
 * visible range, the version of the measured sizes, and the total size. While
 * the virtualizer holds a scroll correction (see {@link ScrollCorrection}), the
 * rows and the total size include the held move. The end of the hold changes
 * them, and it changes neither the range nor a measured size. @internal
 */
type WindowState = { start: number | null; end: number | null; sizes: number; total: number }

/**
 * The fields of the virtualizer that {@link windowFields} reads, and that a new
 * estimate writes. The size version is private in virtual-core. @internal
 */
type WindowFields = { itemSizeCacheVersion: number }

/**
 * The visible range and the size version of the virtualizer, as its fields
 * hold them now. @internal
 */
function windowFields(instance: Virtualizer<HTMLElement, Element>): Omit<WindowState, 'total'> {
	return {
		start: instance.range?.startIndex ?? null,
		end: instance.range?.endIndex ?? null,
		sizes: (instance as unknown as WindowFields).itemSizeCacheVersion,
	}
}

/**
 * Whether the virtualizer still gives the window of `state`. It reads the
 * fields first, and the total size only when they are the same. A row that
 * measures changes the size version, so no item position is computed between two
 * `resizeItem` calls of one commit. @internal
 */
function holdsState(instance: Virtualizer<HTMLElement, Element>, state: WindowState): boolean {
	const { start, end, sizes } = windowFields(instance)

	return (
		state.start === start &&
		state.end === end &&
		state.sizes === sizes &&
		state.total === instance.getTotalSize()
	)
}

/**
 * Reads the height of the scroller into the virtualizer before a scroll
 * command. The rect observer of virtual-core reports a new height only at the
 * end of the next frame. A command in that gap aligns against the old
 * height. A scroller that only `maxHeight` bounds grows when rows replace a
 * shorter stand-in, such as the loading skeleton of a grid. A step to a row in
 * full view then moved the scroller, because the old height put the row below
 * the bottom edge.
 *
 * It reads `clientHeight`, as the rect observer of virtual-core does. That
 * is the height inside the borders and the horizontal scrollbar, which a
 * transform does not change. A difference of one pixel or less can come from a rounded
 * value, so the height then stays. @internal
 */
function syncScrollHeight(instance: Virtualizer<HTMLElement, Element>): void {
	const element = instance.scrollElement

	const rect = instance.scrollRect

	if (!element || !rect) return

	const height = element.clientHeight

	if (Math.abs(height - rect.height) > 1) instance.scrollRect = { ...rect, height }
}

/**
 * The range extractor of a window that keeps items out of view. It gives the
 * default range, plus each kept index in the list, in index order. @internal
 */
function keepRange(keep: readonly number[]): (range: Range) => number[] {
	return (range) => {
		const indexes = new Set(defaultRangeExtractor(range))

		for (const index of keep) if (index >= 0 && index < range.count) indexes.add(index)

		return [...indexes].sort((a, b) => a - b)
	}
}

/**
 * The range extractor of a window that also keeps its first window (see
 * `keepFirst`). It gives the range of `base`, each item that starts within
 * the larger of `height` and the scroller height now from the list start, and
 * the overscan after them, in index order. The
 * extractor runs after the virtualizer computes the item positions, so
 * `measurementsCache` holds the positions of this range. @internal
 */
function firstRange(
	instance: () => Virtualizer<HTMLElement, Element> | undefined,
	height: number,
	base: (range: Range) => number[] = defaultRangeExtractor,
): (range: Range) => number[] {
	return (range) => {
		const indexes = new Set(base(range))

		const virtualizer = instance()

		if (!virtualizer) return [...indexes]

		const end =
			virtualizer.options.scrollMargin + Math.max(height, virtualizer.scrollRect?.height ?? 0)

		let last = -1

		for (const item of virtualizer.measurementsCache) {
			if (item.start >= end) break

			last = item.index
		}

		const through = Math.min(last + range.overscan, range.count - 1)

		for (let index = 0; index <= through; index++) indexes.add(index)

		return [...indexes].sort((a, b) => a - b)
	}
}

/**
 * Whether two estimates give a different size to one of the first `count` rows.
 * A caller whose rows change makes a new estimate function, and that function
 * mostly gives the same sizes. The cached sizes then stay, because
 * {@link adjustAboveViewport} reads them. @internal
 */
function estimatesDiffer(
	a: (index: number) => number,
	b: (index: number) => number,
	count: number,
): boolean {
	if (a === b) return false

	for (let index = 0; index < count; index++) if (a(index) !== b(index)) return true

	return false
}

/** The options that {@link useWindowVirtualizer} passes through. @internal */
type WindowVirtualizerOptions = Omit<
	VirtualizerOptions<HTMLElement, Element>,
	'observeElementRect' | 'observeElementOffset' | 'scrollToFn' | 'measureElement' | 'onChange'
>

/**
 * Drives a virtual-core `Virtualizer` over an element scroller, as
 * `useVirtualizer` of react-virtual does, but renders only when the window
 * changes. The library renders on each change of `isScrolling` too. A
 * `scroll` event sets that flag, and 150 ms later the flag clears. A scroll
 * step that keeps the rendered items thus paid two renders of the whole list.
 * A start-anchor move sends a `scroll` event, so it paid them as well. No
 * caller reads `isScrolling` from a render. `measureOnAttach` reads it live
 * from the virtualizer.
 *
 * A change renders when the visible range, a measured size, or the total size
 * differs from the last commit. The rendered items and their positions follow
 * from those and from the options, which change only in a render. A change
 * that the virtualizer marks as synchronous renders in a `flushSync`, as in
 * the library, except a change from a row ref (see {@link measuring}).
 *
 * The React Compiler does not compile this hook, by intent. It is the one
 * place that reads the live virtualizer during render. It returns the window
 * of this render as plain values, so the callers compile. A compiled read of
 * the virtualizer would cache the window on its identity, which holds for the
 * mount, and the window would stop moving.
 *
 * The opt-out is permanent. Virtual-core changes the virtualizer in place, and
 * it has no API that gives a snapshot. The React Compiler marks
 * `useVirtualizer` of react-virtual as incompatible, and skips a component
 * that calls it (facebook/react#31820, then #34493). The fix for
 * TanStack/virtual#736 is `'use no memo'`. A hook that compiles must move
 * `setOptions` into a layout effect. Then each change of `count` or of a size
 * renders twice before paint, and the first render shows the old window.
 *
 * @param adjustAbove - Whether a row above the viewport that changes size
 * moves the scroll offset, in each direction. The measured path sets it.
 * @returns The virtualizer, the force-render dispatch, and the window of this
 * render: its items, the total size, and its window state. It also tells whether
 * the virtualizer holds a scroll correction, and whether a row has measured to
 * a size that is not its estimate.
 * @internal
 */
function useWindowVirtualizer(
	options: WindowVirtualizerOptions,
	adjustAbove: boolean,
	keepFirst: boolean,
) {
	'use no memo'

	const [, rerender] = useReducer((x: number) => x + 1, 0)

	// The window state of the last commit. It is written in a layout effect, so a
	// render that React discards does not change it.
	const shown = useRef<WindowState | null>(null)

	// The scroller height of the first commit that held items (see `keepFirst`).
	// It is written once, in a layout effect, so a render that React discards
	// does not change it.
	const firstHeight = useRef<number | null>(null)

	// The virtualizer, for the extractor of the first window, which runs inside it.
	const self = useRef<Virtualizer<HTMLElement, Element> | undefined>(undefined)

	const height = keepFirst ? firstHeight.current : null

	const rangeExtractor = useMemo(
		() =>
			height === null
				? options.rangeExtractor
				: firstRange(() => self.current, height, options.rangeExtractor),
		[height, options.rangeExtractor],
	)

	const resolved: VirtualizerOptions<HTMLElement, Element> = {
		observeElementRect,
		observeElementOffset,
		scrollToFn: elementScroll,
		measureElement: measureLive,
		...options,
		rangeExtractor,
		onChange: (instance, sync) => {
			const prev = shown.current

			if (prev && holdsState(instance, prev)) return

			if (sync && !measuring) flushSync(rerender)
			else rerender()
		},
	}

	// Whether a row has measured to a size that is not its estimate. The size
	// cache does not tell it, because the library also caches a size that is the
	// estimate.
	const offEstimate = useRef(false)

	const [instance] = useState(() => {
		const virtualizer = new Virtualizer<HTMLElement, Element>(resolved)

		// Each measurement goes through `resizeItem`: the `ResizeObserver` callback,
		// `measureElement`, and `measureOnAttach`.
		const resizeItem = virtualizer.resizeItem

		virtualizer.resizeItem = (index, size) => {
			if (size !== virtualizer.options.estimateSize(index)) offEstimate.current = true

			measuring = true

			try {
				resizeItem(index, size)
			} finally {
				measuring = false
			}
		}

		// A correction goes to the nearest offset that the scroller can reach, as a
		// write of `scrollTop` does. Virtual-core holds a correction while a touch on
		// iOS or a wheel in Safari controls the scroller, and it renders the rows shifted by
		// the held move. It does not clamp that move. A tap that opened a row of a
		// list that does not scroll thus held an offset past the end, and the
		// offset stayed after the touch. A tap that closed the row then rendered
		// the rows shifted down while the row shrank, and they jumped back up when
		// the touch ended. The layout is current at a measurement, so the height
		// of the scroller is the new height.
		const correction = virtualizer as unknown as ScrollCorrection

		const applyScrollAdjustment = correction.applyScrollAdjustment.bind(virtualizer)

		correction.applyScrollAdjustment = (delta, behavior) => {
			// The offset includes a held move, and the rows render shifted back by it.
			// The bound of the offset thus is the end of the scroller plus the hold,
			// which `getMaxScrollOffset` gives.
			const max = Math.max(0, correction.getMaxScrollOffset())

			const offset = virtualizer.scrollOffset ?? 0

			return applyScrollAdjustment(clamp(offset + delta, 0, max) - offset, behavior)
		}

		return virtualizer
	})

	self.current = instance

	// The virtualizer reads a new estimate only when it computes the item
	// positions again, and a new estimate alone does not make it do that. While
	// each row holds its estimate, a new estimate thus lays out each row again in
	// this render. After a row measures to another size, the estimate is only
	// the guess for a row that has not measured.
	const { estimateSize: laidOut, count: laidOutCount } = instance.options

	instance.setOptions(resolved)

	if (
		!offEstimate.current &&
		estimatesDiffer(laidOut, resolved.estimateSize, Math.min(laidOutCount, resolved.count))
	) {
		// Each cached size is the old estimate.
		instance.itemSizeCache.clear()

		;(instance as unknown as WindowFields).itemSizeCacheVersion++
	}

	// Whether the last commit was on the uniform path (see `keepOffset`).
	const uniform = useRef(!adjustAbove)

	if (adjustAbove) {
		instance.shouldAdjustScrollPositionOnItemSizeChange = uniform.current
			? keepOffset
			: adjustAboveViewport
	}

	// The refs of the rows attach, and the rows measure, before this effect.
	useLayoutEffect(() => {
		uniform.current = !adjustAbove

		if (adjustAbove) instance.shouldAdjustScrollPositionOnItemSizeChange = adjustAboveViewport
	}, [adjustAbove, instance])

	// One identity for the mount, as the library method has.
	const [scrollToIndex] = useState(
		() =>
			(...args: Parameters<Virtualizer<HTMLElement, Element>['scrollToIndex']>) => {
				syncScrollHeight(instance)

				instance.scrollToIndex(...args)
			},
	)

	// One identity for the mount. See `reveal` of `VirtualWindow`.
	const [reveal] = useState(() => (index: number) => {
		const range = instance.range

		if (!range || (index >= range.startIndex && index <= range.endIndex)) return

		syncScrollHeight(instance)

		const target = instance.getOffsetForIndex(index, 'auto')?.[0]

		const delta = target === undefined ? 0 : target - (instance.scrollOffset ?? 0)

		if (Math.abs(delta) < 1)
			return // The move goes through the scroll correction, which takes the new offset
			// into the virtualizer at once, as the start anchor does. A scroll command
			// takes the offset only at the `scroll` event, after the caller returns.
		;(instance as unknown as ScrollCorrection).applyScrollAdjustment(delta)

		flushSync(rerender)
	})

	useLayoutEffect(() => instance._didMount(), [instance])

	useLayoutEffect(() => instance._willUpdate())

	const virtualItems = instance.getVirtualItems()

	const totalSize = instance.getTotalSize()

	const first = virtualItems[0]

	// While the virtualizer holds a scroll correction, each item is off its
	// position in the layout by the held move.
	const held = first !== undefined && instance.measurementsCache[first.index]?.start !== first.start

	// The state that this render read. A virtualizer change that keeps it renders
	// nothing. It reads the range after `getVirtualItems` computes it.
	const rendered = { ...windowFields(instance), total: totalSize }

	useLayoutEffect(() => {
		shown.current = rendered

		if (firstHeight.current === null && virtualItems.length > 0) {
			firstHeight.current = instance.scrollRect?.height ?? 0
		}
	})

	return {
		virtualizer: instance,
		scrollToIndex,
		reveal,
		rerender,
		virtualItems,
		totalSize,
		rendered,
		held,
		measured: offEstimate.current,
	}
}

type VirtualWindow = {
	/**
	 * The items currently in the viewport plus overscan, and each item that
	 * `keep` or `keepFirst` holds out of view, in index order. The window is empty while the
	 * virtualizer has no scroller size. A window that mounts after the hydration
	 * has no size until the scroller measures. A window anchored to its end has
	 * none either. The window is also empty while the scroller measures zero,
	 * such as under a `display: none` ancestor. A caller that holds items must
	 * not read an empty window as no items.
	 */
	virtualItems: VirtualItem[]
	/**
	 * Pixel height of the spacer standing in for the rows before the first item
	 * of `virtualItems`, a kept item included.
	 */
	topSpacer: number
	/**
	 * Pixel height of the spacer standing in for the rows after the last item
	 * of `virtualItems`, a kept item included. While the window is empty, it
	 * holds the height of every row.
	 */
	bottomSpacer: number
	/**
	 * For each item of `virtualItems`, the height in pixels of the rows that the
	 * window does not render between that item and the previous item. It is 0
	 * for the first item, because `topSpacer` comes before it. Only an item that
	 * `keep` or `keepFirst` holds out of view makes a gap larger than 0.
	 */
	gaps: readonly number[]
	/**
	 * The index of the last item of the window, or -1 while the window is empty.
	 * An item that `keep` holds after the window does not count.
	 */
	lastIndex: number
	/**
	 * Scrolls the item at `index` into the window, mounting it if it was outside
	 * it. `behavior: 'smooth'` glides there, and the default jumps. It reads the
	 * live height of the scroller first, so a call in the frame where the
	 * scroller grew aligns against the new height.
	 */
	scrollToIndex: (
		index: number,
		options?: { align?: 'auto' | 'center' | 'end' | 'start'; behavior?: 'auto' | 'smooth' },
	) => void
	/**
	 * Brings the item at `index` into view, and renders the window there before
	 * it returns. An item in view stays where it is. A key handler calls it
	 * before the default action of the key, which then reads the new rows (see
	 * `useVirtualTabReveal`). It keeps its identity.
	 */
	reveal: (index: number) => void
}

type MeasuredVirtualWindow = VirtualWindow & {
	/**
	 * Ref callback for each rendered row element. The element must carry
	 * `data-index={virtualItem.index}`, which the virtualizer reads to find the
	 * row. It measures the row when it attaches and again on each resize.
	 */
	measureRef: (node: Element | null) => void
}

/** A window with a row pitch: its spacers are CSS lengths or pixels (see {@link VirtualWindowPitch}). */
type PitchedVirtualWindow<W extends VirtualWindow> = Omit<W, 'topSpacer' | 'bottomSpacer'> & {
	/** The top spacer: a CSS length while the window is pitched, else pixels. */
	topSpacer: number | string
	/** The bottom spacer: a CSS length while the window is pitched, else pixels. */
	bottomSpacer: number | string
}

/**
 * The CSS length of `rows` rows at `pitch`, or 0 for no row. @internal
 */
export function pitchLength(rows: number, pitch: string): number | string {
	return rows > 0 ? `calc(${rows} * ${pitch})` : 0
}

/**
 * Drives a vertical windowed list from `@tanstack/virtual-core`, and gives the
 * visible items and the heights of the top and bottom spacers. The spacers
 * stand in for the rows outside the viewport. Callers render their own row and spacer
 * elements (table rows, list divs); this owns only the virtualizer wiring and
 * the spacer math.
 *
 * The hook renders only when the rendered items, their positions, or the total
 * size change. A scroll step that keeps the rendered rows renders nothing, and
 * neither does the `scroll` event of a start-anchor move.
 *
 * @remarks The hook has two paths, and the uniform path is the default.
 *
 * On the uniform path the wrapper passes the virtualizer no `getItemKey` and the
 * caller attaches no measurement, so every row must measure `estimateSize`. A
 * row that does not misplaces the window below it. This path costs no
 * `ResizeObserver` work, so keep it for rows that do not vary.
 *
 * The measured path starts when the caller passes `getItemKey`. The hook then
 * also returns `measureRef`, and a caller whose rows vary attaches it to each
 * rendered row. Each row measures its real height, so the spacers and the
 * positions follow the rows as they measure. The key is required, and the hook
 * does not guess it. A height cached against an index goes stale when rows are
 * inserted above it. A caller whose rows CSS gives one height, and whose
 * estimate is that height, takes the path for the start anchor alone and
 * attaches no `measureRef`. Each row then holds its estimate, which is its
 * real height.
 *
 * On the measured path a row above the viewport can measure while the reader
 * scrolls up. The hook then moves the scroll offset by the height difference,
 * so the rows in view do not move. A row under the sticky content that
 * `scrollPaddingStart` names counts as above the viewport. The library default
 * skips this adjustment during a scroll up, and the content drifts. The
 * uniform path keeps the default, because its rows do not measure.
 *
 * A caller can change from the uniform path to the measured path. The rows of
 * the window then measure in that commit with no adjustment, because the browser
 * laid them out at their real height already.
 *
 * An insert or a removal is not a resize, so a resize adjustment does not see
 * it. The measured path with the start anchor therefore holds the first row
 * in view. Each commit records the rendered rows that end below the top edge,
 * with the distance of each from the scroll offset. After a render with a new
 * count or a new `getItemKey`, a layout effect finds the first recorded row
 * that is still in the list. It moves the scroll offset so that the row has
 * its old distance, and renders again before the paint. A recorded row that
 * left the list, or took a new key, gives way to the next. On this path each
 * row that attaches `measureRef` measures in the commit that attaches it, also
 * while the reader scrolls. The positions that the anchor reads thus agree
 * with the layout.
 *
 * At the offset zero the anchor holds no row, so the window keeps the top. The
 * native scroll anchoring of the browser does the same. A reader at the top of
 * a filtered list thus sees the top of the full list when the filter clears.
 *
 * The anchor moves the scroller through the scroll correction of the
 * virtualizer, which puts the new offset into the virtualizer at once. Without
 * it, the virtualizer reads a write of `scrollTop` only from the next `scroll`
 * event. A render before that event would paint the window at the old offset.
 * A second list change in that gap would anchor against a stale offset.
 * The anchor step of virtual-core acts only with `anchorTo: 'end'`. A
 * scroller that does not scroll takes no change, and the render after a move
 * holds no anchor, so a move never starts another.
 *
 * The measured path also takes the virtualizer's end anchor. `anchorTo: 'end'`
 * and `followOnAppend` pass through as they are, so a list pinned to its newest
 * row holds the pin through the virtualizer. It does not write `scrollTop` from
 * outside, because the total height moves as rows measure.
 *
 * Content above the first item, such as a table head, moves every row down
 * by its height. The caller passes that height as `scrollMargin`, so
 * `scrollToIndex` aligns the real row. Sticky content over the top edge, such
 * as a sticky head, covers a row that aligns to the start. The caller passes
 * its height as `scrollPaddingStart`, and each alignment lands the row below
 * it. Sticky content over the bottom edge passes its height as
 * `scrollPaddingEnd`, and a row lands above it. The spacers exclude the
 * margin, so the caller renders them as before. Each defaults to zero, and the
 * call is then the same as before.
 *
 * In a server render and in the hydration render, a window anchored to its
 * start assumes the height of a tall screen ({@link FIRST_WINDOW_RECT}). A
 * server render thus paints the rows in view, and the hydration render matches
 * them. A window that mounts after the hydration, and a window anchored to its
 * end, are empty until the scroller measures. The window is also empty while
 * the scroller measures zero. While the window is empty, `bottomSpacer` holds
 * the height of every row: `count` times a number estimate, the sum of a
 * function estimate, or `count` rows at the `pitch` below. A scroller that only
 * `maxHeight` bounds thus grows to its cap, and the first window can resolve.
 * A caller that draws stand-in rows while the window is empty, such as a
 * skeleton, can leave this spacer out until rows render.
 *
 * A server render cannot measure a row, so a pixel spacer counts each row at
 * its estimate. A caller whose rows CSS gives one height passes that height as
 * `pitch` (see {@link VirtualWindowPitch}). Each spacer is then a CSS length of
 * its rows, and the server paint has the scroll height that the rows give
 * after hydration.
 *
 * A caller can keep items mounted out of view through `keep`, as the
 * `rangeExtractor` of TanStack Virtual does for a pinned index. A grid body
 * keeps the row of its cursor and the row that holds focus. A scroll by the
 * wheel or the scrollbar then does not unmount an open editor, and
 * `aria-activedescendant` names a cell in the document. A kept item renders
 * at its true position, and its gap in `gaps` stands in for the rows between
 * it and the window. `virtualItems` holds the kept items, so `topSpacer`
 * stands before the first rendered item and `bottomSpacer` after the last,
 * kept items included. `lastIndex` stays that of the window. `keepFirst`
 * keeps the items of the first window in the same way.
 * The start anchor reads each rendered item, and a kept item above the top
 * edge ends above it, so the anchor does not record it.
 *
 * The flat grid body stays on the uniform path until a row differs in height
 * from the estimate, and then it takes the measured path. The client-grouped
 * body, the server-grouped body, and the master-detail body take the measured
 * path under `virtualize`. Their headers, totals, and detail panels do not
 * share one height. Each keeps a closing row, a group row or a detail panel, as
 * an item until its reveal lands, so the close animation still plays.
 *
 * The React Compiler compiles this hook. The live reads of the virtualizer
 * stay in an internal adapter that the compiler skips by intent. The adapter
 * gives each render its window as plain values.
 *
 * @internal
 */
export function useVirtualWindow(options: VirtualWindowOptions): VirtualWindow

export function useVirtualWindow(
	options: VirtualWindowOptions & VirtualWindowPitch,
): PitchedVirtualWindow<VirtualWindow>

export function useVirtualWindow(
	options: MeasuredVirtualWindowOptions & VirtualWindowPitch,
): PitchedVirtualWindow<MeasuredVirtualWindow>

export function useVirtualWindow(options: MeasuredVirtualWindowOptions): MeasuredVirtualWindow

/**
 * The window of a caller that measures its rows only sometimes: it gives
 * `getItemKey` to measure, and `undefined` to stay on the uniform path. Its
 * `measureRef` is absent on the uniform path.
 *
 * @internal
 */
export function useVirtualWindow(
	options: VirtualWindowOptions &
		VirtualWindowPitch &
		Partial<Pick<MeasuredVirtualWindowOptions, 'getItemKey'>>,
): PitchedVirtualWindow<VirtualWindow & Partial<MeasuredVirtualWindow>>

export function useVirtualWindow({
	count,
	getScrollElement,
	estimateSize,
	overscan,
	scrollMargin,
	gap,
	scrollPaddingStart,
	scrollPaddingEnd,
	keep,
	keepFirst = false,
	getItemKey,
	anchorTo,
	followOnAppend,
	pitch,
}: VirtualWindowOptions & Partial<MeasuredVirtualWindowOptions & VirtualWindowPitch>):
	| VirtualWindow
	| PitchedVirtualWindow<MeasuredVirtualWindow> {
	// The virtualizer reads these getters off the options object each cycle; a
	// fresh closure per render busts its internal option identity. A function
	// estimate passes through as it is, so it keeps the caller's identity.
	const getSize = useMemo(
		() => (typeof estimateSize === 'number' ? () => estimateSize : estimateSize),
		[estimateSize],
	)

	// The kept indices as a value, so a new array with the same indices keeps the
	// range extractor, and the virtualizer computes the same items. With no kept
	// index, the extractor stays the library default.
	const keepKey = keep?.join(',') ?? ''

	const rangeExtractor = useMemo(
		() => (keepKey === '' ? undefined : keepRange(keepKey.split(',').map(Number))),
		[keepKey],
	)

	// An undefined `getItemKey` leaves the library's index key in place: the
	// virtualizer drops undefined options rather than writing them over its
	// defaults. The same rule keeps the start anchor and no follow on the uniform
	// path, and a zero scroll margin and paddings where the caller gives none.
	// Only a window that hydrates server markup assumes `FIRST_WINDOW_RECT`. The
	// virtualizer keeps the size that it read first until the scroller measures,
	// so a later value of this flag changes nothing.
	const hydrated = useHydrated()

	const {
		virtualizer,
		scrollToIndex,
		reveal,
		rerender,
		virtualItems,
		totalSize,
		rendered,
		held,
		measured,
	} = useWindowVirtualizer(
		{
			count,
			getScrollElement,
			estimateSize: getSize,
			overscan,
			scrollMargin,
			gap,
			scrollPaddingStart,
			scrollPaddingEnd,
			initialRect: hydrated || anchorTo === 'end' ? undefined : FIRST_WINDOW_RECT,
			rangeExtractor,
			getItemKey,
			anchorTo,
			followOnAppend,
		},
		getItemKey != null,
		keepFirst,
	)

	// The start anchor. virtual-core holds only the end edge. The measured
	// path holds the start edge in a layout effect below.
	const startAnchor = getItemKey != null && anchorTo !== 'end'

	const anchorRecord = useRef<StartAnchorRecord | null>(null)

	// Re-sync guard: the virtualizer captures its scroll element in a layout
	// effect, which runs *before* an ancestor's ref attaches when that ancestor
	// (re)mounted in the same commit (React commits bottom-up). It then resolves
	// `null`, renders an empty window, and (with no further renders) never
	// recovers. This passive effect runs after every commit (refs all attached
	// by then) and forces one re-render whenever the virtualizer's captured
	// element diverges from the live one, letting it re-attach and measure.
	useEffect(() => {
		if (virtualizer.scrollElement !== getScrollElement()) rerender()
	})

	// The start anchor needs each row to measure in the commit that attaches it.
	// The end anchor keeps the library's measurement.
	const measureRef = useMemo(
		() => (startAnchor ? measureOnAttach(virtualizer) : virtualizer.measureElement),
		[startAnchor, virtualizer],
	)

	// On the measured path `getTotalSize()` moves with each measurement, and the
	// spacers read it on each render, so they follow the rows as they measure.

	// An item's start and end include the scroll margin, and the total size does
	// not. The spacers sit below the content above the list, so they subtract it.
	const margin = scrollMargin ?? 0

	const lastItem = virtualItems.at(-1)

	// While each row holds its estimate, the rows have the height that CSS gives
	// them, so a pitched spacer is a CSS length that the server paints the same.
	// A held scroll correction shifts the rows by pixels, so the spacers take it.
	const pitched = pitch !== undefined && !measured && !held

	// A held move can be larger than the rows above the window, and a spacer has
	// no negative height.
	const topSpacer = pitched
		? pitchLength(virtualItems[0]?.index ?? 0, pitch)
		: Math.max(0, (virtualItems[0]?.start ?? margin) - margin)

	// An empty window has no row to measure from, so the bottom spacer holds the
	// full height. A scroller that only `maxHeight` bounds then grows to its cap.
	// Without this it measures zero, and the window stays empty for good.
	const rowsAfter = count - (lastItem ? lastItem.index + 1 : 0)

	const bottomPixels = lastItem ? totalSize - (lastItem.end - margin) : totalSize

	const bottomSpacer = pitched ? pitchLength(rowsAfter, pitch) : bottomPixels

	// The items are in index order. Two neighbors of the window touch, so only a
	// kept item out of view has a gap to the item before it. The gaps keep their
	// identity while the items do, so a caller can memoize its rows on them.
	const rowGap = gap ?? 0

	const gaps = useMemo(
		() =>
			virtualItems.map((item, at) => {
				const before = virtualItems[at - 1]

				return before ? Math.max(0, item.start - before.end - rowGap) : 0
			}),
		[virtualItems, rowGap],
	)

	// The window ends where the default range ends: the overscan after the last
	// row in view.
	const lastIndex =
		virtualItems.length === 0 || rendered.end === null
			? -1
			: Math.min(rendered.end + overscan, count - 1)

	// Each commit records the rendered rows that end below the top edge, so a
	// later list change can hold the first of them still. The record reads the
	// virtualizer alone, not the DOM.
	useLayoutEffect(() => {
		if (!startAnchor || !getItemKey) {
			anchorRecord.current = null

			return
		}

		// A render with a new list holds the first recorded row still. The move
		// renders once more before the paint. The new record names the new list,
		// so that render holds nothing, and the move does not start another one.
		const before = virtualizer.scrollOffset ?? 0

		const prev = anchorRecord.current

		const held = prev && holdStartAnchor(virtualizer, prev, count, getItemKey, virtualItems)

		if (held && Math.abs((virtualizer.scrollOffset ?? 0) - before) >= 1) {
			anchorRecord.current = held

			rerender()

			return
		}

		anchorRecord.current = recordStartAnchor(virtualizer, count, getItemKey, virtualItems)
	})

	return {
		virtualItems,
		topSpacer,
		bottomSpacer,
		gaps,
		lastIndex,
		scrollToIndex,
		reveal,
		measureRef,
	}
}
