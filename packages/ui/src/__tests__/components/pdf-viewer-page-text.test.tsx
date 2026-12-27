import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PdfViewerPage, PdfViewerTextItem } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import type {
	PdfLoadReport,
	PdfPageText,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import {
	ensureDocumentLoad,
	readPageText,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { pageText } from '../../components/pdf-viewer/use-pdf-viewer-document'
import { bySlot, deferred, renderUI, waitFor } from '../helpers'

/**
 * A page of the viewer is an image named "Page N". A screen reader reads the content of the
 * page too (WCAG 1.1.1): the text of the OCR `data`, which follows the image, visually hidden,
 * else the text layer of a `src` document.
 */

const pages: PdfViewerPage[] = [
	{ id: 'a', src: 'page-1.png' },
	{ id: 'b', src: 'page-2.png' },
	{ id: 'c', src: 'page-3.png' },
]

const rect = { x: 0, y: 0, width: 1, height: 1 }

const data: PdfViewerTextItem[] = [
	{ page: 1, text: 'Invoice 1042', rect },
	{ page: 1, text: ' Total due: $310 ', rect },
	{ page: 2, text: 'Terms and conditions', rect },
]

/** The text of a page that a document holds, with one run. */
function pdfText(text: string): PdfPageText {
	return {
		text,
		draw: async () => {
			const runs = document.createElement('div')

			runs.append(Object.assign(document.createElement('span'), { textContent: text }))

			return runs
		},
	}
}

/** The text layer of the page, or `null`. */
const textLayer = (container: HTMLElement) => bySlot(container, 'pdf-viewer-text-layer')

/** The visually hidden text of the page, or `null`. */
function shownText(container: HTMLElement) {
	return bySlot(container, 'pdf-viewer-page-text')?.textContent ?? null
}

describe('PdfViewer page text', () => {
	beforeEach(() => resetDocumentCache())

	afterEach(() => resetDocumentCache())

	it('gives the text of the shown page from the OCR data, and follows a page turn', () => {
		const { container, rerender } = renderUI(<PdfViewer pages={pages} data={data} page={1} />)

		expect(shownText(container)).toBe('Invoice 1042 Total due: $310')

		expect(bySlot(container, 'pdf-viewer-page-text')).toHaveClass('sr-only')

		rerender(<PdfViewer pages={pages} data={data} page={2} />)

		expect(shownText(container)).toBe('Terms and conditions')

		// No run is on the last page, so it has no text.
		rerender(<PdfViewer pages={pages} data={data} page={3} />)

		expect(shownText(container)).toBeNull()
	})

	it('gives no text without data on the pages path', () => {
		const { container } = renderUI(<PdfViewer pages={pages} />)

		expect(shownText(container)).toBeNull()
	})

	it('gives the text that the document reads on the src path', async () => {
		const read = vi.fn(async (index: number) =>
			pdfText(index === 0 ? 'Chapter one' : 'Chapter two'),
		)

		ensureDocumentLoad('/book.pdf', async (report) => {
			report.open([1, 2].map((id) => ({ id, src: 'page.png', width: 918, height: 1188 })))

			report.read(read)
		})

		const { container, rerender } = renderUI(<PdfViewer src="/book.pdf" page={1} />)

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('Chapter one'))

		rerender(<PdfViewer src="/book.pdf" page={2} />)

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('Chapter two'))

		rerender(<PdfViewer src="/book.pdf" page={1} />)

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('Chapter one'))

		// The entry keeps each read, so the page that comes back reads no text again.
		expect(read.mock.calls.map(([index]) => index)).toEqual([0, 1])
	})

	it.each([
		{ change: 'a page turn', src: '/one.pdf', page: 2 },
		{ change: 'a new src', src: '/two.pdf', page: 1 },
	])('drops the text of a page at once on $change', async (next) => {
		const late = deferred<PdfPageText>()

		for (const src of ['/one.pdf', '/two.pdf']) {
			ensureDocumentLoad(src, async (report) => {
				report.open([1, 2].map((id) => ({ id, src: 'page.png', width: 918, height: 1188 })))

				report.read((index) =>
					src === '/one.pdf' && index === 0
						? Promise.resolve(pdfText('Chapter one'))
						: late.promise,
				)
			})
		}

		const { container, rerender } = renderUI(<PdfViewer src="/one.pdf" page={1} />)

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('Chapter one'))

		rerender(<PdfViewer src={next.src} page={next.page} />)

		expect(textLayer(container)).toBeNull()

		late.resolve(pdfText('Chapter two'))

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('Chapter two'))
	})

	it('drops the late runs of a page after a page turn', async () => {
		const draws = [deferred<HTMLElement>(), deferred<HTMLElement>()]

		const texts = ['Chapter one', 'Chapter two'].map((text, index) => ({
			text,
			draw: () => draws[index]?.promise as Promise<HTMLElement>,
		}))

		ensureDocumentLoad('/draws.pdf', async (report) => {
			report.open([1, 2].map((id) => ({ id, src: 'page.png', width: 918, height: 1188 })))

			report.read(async (index) => texts[index] as PdfPageText)
		})

		const { container, rerender } = renderUI(<PdfViewer src="/draws.pdf" page={1} />)

		await waitFor(() => expect(textLayer(container)).not.toBeNull())

		rerender(<PdfViewer src="/draws.pdf" page={2} />)

		await waitFor(() => expect(textLayer(container)).not.toBeNull())

		draws[1]?.resolve(await pdfText('Chapter two').draw())

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('Chapter two'))

		draws[0]?.resolve(await pdfText('Chapter one').draw())

		await draws[0]?.promise

		expect(textLayer(container)?.textContent).toBe('Chapter two')
	})

	it('draws no layer for a document page with no text', async () => {
		const read = vi.fn(async () => pdfText(''))

		ensureDocumentLoad('/scan.pdf', async (report) => {
			report.open([{ id: 1, src: 'page.png', width: 918, height: 1188 }])

			report.read(read)
		})

		const { container } = renderUI(<PdfViewer src="/scan.pdf" />)

		await waitFor(() => expect(read).toHaveBeenCalled())

		expect(textLayer(container)).toBeNull()
	})

	it('reads the OCR data to a screen reader, and keeps the text layer for a selection', async () => {
		ensureDocumentLoad('/partial.pdf', async (report) => {
			report.open([1, 2, 3].map((id) => ({ id, src: 'page.png', width: 918, height: 1188 })))

			report.read(async (index) => pdfText(`pdf.js text ${index + 1}`))
		})

		const { container, rerender } = renderUI(<PdfViewer src="/partial.pdf" data={data} page={1} />)

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('pdf.js text 1'))

		expect(shownText(container)).toBe('Invoice 1042 Total due: $310')

		expect(textLayer(container)).toHaveAttribute('aria-hidden', 'true')

		// The OCR skipped page 3, so a screen reader reads the text of the document.
		rerender(<PdfViewer src="/partial.pdf" data={data} page={3} />)

		await waitFor(() => expect(textLayer(container)?.textContent).toBe('pdf.js text 3'))

		expect(shownText(container)).toBeNull()

		expect(textLayer(container)).not.toHaveAttribute('aria-hidden')
	})
})

describe('readPageText', () => {
	beforeEach(() => resetDocumentCache())

	afterEach(() => resetDocumentCache())

	/** Opens `src` with a reader, and returns the reader. */
	async function open(src: string, reader: (index: number) => Promise<PdfPageText>) {
		const settled = deferred()

		let report: PdfLoadReport | undefined

		ensureDocumentLoad(src, (next) => {
			report = next

			return settled.promise
		})

		report?.read(reader)

		settled.resolve()

		await settled.promise
	}

	it('gives null for a document that no reader can read', async () => {
		await expect(readPageText(undefined, 0)).resolves.toBeNull()

		await expect(readPageText('/missing.pdf', 0)).resolves.toBeNull()
	})

	it('reads a page once, and reads a failed page again', async () => {
		let fail = true

		const reader = vi.fn(async (index: number) => {
			if (fail) throw new Error('read failed')

			return pdfText(`Page ${index + 1} text`)
		})

		await open('/flaky.pdf', reader)

		await expect(readPageText('/flaky.pdf', 0)).resolves.toBeNull()

		fail = false

		await expect(readPageText('/flaky.pdf', 0)).resolves.toMatchObject({ text: 'Page 1 text' })

		await expect(readPageText('/flaky.pdf', 0)).resolves.toMatchObject({ text: 'Page 1 text' })

		expect(reader).toHaveBeenCalledTimes(2)
	})
})

describe('pageText', () => {
	it('joins the items of a page, with a space at each line end, and collapses whitespace', () => {
		expect(
			pageText([
				{ str: 'Dear', hasEOL: false },
				{ str: ' ', hasEOL: false },
				{ str: 'reader,', hasEOL: true },
				{ type: 'beginMarkedContent' },
				{ str: 'welcome  to', hasEOL: false },
				{ str: ' the book.', hasEOL: true },
			]),
		).toBe('Dear reader, welcome to the book.')
	})

	it.each([
		{ name: 'two Chinese characters', lines: ['我住在北', '京'], text: '我住在北京' },
		{ name: 'a separate accent', lines: ['か\u3099', 'カナ'], text: 'か\u3099カナ' },
		{ name: 'a full-width comma', lines: ['你好，', '世界'], text: '你好，世界' },
		{ name: 'an empty line', lines: ['東', '', '京'], text: '東京' },
		{ name: 'a space of its own', lines: ['東 ', '京'], text: '東 京' },
		{ name: 'Chinese and Latin text', lines: ['東京', 'Tokyo', '都'], text: '東京 Tokyo 都' },
		{ name: 'two Korean words', lines: ['서울', '도시'], text: '서울 도시' },
		{ name: 'a hyphen', lines: ['well-', 'known'], text: 'well- known' },
	])('gives the line end its space or none after $name', ({ lines, text }) => {
		expect(pageText(lines.map((line) => ({ str: line, hasEOL: true })))).toBe(text)
	})

	it('gives an empty string for a page with no text', () => {
		expect(pageText([])).toBe('')
	})
})
