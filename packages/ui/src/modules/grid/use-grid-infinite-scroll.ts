'use client'

import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useRef } from 'react'
import { hasErrorSlot } from './engine/grid-data/guards'
import type { ResolvedInfiniteScroll } from './grid-data-resolvers'

/** What an infinite-scroll evaluation resolved to; see {@link resolveLoadMore}. @internal */
export type LoadMoreDecision =
	/** Call `onLoadMore` now. */
	| 'fire'
	/** Conditions not met: wait for a scroll, a grown count, or a gate to clear. */
	| 'hold'

/**
 * Resolves whether the virtualized scroll can call `onLoadMore`, upholding the
 * infinite-scroll firing invariant. That invariant: *`onLoadMore` never fires
 * more than once per user scroll interaction, except for a viewport-fill.* A
 * press of Retry calls `onLoadMore` directly, outside this invariant. The pure seam {@link useGridInfiniteScroll} and its tests
 * share takes plain indices and scroll-box measurements, and returns the
 * decision with no virtualizer or effect.
 *
 * Two firing regimes, split on whether the scroll container overflows:
 *
 * - **Overflowing** (`scrollHeight > clientHeight`: real evidence of a bounded
 *   window): fire only when `armed`, i.e. a user scroll interaction happened
 *   since the last fire. Each fire consumes the arm. An append can leave the
 *   window near the new end, with a `threshold` at or past the batch size.
 *   Such an append waits for the next scroll, instead of chain-fetching. A
 *   scroll re-arms unconditionally, so a *failed* fetch (the count never grew)
 *   is retried on the next scroll rather than dead-locking the latch.
 * - **Viewport-fill** (not overflowing: the loaded rows don't fill the
 *   viewport yet): fire once per loaded extent (the `requestedCount` latch)
 *   with no scroll needed. A short first page then grows until the window
 *   overflows. With no client search or filter, each batch adds rows to the
 *   view. The window never grows past the screen (`k.wrapper.window`), so it
 *   then takes at most `height / rowHeight` rows before it overflows. A zero-height viewport holds (a hidden or
 *   not-yet-laid-out grid isn't evidence either way).
 *
 * A client search or filter can hide loaded rows, so the two regimes read two
 * counts. The distance to the end counts the rows that show, and the latch
 * counts the loaded rows. A batch with no row that matches thus releases the
 * latch, and the fill goes on. A view with no row is under-filled too. Under a
 * client search or filter, only the matches or the end of the set stop the
 * fill. A search with no match thus loads each batch until `hasMore` is false.
 *
 * @param args.lastRenderedIndex - Index of the last row in the window, or `-1` when none render.
 * @param args.count - Rows that the body shows (the virtualized count).
 * @param args.loadedCount - Rows currently loaded, before a client search or filter.
 * @param args.hasMore - Whether more rows remain beyond the loaded set.
 * @param args.loadingMore - Whether a load is in flight.
 * @param args.threshold - Rows from the end that trip the load.
 * @param args.requestedCount - The loaded count a request last fired at (the viewport-fill latch).
 * @param args.armed - A user scroll interaction happened since the last fire.
 * @param args.overflowing - The scroll container overflows (`scrollHeight > clientHeight`).
 * @param args.clientHeight - The scroll viewport's height (px); `0` when collapsed or unmeasured.
 * @returns The {@link LoadMoreDecision}.
 *
 * @internal
 */
export function resolveLoadMore(args: {
	lastRenderedIndex: number
	count: number
	loadedCount: number
	hasMore: boolean
	loadingMore: boolean
	threshold: number
	requestedCount: number
	armed: boolean
	overflowing: boolean
	clientHeight: number
}): LoadMoreDecision {
	const { lastRenderedIndex, count, loadedCount, hasMore, loadingMore, threshold } = args

	// Nothing more to fetch, or one already in flight.
	if (!hasMore || loadingMore) return 'hold'

	// No row is loaded, so there is no set to grow, or the window rendered no row yet.
	if (loadedCount === 0 || (count > 0 && lastRenderedIndex < 0)) return 'hold'

	// The last rendered row is still more than `threshold` from the loaded end.
	if (lastRenderedIndex < count - 1 - threshold) return 'hold'

	// A bounded, overflowing window fires on scroll evidence alone: once per
	// user scroll interaction, which also retries a fetch that failed to grow
	// the count (the fill latch below never blocks this path).
	if (args.overflowing) return args.armed ? 'fire' : 'hold'

	// Viewport-fill: a zero-height viewport is a hidden or not-yet-laid-out grid
	// (no evidence either way, so hold until a real measurement arrives).
	if (args.clientHeight <= 0) return 'hold'

	// Already requested at this loaded extent: wait for the count to grow (which
	// re-arms the latch) before filling again, so a re-render at the same length
	// (or a synchronous local append still settling) doesn't double-request.
	if (args.requestedCount === loadedCount) return 'hold'

	return 'fire'
}

/**
 * The rows of an infinite-scroll grid: the keys that the body shows, in order,
 * and the count of the loaded rows, before a client search or filter. @internal
 */
type LoadedRows = { keys: readonly (string | number)[]; loadedCount: number }

/**
 * Whether `next` is another row set than `prev`, and not the same set after an
 * append, an insert, a removal, or a new order of the same rows.
 *
 * - The rows that show shrink over the same loaded rows: a client search or
 *   filter narrows the view.
 * - Rows of the old set are gone, and less than half of the old rows stay in
 *   their old order. A new first page, as of a server sort or filter, can hold
 *   some of the old rows, the last one too. A removal keeps each other row in
 *   its place among the rows that stay.
 *
 * A row stays in order when it was after the old row that is now before it. The
 * first old row that stays is in order.
 *
 * @remarks The keys do not tell the cause of a change, so the half is a limit:
 *
 * - A removal of more than half of the rows in one update reads as another set.
 * - A server filter that keeps half of the rows or more reads as a removal, so
 *   the reader keeps the scroll position.
 *
 * @internal
 */
export function rowsReplaced(prev: LoadedRows, next: LoadedRows): boolean {
	if (prev.keys === next.keys || prev.keys.length === 0) return false

	if (next.keys.length < prev.keys.length && next.loadedCount === prev.loadedCount) return true

	// An append builds no index of the old keys.
	if (prev.keys.every((key, index) => key === next.keys[index])) return false

	const oldIndex = new Map(prev.keys.map((key, index) => [key, index]))

	let kept = 0

	let ordered = 0

	let before = -1

	for (const key of next.keys) {
		const index = oldIndex.get(key)

		if (index === undefined) continue

		kept++

		if (index > before) ordered++

		before = index
	}

	return kept < prev.keys.length && ordered * 2 < prev.keys.length
}

/**
 * Cross-run infinite-scroll bookkeeping, held in one ref by
 * {@link useGridInfiniteScroll} and mutated by the evaluation helpers below.
 *
 * @internal
 */
type LoadMoreState = {
	/** The loaded count a request last fired at: the viewport-fill latch. */
	requestedCount: number
	/** A user scroll interaction happened since the last fire. */
	armed: boolean
	/** Swallow the next scroll event (a programmatic scroll-to-top, not the user). */
	suppressArm: boolean
	/** The rows of the previous run, for the detection of a replacement. */
	rows: LoadedRows
	/** Whether the previous run had an `error`. */
	failed: boolean
	/**
	 * The `scrollTop` of the container where layout last left it: at the last
	 * scroll event, or after the last layout that changed a size. `null` before
	 * the listener attaches.
	 */
	restTop: number | null
	/** A layout scroll event set the arm, and no scroll event has evaluated it yet. */
	unchecked: boolean
}

/** Returns the resting {@link LoadMoreState} seeded with the loaded rows. @internal */
function initialLoadMoreState(rows: LoadedRows): LoadMoreState {
	return {
		requestedCount: -1,
		armed: false,
		suppressArm: false,
		rows,
		failed: false,
		restTop: null,
		unchecked: false,
	}
}

/**
 * Handles a loaded set that shrinks, which releases the fill latch, and a
 * row-set replacement (see {@link rowsReplaced}). The latch and the
 * arm belong to the old set, so it clears both, and the next fetch needs fresh
 * overflow-plus-scroll evidence. In a shorter set the old scroll position is
 * meaningless, so it also scrolls back to the top. Otherwise a position deep in
 * the old set would sit past the new end and re-trigger an immediate fetch
 * cascade. The caller still evaluates in the same run: the cleared arm holds a
 * new set that overflows, and a new set that does not fill the viewport fetches
 * through the fill.
 *
 * @internal
 */
function resetOnReplacement(
	state: LoadMoreState,
	element: HTMLElement | null,
	rows: LoadedRows,
): void {
	const prev = state.rows

	state.rows = rows

	// A latch of the larger set can name the count of the smaller one, as after a
	// return to the first page. The fill would then hold for good.
	if (rows.loadedCount < prev.loadedCount) state.requestedCount = -1

	if (!rowsReplaced(prev, rows)) return

	state.requestedCount = -1

	state.armed = false

	if (rows.keys.length < prev.keys.length && element && element.scrollTop > 0) {
		// The programmatic scroll fires a scroll event; swallow it so the reset
		// doesn't read as a user interaction and arm the next fetch itself.
		state.suppressArm = true

		element.scrollTop = 0
	}
}

/**
 * Releases the viewport-fill latch when the consumer clears the `error` of a
 * failed load, which asks for a retry. An under-filled grid sends no scroll
 * event, so the latch has no other release while the count does not grow. A
 * fetch that clears the error as it starts is the retry itself, so it releases
 * nothing. A fill that fails again thus does not fire again on its own.
 *
 * @internal
 */
function releaseOnRetry(state: LoadMoreState, failed: boolean, loadingMore: boolean): void {
	if (state.failed && !failed && !loadingMore) state.requestedCount = -1

	state.failed = failed
}

/**
 * One infinite-scroll evaluation: the resets, scroll-box measurement,
 * the {@link resolveLoadMore} decision, and the fire. Module-level so the
 * effect in {@link useGridInfiniteScroll} stays a thin call within its
 * complexity budget.
 *
 * @internal
 */
function evaluateLoadMore(
	state: LoadMoreState,
	element: HTMLElement | null,
	args: {
		lastRenderedIndex: number
		rows: LoadedRows
		hasMore: boolean
		loadingMore: boolean
		failed: boolean
		threshold: number
		onLoadMore: () => void
	},
): void {
	const { loadedCount } = args.rows

	resetOnReplacement(state, element, args.rows)

	releaseOnRetry(state, args.failed, args.loadingMore)

	const clientHeight = element?.clientHeight ?? 0

	const overflowing = element != null && element.scrollHeight > element.clientHeight

	const decision = resolveLoadMore({
		lastRenderedIndex: args.lastRenderedIndex,
		count: args.rows.keys.length,
		loadedCount,
		hasMore: args.hasMore,
		loadingMore: args.loadingMore,
		threshold: args.threshold,
		requestedCount: state.requestedCount,
		armed: state.armed,
		overflowing,
		clientHeight,
	})

	if (decision !== 'fire') return

	state.requestedCount = loadedCount

	state.armed = false

	args.onLoadMore()
}

/**
 * Arms the next fire on a scroll event of the container, and tells whether the
 * event must run an evaluation of its own.
 *
 * The evaluation runs on the arm edge: the first scroll since the last fire. A
 * short scroll arms, but the last rendered index can stay inside the overscan,
 * so no render evaluates the arm. A failed fetch would then wait for a long
 * scroll.
 *
 * A scroll event that finds the offset where layout left it arms, but does not
 * evaluate. Layout moved the offset: the native scroll anchor held a row in
 * view while a row above it grew, or the scroll end clamped the offset after
 * the content shrank. The event is layout, not the user. An evaluation on such
 * an event would fire again after each fire, with no user scroll between the
 * two. A scroll by the user, or a scroll that the grid requests, moves the
 * offset away from where layout left it, so the event evaluates.
 *
 * The rest offset comes from the offset itself, never from `scrollHeight`. A
 * measured row changes `scrollHeight` with no scroll event, so a height that
 * the last event recorded goes stale. A short scroll after such a measurement
 * then read as layout, and the retry after a failed fetch never ran.
 *
 * @param state - The bookkeeping of the hook.
 * @param scrollTop - The `scrollTop` of the container at this event.
 * @returns `true` when the event must run one evaluation.
 *
 * @internal
 */
function armOnScroll(state: LoadMoreState, scrollTop: number): boolean {
	const moved = state.restTop !== scrollTop

	state.restTop = scrollTop

	// The programmatic scroll to the top of a replacement is not the user.
	if (state.suppressArm) {
		state.suppressArm = false

		return false
	}

	// An arm that a layout event set waits for the next event that moves the offset.
	if (state.armed && !state.unchecked) return false

	state.armed = true

	state.unchecked = !moved

	return moved
}

/** Parameters for {@link useGridInfiniteScroll}. @internal */
type GridInfiniteScrollParams = {
	/** Index of the last row currently in the virtual window, or `-1` when none. */
	lastRenderedIndex: number
	/** The keys of the rows that the body shows, in order. */
	rowKeys: readonly (string | number)[]
	/** Rows currently loaded, before a client search or filter. */
	loadedCount: number
	/** Resolved infinite-scroll gates, or `null` when the grid isn't infinite-scrolling. */
	infiniteScroll: Pick<
		ResolvedInfiniteScroll,
		'onLoadMore' | 'hasMore' | 'loadingMore' | 'threshold' | 'error'
	> | null
	/** The virtualized scroll container: measured for overflow, armed by its scroll events. */
	scrollRef: RefObject<HTMLDivElement | null>
}

/**
 * Fires the infinite-scroll `onLoadMore` when the virtualized window nears the
 * end of the loaded rows, upholding the firing invariant {@link resolveLoadMore}
 * resolves. That means at most one fire per user scroll interaction. A scroll
 * event on the container arms the next fire, and firing consumes the arm. The
 * arm edge runs one evaluation in the next frame, so a short scroll after a
 * failed fetch retries when the window does not move (see `armOnScroll`). A
 * viewport-fill also fires while the rows that show don't yet overflow the
 * container. Another row set (see {@link rowsReplaced}) resets the
 * latch and arm, and a shorter one also scrolls back to the top. Such a swap
 * comes from a sort, filter, or search under `keepPreviousData`. A scroll
 * position deep in the old set then can't cascade fetches against the new one.
 * Inert when `infiniteScroll` is `null`. Reads `onLoadMore` as an effect event,
 * so an inline consumer callback does not arm the effect again.
 *
 * @internal
 */
export function useGridInfiniteScroll({
	lastRenderedIndex,
	rowKeys,
	loadedCount,
	infiniteScroll,
	scrollRef,
}: GridInfiniteScrollParams): void {
	const onLoadMore = useEffectEvent(() => infiniteScroll?.onLoadMore())

	// The cross-run bookkeeping (latch, arm, replacement counter); one
	// object so the evaluation helpers above mutate a single seam.
	const stateRef = useRef(initialLoadMoreState({ keys: rowKeys, loadedCount }))

	const active = infiniteScroll != null

	const hasMore = infiniteScroll?.hasMore ?? false

	const loadingMore = infiniteScroll?.loadingMore ?? false

	const threshold = infiniteScroll?.threshold ?? 0

	const failed = hasErrorSlot(infiniteScroll?.error)

	// One evaluation against the newest props, for the arm edge of a scroll (see
	// `armOnScroll`).
	const evaluateOnArm = useEffectEvent((state: LoadMoreState) => {
		evaluateLoadMore(state, scrollRef.current, {
			lastRenderedIndex,
			rows: { keys: rowKeys, loadedCount },
			hasMore,
			loadingMore,
			failed,
			threshold,
			onLoadMore,
		})
	})

	// Arm on the container's scroll events: the user-interaction evidence each
	// post-fill fire requires. Passive: the listener flips state, and on the arm
	// edge it runs one evaluation.
	useEffect(() => {
		const element = scrollRef.current

		if (!active || !element) return

		// The evaluation waits one frame, for the render of the scroll. The index
		// of that render tells whether the window still nears the end.
		let frame = 0

		// A resize observation runs after layout, and so after each offset that
		// layout moved: an anchor correction, or a clamp at the scroll end. It
		// records that offset as the rest offset of `armOnScroll`. It reads the
		// offset of a layout that is already done, so it forces no layout.
		const rest = () => {
			stateRef.current.restTop = element.scrollTop
		}

		rest()

		const observer = new ResizeObserver(rest)

		observer.observe(element)

		for (const child of element.children) observer.observe(child)

		const onScroll = () => {
			const state = stateRef.current

			if (!armOnScroll(state, element.scrollTop) || frame) return

			frame = requestAnimationFrame(() => {
				frame = 0

				// A render can fire in the frame and use the arm up. A layout event
				// that arms again before this callback does not count as the scroll
				// of the user, so it runs no evaluation here.
				if (!state.unchecked) evaluateOnArm(state)
			})
		}

		element.addEventListener('scroll', onScroll, { passive: true })

		return () => {
			element.removeEventListener('scroll', onScroll)

			observer.disconnect()

			cancelAnimationFrame(frame)
		}
	}, [active, scrollRef])

	useEffect(() => {
		const state = stateRef.current

		if (!active) {
			Object.assign(state, initialLoadMoreState({ keys: rowKeys, loadedCount }))

			return
		}

		evaluateLoadMore(state, scrollRef.current, {
			lastRenderedIndex,
			rows: { keys: rowKeys, loadedCount },
			hasMore,
			loadingMore,
			failed,
			threshold,
			onLoadMore,
		})
	}, [
		active,
		lastRenderedIndex,
		rowKeys,
		loadedCount,
		hasMore,
		loadingMore,
		failed,
		threshold,
		scrollRef,
	])
}
