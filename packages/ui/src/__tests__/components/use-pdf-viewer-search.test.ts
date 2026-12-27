import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import {
	ensureDocumentLoad,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import type { PdfViewerPage, PdfViewerTextItem } from '../../components/pdf-viewer/types'
import type { PdfViewerSearchInput } from '../../components/pdf-viewer/use-pdf-viewer-search'
import {
	indexText,
	matchText,
	usePdfViewerSearch,
} from '../../components/pdf-viewer/use-pdf-viewer-search'
import { usePdfViewerSearchHits } from '../../components/pdf-viewer/use-pdf-viewer-search-hits'
import { attach, mockDomGeometry, noop } from '../helpers'

/**
 * A zoomed viewport that holds layers of matches, and the spy on its scroll. It overflows on
 * both axes, and a box of the current match is below the fold, so a reveal scrolls.
 */
function zoomedViewport() {
	const scroller = attach(
		mockDomGeometry(document.createElement('div'), {
			clientHeight: 100,
			clientWidth: 100,
			scrollHeight: 2000,
			scrollWidth: 2000,
			scrollTop: 300,
			scrollLeft: 300,
		}),
	)

	scroller.style.overflowX = 'auto'

	scroller.style.overflowY = 'auto'

	scroller.getBoundingClientRect = () => new DOMRect(100, 100, 100, 100)

	const scrollTo = vi.fn()

	scroller.scrollTo = scrollTo

	/**
	 * A new layer in the viewport. With `current`, it holds a box of the current match. With
	 * `laidOut` false, that box has no layout yet.
	 */
	function layer(current: boolean, { laidOut = true } = {}) {
		const node = document.createElement('div')

		if (current) {
			const hit = document.createElement('span')

			hit.setAttribute('data-current', '')

			const box = new DOMRect(140, 700, 40, 20)

			hit.getBoundingClientRect = () => box

			hit.getClientRects = () => (laidOut ? [box] : []) as unknown as DOMRectList

			node.append(hit)
		}

		scroller.replaceChildren(node)

		return node
	}

	return { scrollTo, layer }
}

/** US Letter: 612 × 792 points, so 8.5 × 11 inches. */
const letter: PdfViewerPage = {
	id: 'a',
	src: 'page-1.png',
	width: 850,
	height: 1100,
	pointWidth: 612,
	pointHeight: 792,
}

const box = { x: 0.1, y: 0.1, width: 0.1, height: 0.02 }

/** Words in reading order, out of page order: the index sorts the pages. */
const data: PdfViewerTextItem[] = [
	{ page: 2, text: 'Total', rect: box },
	{ page: 2, text: 'due', rect: { ...box, x: 0.3 } },
	{ page: 1, text: 'Invoice', rect: box },
	{ page: 1, text: 'Total', rect: { ...box, y: 0.5 } },
	{ page: 3, text: 'Café', rect: box },
	{ page: 3, text: 'total', rect: { ...box, y: 0.7 } },
]

function search(query: string, items: readonly PdfViewerTextItem[] = data) {
	return matchText(indexText(items), query).map((match) => ({
		page: match.page,
		items: match.items,
	}))
}

/** The search, with the boxes of its matches on the current page. */
function useSearchOfPage(input: PdfViewerSearchInput) {
	const search = usePdfViewerSearch(input)

	const hits = usePdfViewerSearchHits({
		search,
		pageNumber: input.safePage,
		page: input.activePage,
		runs: null,
		rotation: 0,
	})

	return { ...search, hits }
}

function renderSearch(props: Partial<PdfViewerSearchInput> = {}) {
	return renderHook((next: Partial<PdfViewerSearchInput>) =>
		useSearchOfPage({
			data,
			activePage: letter,
			safePage: 1,
			goToPage: noop,
			...props,
			...next,
		}),
	)
}

describe('matchText', () => {
	it('finds each match in page order, then in reading order', () => {
		expect(search('total')).toEqual([
			{ page: 1, items: [3] },
			{ page: 2, items: [0] },
			{ page: 3, items: [5] },
		])
	})

	it('folds case, diacritics, and white space in the data and in the query', () => {
		expect(search('  CAFE ')).toEqual([{ page: 3, items: [4] }])

		expect(search('total   due')).toEqual([{ page: 2, items: [0, 1] }])
	})

	it('marks each run that a match touches, and only those', () => {
		const lines: PdfViewerTextItem[] = [
			{ page: 1, text: 'Amount', rect: box },
			{ page: 1, text: 'total due now', rect: box },
			{ page: 1, text: 'paid', rect: box },
		]

		expect(search('due', lines)).toEqual([{ page: 1, items: [1] }])

		expect(search('amount total', lines)).toEqual([{ page: 1, items: [0, 1] }])

		expect(search('now paid', lines)).toEqual([{ page: 1, items: [1, 2] }])
	})

	it('does not join the runs of two pages', () => {
		expect(search('invoice total total')).toEqual([])
	})

	it('finds matches that do not overlap, as the find of a browser does', () => {
		const items: PdfViewerTextItem[] = [{ page: 1, text: 'aaaa', rect: box }]

		expect(search('aa', items)).toHaveLength(2)
	})

	it('matches nothing for an empty query, or a query of white space', () => {
		expect(search('')).toEqual([])

		expect(search('   ')).toEqual([])
	})
})

describe('usePdfViewerSearch', () => {
	it('is offered where data holds a run, and not where search is false', () => {
		expect(renderSearch().result.current.offered).toBe(true)

		expect(renderSearch({ search: true }).result.current.offered).toBe(true)

		expect(renderSearch({ search: {} }).result.current.offered).toBe(true)

		expect(renderSearch({ search: false }).result.current.offered).toBe(false)

		expect(renderSearch({ data: undefined }).result.current.offered).toBe(false)

		expect(renderSearch({ data: [] }).result.current.offered).toBe(false)
	})

	it('makes the first match on or after the page on screen current, and turns to its page', () => {
		const goToPage = vi.fn()

		const { result } = renderSearch({ safePage: 2, goToPage })

		act(() => result.current.setQuery('total'))

		// The matches are on pages 1, 2, and 3. The reader typed on page 2.
		expect(result.current.total).toBe(3)

		expect(result.current.current).toBe(1)

		// The current match is on the page on screen, so the viewer does not turn.
		expect(goToPage).not.toHaveBeenCalled()

		act(() => result.current.next())

		expect(result.current.current).toBe(2)

		expect(goToPage).toHaveBeenLastCalledWith(3, true)
	})

	it('makes the first match current when the reader types past the last match', () => {
		const goToPage = vi.fn()

		const { result } = renderSearch({ safePage: 4, goToPage })

		act(() => result.current.setQuery('total'))

		expect(result.current.current).toBe(0)

		expect(goToPage).toHaveBeenLastCalledWith(1, true)
	})

	it('wraps at each end of the document', () => {
		const { result } = renderSearch()

		act(() => result.current.setQuery('total'))

		expect(result.current.current).toBe(0)

		act(() => result.current.previous())

		expect(result.current.current).toBe(2)

		act(() => result.current.next())

		expect(result.current.current).toBe(0)
	})

	it('turns once for each match, and not again when the reader turns away', () => {
		const goToPage = vi.fn()

		const { result, rerender } = renderSearch({ goToPage })

		act(() => result.current.setQuery('due'))

		expect(goToPage).toHaveBeenCalledTimes(1)

		expect(goToPage).toHaveBeenLastCalledWith(2, true)

		// The reader turns back to page 1. The match stays current, and the page stays.
		rerender({ safePage: 1 })

		rerender({ safePage: 3 })

		expect(goToPage).toHaveBeenCalledTimes(1)
	})

	it('turns to the only match again on a step, after the reader turns away', () => {
		const goToPage = vi.fn()

		const { result, rerender } = renderSearch({ goToPage })

		act(() => result.current.setQuery('due'))

		expect(goToPage).toHaveBeenLastCalledWith(2, true)

		rerender({ safePage: 3 })

		act(() => result.current.next())

		expect(result.current.current).toBe(0)

		expect(goToPage).toHaveBeenCalledTimes(2)

		expect(goToPage).toHaveBeenLastCalledWith(2, true)
	})

	it('follows the current match when new data moves it, and not for the same data again', () => {
		const goToPage = vi.fn()

		const { result, rerender } = renderSearch({ goToPage })

		act(() => result.current.setQuery('due'))

		expect(goToPage).toHaveBeenCalledTimes(1)

		rerender({ safePage: 2 })

		// A new array with the same text: nothing to follow.
		rerender({ safePage: 2, data: data.map((item) => ({ ...item })) })

		expect(goToPage).toHaveBeenCalledTimes(1)

		// New data that moves "due" to page 3.
		rerender({ safePage: 2, data: [{ page: 3, text: 'Due', rect: box }] })

		expect(goToPage).toHaveBeenCalledTimes(2)

		expect(goToPage).toHaveBeenLastCalledWith(3, true)
	})

	it('does not turn the page with navigate false', () => {
		const goToPage = vi.fn()

		const { result } = renderSearch({ goToPage, search: { navigate: false } })

		act(() => result.current.setQuery('due'))

		expect(result.current.total).toBe(1)

		act(() => result.current.next())

		expect(goToPage).not.toHaveBeenCalled()
	})

	it('waits for the pages of a cold document before it turns', () => {
		const goToPage = vi.fn()

		const { result, rerender } = renderSearch({ goToPage, activePage: undefined, safePage: 0 })

		act(() => result.current.setQuery('due'))

		expect(goToPage).not.toHaveBeenCalled()

		rerender({ activePage: letter, safePage: 1 })

		expect(goToPage).toHaveBeenCalledWith(2, true)
	})

	it('gives the boxes of the matches on the page on screen, and marks the current match', () => {
		const { result } = renderSearch({ safePage: 2 })

		act(() => result.current.setQuery('total due'))

		expect(result.current.hits).toEqual([
			{ key: '0', rect: box, current: true },
			{ key: '1', rect: { ...box, x: 0.3 }, current: true },
		])
	})

	it('gives one box for a run that holds several matches, so the washes do not stack', () => {
		const { result } = renderSearch({ safePage: 2 })

		act(() => result.current.setQuery('t'))

		// "t" is in "Total" twice, and in "due" never: two matches, one run.
		expect(result.current.total).toBe(6)

		expect(result.current.hits).toEqual([{ key: '0', rect: box, current: true }])

		// The second match in "Total" is current, and the run stays current.
		act(() => result.current.next())

		expect(result.current.hits).toEqual([{ key: '0', rect: box, current: true }])

		// The next match is on page 3, so the run on this page is not current.
		act(() => result.current.next())

		expect(result.current.hits).toEqual([{ key: '0', rect: box, current: false }])
	})

	it('converts an inch box against the page on screen', () => {
		const { result } = renderSearch({
			highlightUnit: 'inch',
			data: [{ page: 1, text: 'Total', rect: { x: 0.85, y: 1.1, width: 1.7, height: 0.11 } }],
		})

		act(() => result.current.setQuery('total'))

		const [hit] = result.current.hits

		expect(hit?.rect.x).toBeCloseTo(0.1)

		expect(hit?.rect.y).toBeCloseTo(0.1)

		expect(hit?.rect.width).toBeCloseTo(0.2)

		expect(hit?.rect.height).toBeCloseTo(0.01)
	})

	it('gives no boxes with highlight false, and keeps the count', () => {
		const { result } = renderSearch({ search: { highlight: false } })

		act(() => result.current.setQuery('total'))

		expect(result.current.total).toBe(3)

		expect(result.current.hits).toEqual([])
	})

	it('paints amber by default, and the color that highlight names', () => {
		expect(renderSearch().result.current.color).toBe('amber')

		expect(renderSearch({ search: { highlight: { color: 'blue' } } }).result.current.color).toBe(
			'blue',
		)
	})

	it('counts the matches of each page', () => {
		const { result } = renderSearch({ safePage: 2 })

		act(() => result.current.setQuery('t'))

		expect(result.current.pageMatches).toEqual(
			new Map([
				[1, 2],
				[2, 2],
				[3, 2],
			]),
		)
	})

	it('scrolls to each match once, also when the layer mounts again, and again after a step', () => {
		const { scrollTo, layer } = zoomedViewport()

		const { result } = renderSearch({ safePage: 2 })

		act(() => result.current.setQuery('total'))

		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledTimes(1)

		// A render of the same layer, and a new layer after a page with no match: the reader
		// already saw this match.
		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledTimes(1)

		// A step to the match on page 3. The layer of page 2 has no box of it, so the latch waits.
		act(() => result.current.next())

		act(() => result.current.reveal(layer(false)))

		expect(scrollTo).toHaveBeenCalledTimes(1)

		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledTimes(2)
	})

	it('scrolls again when the match in the text of the document is a new one', async () => {
		onTestFinished(() => resetDocumentCache())

		const documents = { '/a.pdf': 'total', '/b.pdf': 'total', '/c.pdf': 'net total' }

		for (const [src, text] of Object.entries(documents)) {
			ensureDocumentLoad(src, async (report) => {
				report.open([{ id: 1, src: 'page.png' }])

				report.read(async () => ({ text, draw: async () => document.createElement('div') }))
			})
		}

		const { scrollTo, layer } = zoomedViewport()

		const scan = { data: undefined, pageCount: 1 }

		const { result, rerender } = renderSearch({ ...scan, src: '/a.pdf' })

		act(() => result.current.setQuery('total'))

		let scrolls = 0

		for (const src of Object.keys(documents)) {
			rerender({ src })

			await waitFor(() => expect(result.current.current).toBe(0))

			act(() => result.current.reveal(layer(true)))

			scrolls++

			expect(scrollTo).toHaveBeenCalledTimes(scrolls)
		}

		// OCR data that arrives late gives the same text on the page another place.
		rerender({ src: '/c.pdf', data: [{ page: 1, text: 'total', rect: box }] })

		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledTimes(scrolls + 1)
	})

	it('scrolls again when late OCR data makes another match of the same page current', async () => {
		onTestFinished(() => resetDocumentCache())

		ensureDocumentLoad('/a.pdf', async (report) => {
			report.open([1, 2].map((id) => ({ id, src: 'page.png' })))

			report.read(async (index) => ({
				text: index === 0 ? 'total' : 'total, total',
				draw: async () => document.createElement('div'),
			}))
		})

		const { scrollTo, layer } = zoomedViewport()

		const { result, rerender } = renderSearch({ src: '/a.pdf', pageCount: 2, data: undefined })

		act(() => result.current.setQuery('total'))

		await waitFor(() => expect(result.current.total).toBe(3))

		// The last match: the second one on page 2.
		act(() => result.current.previous())

		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledOnce()

		// Page 1 now has two matches, so the third match is the first one on page 2.
		rerender({ data: [{ page: 1, text: 'total total', rect: box }] })

		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledTimes(2)
	})

	it('waits to scroll until the box of the current match has a layout', () => {
		const { scrollTo, layer } = zoomedViewport()

		const { result } = renderSearch({ safePage: 2 })

		act(() => result.current.setQuery('total'))

		act(() => result.current.reveal(layer(true, { laidOut: false })))

		expect(scrollTo).not.toHaveBeenCalled()

		act(() => result.current.reveal(layer(true)))

		expect(scrollTo).toHaveBeenCalledOnce()
	})

	it('clears the matches with the query', () => {
		const { result } = renderSearch()

		act(() => result.current.setQuery('total'))

		act(() => result.current.setQuery(''))

		expect(result.current.total).toBe(0)

		expect(result.current.current).toBeNull()

		expect(result.current.hits).toEqual([])

		expect(result.current.pageMatches.size).toBe(0)
	})
})
