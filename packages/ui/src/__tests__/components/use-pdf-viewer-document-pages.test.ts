import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PdfPageText } from '../../components/pdf-viewer/pdf-viewer-document-cache'
import {
	ensureDocumentLoad,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import type { PdfViewerSearchInput } from '../../components/pdf-viewer/use-pdf-viewer-search'
import { usePdfViewerSearch } from '../../components/pdf-viewer/use-pdf-viewer-search'
import { usePdfViewerSearchHits } from '../../components/pdf-viewer/use-pdf-viewer-search-hits'
import { deferred, noop } from '../helpers'

/**
 * The search of a `src` document reads the text of its pages, in groups and in page order. The
 * boxes of its matches need a layout, so the browser suite proves them.
 */

const rect = { x: 0.1, y: 0.1, width: 0.1, height: 0.02 }

/** The text of a page that a document holds. */
const pageText = (text: string): PdfPageText => ({
	text,
	draw: async () => document.createElement('div'),
})

/** Opens a document at `src` whose pages hold `texts`. `null` is a page that cannot be read. */
function openDocument(
	src: string,
	texts: readonly (string | null)[],
	gate: (index: number) => Promise<unknown> = async () => {},
) {
	const read = vi.fn(async (index: number) => {
		await gate(index)

		const text = texts[index]

		if (text == null) throw new Error('no text')

		return pageText(text)
	})

	ensureDocumentLoad(src, async (report) => {
		report.open(texts.map((_, index) => ({ id: index + 1, src: 'page.png' })))

		report.read(read)
	})

	return read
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

function renderSearch(props: Partial<PdfViewerSearchInput>) {
	return renderHook(
		(next: Partial<PdfViewerSearchInput>) =>
			useSearchOfPage({
				activePage: { id: 1, src: 'page.png' },
				safePage: 1,
				goToPage: noop,
				...props,
				...next,
			}),
		{ initialProps: {} },
	)
}

describe('usePdfViewerSearch on a src document', () => {
	beforeEach(() => resetDocumentCache())

	afterEach(() => resetDocumentCache())

	it('is offered with a src, and not where search is false', () => {
		expect(renderSearch({ src: '/a.pdf' }).result.current.offered).toBe(true)

		expect(renderSearch({ src: '/a.pdf', search: false }).result.current.offered).toBe(false)
	})

	it('reads the text with the first query, and finds it across case and diacritics', async () => {
		const read = openDocument('/a.pdf', ['Invoice 7', 'Café  total', null, 'cafe, CAFE'])

		const { result } = renderSearch({ src: '/a.pdf', pageCount: 4 })

		expect(read).not.toHaveBeenCalled()

		act(() => result.current.setQuery('CAFÉ'))

		expect(result.current.reading).toBe(true)

		await waitFor(() => expect(result.current.reading).toBe(false))

		expect([...result.current.pageMatches]).toEqual([
			[2, 1],
			[4, 2],
		])

		act(() => result.current.setQuery('invoice'))

		expect(result.current.total).toBe(1)

		expect(read).toHaveBeenCalledTimes(4)
	})

	it('matches the OCR data of a page that has a run, and reads the text of the others', async () => {
		const read = openDocument('/a.pdf', ['total total', 'total'])

		const { result } = renderSearch({
			src: '/a.pdf',
			pageCount: 2,
			data: [{ page: 1, text: 'Total', rect }],
		})

		act(() => result.current.setQuery('total'))

		await waitFor(() => expect(result.current.reading).toBe(false))

		expect([...result.current.pageMatches]).toEqual([
			[1, 1],
			[2, 1],
		])

		expect(read.mock.calls).toEqual([[1]])

		expect(result.current.hits).toEqual([{ key: '0', rect, current: true }])
	})

	it('counts a page one time when its OCR data comes after the read', async () => {
		openDocument('/a.pdf', ['total total', 'total'])

		const { result, rerender } = renderSearch({ src: '/a.pdf', pageCount: 2 })

		act(() => result.current.setQuery('total'))

		await waitFor(() => expect(result.current.total).toBe(3))

		rerender({ data: [{ page: 1, text: 'Total', rect }] })

		expect([...result.current.pageMatches]).toEqual([
			[1, 1],
			[2, 1],
		])
	})

	it('waits for the page on screen before it turns, and keeps a stepped match in place', async () => {
		const second = deferred<void>()

		// Two groups of pages: the second one waits. The reader is on page 18, in that group.
		openDocument(
			'/long.pdf',
			Array.from({ length: 20 }, () => 'total'),
			(index) => (index < 16 ? Promise.resolve() : second.promise),
		)

		const goToPage = vi.fn()

		const { result } = renderSearch({
			src: '/long.pdf',
			pageCount: 20,
			safePage: 18,
			goToPage,
			// A page of the second group with OCR text must not come before the pages under it.
			data: [{ page: 20, text: 'total', rect }],
		})

		act(() => result.current.setQuery('total'))

		await waitFor(() => expect(result.current.total).toBe(16))

		expect(result.current.current).toBeNull()

		expect(goToPage).not.toHaveBeenCalled()

		second.resolve()

		await waitFor(() => expect(result.current.reading).toBe(false))

		expect(result.current.total).toBe(20)

		expect(result.current.current).toBe(17)

		expect(goToPage).not.toHaveBeenCalled()
	})

	it('takes no step until each page is read, because a step wraps at the end', async () => {
		const second = deferred<void>()

		openDocument(
			'/long.pdf',
			Array.from({ length: 20 }, (_, index) => ([0, 5, 19].includes(index) ? 'total' : '')),
			(index) => (index < 16 ? Promise.resolve() : second.promise),
		)

		const { result } = renderSearch({ src: '/long.pdf', pageCount: 20 })

		act(() => result.current.setQuery('total'))

		await waitFor(() => expect(result.current.current).toBe(0))

		act(() => result.current.previous())

		second.resolve()

		await waitFor(() => expect(result.current.reading).toBe(false))

		expect(result.current.current).toBe(0)

		act(() => result.current.previous())

		expect(result.current.current).toBe(2)
	})

	it('starts at the first match once each page is read, when none follows the page on screen', async () => {
		openDocument('/a.pdf', ['total', 'invoice'])

		const goToPage = vi.fn()

		const { result } = renderSearch({ src: '/a.pdf', pageCount: 2, safePage: 2, goToPage })

		act(() => result.current.setQuery('total'))

		await waitFor(() => expect(result.current.current).toBe(0))

		expect(goToPage).toHaveBeenLastCalledWith(1, true)
	})

	it('tells a document with no text from a text with no match', async () => {
		openDocument('/scan.pdf', ['', ''])

		openDocument('/text.pdf', ['invoice'])

		const { result, rerender } = renderSearch({ src: '/scan.pdf', pageCount: 2 })

		act(() => result.current.setQuery('total'))

		expect(result.current.textless).toBe(false)

		await waitFor(() => expect(result.current.textless).toBe(true))

		rerender({ src: '/text.pdf', pageCount: 1 })

		// The texts of the scan are not the texts of this document.
		expect(result.current.reading).toBe(true)

		await waitFor(() => expect(result.current.reading).toBe(false))

		expect(result.current.textless).toBe(false)

		expect(result.current.total).toBe(0)
	})

	it('waits for a document that loads', () => {
		const { result } = renderSearch({ src: '/a.pdf', pageCount: 0 })

		act(() => result.current.setQuery('total'))

		expect(result.current.reading).toBe(true)

		expect(result.current.textless).toBe(false)
	})

	it('stops the read when the query goes', async () => {
		const read = openDocument(
			'/long.pdf',
			Array.from({ length: 40 }, () => 'total'),
		)

		const { result } = renderSearch({ src: '/long.pdf', pageCount: 40 })

		act(() => result.current.setQuery('total'))

		act(() => result.current.setQuery(''))

		await act(async () => {
			await Promise.all(read.mock.results.map(({ value }) => value))
		})

		expect(read).toHaveBeenCalledTimes(16)

		expect(result.current.reading).toBe(false)
	})
})
