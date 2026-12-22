// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { resolveAriaRowCount, resolveInfiniteScroll } from '../../modules/grid/grid-data-resolvers'
import { resolveLoadMore, rowsReplaced } from '../../modules/grid/use-grid-infinite-scroll'
import { OVERSCAN } from '../../primitives/virtual/virtual-policy'

describe('resolveLoadMore: overflowing (scroll-driven) regime', () => {
	// Base case: 50 loaded rows in an overflowing 600px window, the last rendered
	// row at index 45, threshold 5, exactly at the loaded end's threshold zone
	// (45 >= 50 - 1 - 5 = 44), with a scroll interaction since the last fire.
	const base = {
		lastRenderedIndex: 45,
		count: 50,
		loadedCount: 50,
		hasMore: true,
		loadingMore: false,
		threshold: 5,
		requestedCount: -1,
		armed: true,
		overflowing: true,
		clientHeight: 600,
	}

	it('fires when armed and the last rendered row reaches the threshold zone', () => {
		expect(resolveLoadMore(base)).toBe('fire')
	})

	it('holds off just outside the threshold zone, fires once inside it', () => {
		// 43 < 44 (count - 1 - threshold): still a batch away from the end.
		expect(resolveLoadMore({ ...base, lastRenderedIndex: 43 })).toBe('hold')

		// 44 is the first index within the zone.
		expect(resolveLoadMore({ ...base, lastRenderedIndex: 44 })).toBe('fire')
	})

	it('does not fire when no more rows remain', () => {
		expect(resolveLoadMore({ ...base, hasMore: false })).toBe('hold')
	})

	it('does not fire while a load is in flight', () => {
		expect(resolveLoadMore({ ...base, loadingMore: true })).toBe('hold')
	})

	it('does not fire before any row renders', () => {
		expect(resolveLoadMore({ ...base, lastRenderedIndex: -1 })).toBe('hold')
	})

	it('holds in the threshold zone without a scroll interaction since the last fire', () => {
		// The firing invariant: a post-fill fetch needs a user scroll to arm it; a
		// re-render landing near the end (a transient `hasMore` flap, a same-extent
		// re-render) can't fire on its own.
		expect(resolveLoadMore({ ...base, armed: false })).toBe('hold')
	})

	it('does not chain-fetch when an append lands still within the threshold', () => {
		// Threshold at/past the batch size: the batch landed (50 → 75) with the
		// window still in the new end's zone, but the fire consumed the arm; the
		// next fetch waits for the next scroll instead of chaining back-to-back.
		expect(
			resolveLoadMore({
				...base,
				count: 75,
				loadedCount: 75,
				lastRenderedIndex: 72,
				threshold: 30,
				requestedCount: 50,
				armed: false,
			}),
		).toBe('hold')
	})

	it('fires again for the grown extent once the user scrolls', () => {
		expect(
			resolveLoadMore({
				...base,
				count: 75,
				loadedCount: 75,
				lastRenderedIndex: 72,
				requestedCount: 50,
			}),
		).toBe('fire')
	})

	it('retries a failed fetch on the next scroll instead of dead-locking the latch', () => {
		// A request fired at count 50 but the count never grew (the fetch failed);
		// a fresh scroll interaction re-arms rather than waiting on growth forever.
		expect(resolveLoadMore({ ...base, requestedCount: 50 })).toBe('fire')
	})
})

describe('resolveLoadMore: viewport-fill regime', () => {
	// 10 loaded rows that don't yet overflow the 600px viewport: every row
	// renders, the loaded end is within any threshold, and no scroll can happen.
	const fill = {
		lastRenderedIndex: 9,
		count: 10,
		loadedCount: 10,
		hasMore: true,
		loadingMore: false,
		threshold: 10,
		requestedCount: -1,
		armed: false,
		overflowing: false,
		clientHeight: 600,
	}

	it('fires without a scroll while the rows do not fill the viewport', () => {
		expect(resolveLoadMore(fill)).toBe('fire')
	})

	it('fills once per loaded extent (the latch), re-arming as the count grows', () => {
		// Already requested at count 10: wait for the batch to land.
		expect(resolveLoadMore({ ...fill, requestedCount: 10 })).toBe('hold')

		// The batch landed (10 → 20), still under-filled: fill again.
		expect(
			resolveLoadMore({
				...fill,
				count: 20,
				loadedCount: 20,
				lastRenderedIndex: 19,
				requestedCount: 10,
			}),
		).toBe('fire')
	})

	it('holds a zero-height viewport rather than fetching blind', () => {
		// A hidden or not-yet-laid-out grid is no evidence either way: no fetch, no
		// verdict; the fill resumes when a real measurement arrives.
		expect(resolveLoadMore({ ...fill, clientHeight: 0 })).toBe('hold')
	})
})

describe('resolveLoadMore: under a client search or filter', () => {
	// 50 loaded rows, of which a search shows 2.
	const narrowed = {
		lastRenderedIndex: 1,
		count: 2,
		loadedCount: 50,
		hasMore: true,
		loadingMore: false,
		threshold: 10,
		requestedCount: -1,
		armed: false,
		overflowing: false,
		clientHeight: 600,
	}

	it('fills again after a batch with no row that matches', () => {
		// The latch counts the loaded rows, which grew, and not the rows that show.
		expect(resolveLoadMore({ ...narrowed, loadedCount: 100, requestedCount: 50 })).toBe('fire')

		expect(resolveLoadMore({ ...narrowed, requestedCount: 50 })).toBe('hold')
	})

	it('fills a view that shows none of the loaded rows', () => {
		expect(resolveLoadMore({ ...narrowed, lastRenderedIndex: -1, count: 0 })).toBe('fire')
	})

	it('holds a set with no loaded row', () => {
		expect(resolveLoadMore({ ...narrowed, lastRenderedIndex: -1, count: 0, loadedCount: 0 })).toBe(
			'hold',
		)
	})
})

describe('rowsReplaced', () => {
	/** A view of `keys` over `loadedCount` loaded rows, by default each row that shows. */
	const view = (keys: number[], loadedCount = keys.length) => ({ keys, loadedCount })

	const prev = view([1, 2, 3, 4, 5])

	it.each([
		['an append', view([1, 2, 3, 4, 5, 6])],
		['an insert at the top', view([9, 1, 2, 3, 4, 5])],
		['a removal of the first row', view([2, 3, 4, 5])],
		['a removal in the middle', view([1, 2, 4, 5])],
		['a removal of the last row', view([1, 2, 3, 4])],
		['a new order of the same rows', view([5, 4, 3, 2, 1])],
		['a removal and an append', view([1, 3, 4, 5, 6])],
		['a removal of the last two rows', view([1, 2, 3])],
		['a removal of a row while a different row moves', view([5, 1, 2, 3])],
	])('keeps the set after %s', (_, next) => {
		expect(rowsReplaced(prev, next)).toBe(false)
	})

	it.each([
		['a shorter first page', view([7, 8])],
		['a first page of the same count', view([6, 7, 8, 9, 10])],
		['a shorter set that starts with the same row', view([1, 7])],
		['no row', view([])],
		['a reversed first page that holds the old last row', view([5, 4, 3])],
		['a first page of new rows around the old last row', view([7, 5, 8, 9, 6])],
		['a first page that holds the old last row at its old index', view([7, 8, 9, 6, 5])],
		['a filter that keeps less than half of the rows', view([2, 5])],
		['a filter over the same loaded rows', view([3, 5], 5)],
	])('reads a replacement in %s', (_, next) => {
		expect(rowsReplaced(prev, next)).toBe(true)
	})

	it('keeps the set after a removal of exactly half of the rows', () => {
		expect(rowsReplaced(view([1, 2, 3, 4]), view([1, 2]))).toBe(false)
	})
})

describe('resolveInfiniteScroll', () => {
	it('returns null when no binding is supplied', () => {
		expect(resolveInfiniteScroll(undefined, 50)).toBeNull()
	})

	it('defaults hasMore and stable widths on; loadingMore and the indicator off; threshold to the overscan', () => {
		const onLoadMore = vi.fn()

		const resolved = resolveInfiniteScroll({ onLoadMore }, 50)

		expect(resolved).toEqual({
			onLoadMore,
			hasMore: true,
			loadingMore: false,
			threshold: OVERSCAN,
			rowCount: null,
			showLoadingIndicator: false,
			loadingIndicator: undefined,
			endMessage: undefined,
			error: undefined,
			stableColumnWidths: true,
		})
	})

	it('carries explicit gates, messages, and flags through, overriding the defaults', () => {
		const onLoadMore = vi.fn()

		const resolved = resolveInfiniteScroll(
			{
				onLoadMore,
				hasMore: false,
				loadingMore: true,
				threshold: 3,
				loadingIndicator: 'more',
				endMessage: 'No more results',
				error: 'Failed to load',
				stableColumnWidths: false,
			},
			50,
		)

		expect(resolved).toEqual({
			onLoadMore,
			hasMore: false,
			loadingMore: true,
			threshold: 3,
			rowCount: null,
			showLoadingIndicator: true,
			loadingIndicator: 'more',
			endMessage: 'No more results',
			error: 'Failed to load',
			stableColumnWidths: false,
		})
	})

	it('treats loadingIndicator: true as the gate with no custom content', () => {
		const resolved = resolveInfiniteScroll({ onLoadMore: vi.fn(), loadingIndicator: true }, 50)

		expect(resolved?.showLoadingIndicator).toBe(true)

		expect(resolved?.loadingIndicator).toBeUndefined()
	})

	it('derives hasMore from rowCount against the loaded count', () => {
		const onLoadMore = vi.fn()

		// 50 of 200 loaded: more remain.
		expect(resolveInfiniteScroll({ onLoadMore, rowCount: 200 }, 50)?.hasMore).toBe(true)

		// The whole set is loaded: done.
		expect(resolveInfiniteScroll({ onLoadMore, rowCount: 200 }, 200)?.hasMore).toBe(false)
	})

	it('lets an explicit hasMore override the rowCount derivation', () => {
		const onLoadMore = vi.fn()

		expect(resolveInfiniteScroll({ onLoadMore, rowCount: 200, hasMore: false }, 50)?.hasMore).toBe(
			false,
		)
	})
})

describe('resolveAriaRowCount: under infinite scroll', () => {
	it('reports the loaded count + 1 when no more rows remain to load', () => {
		// Unpaginated: rendered 50 + the header row.
		expect(resolveAriaRowCount(null, 50, 0, { hasMore: false, rowCount: null })).toBe(51)
	})

	it('reports ARIA -1 while more rows may load and no total is stated', () => {
		expect(resolveAriaRowCount(null, 50, 0, { hasMore: true, rowCount: null })).toBe(-1)
	})

	it('reports the stated rowCount + 1 while more rows remain to load', () => {
		// The binding's server total makes the count determinate despite the
		// partially-loaded window.
		expect(resolveAriaRowCount(null, 50, 0, { hasMore: true, rowCount: 30000 })).toBe(30001)
	})

	it('carries the group-band header row into the count when determinate', () => {
		expect(resolveAriaRowCount(null, 50, 1, { hasMore: false, rowCount: null })).toBe(52)

		expect(resolveAriaRowCount(null, 50, 1, { hasMore: true, rowCount: 30000 })).toBe(30002)
	})
})
