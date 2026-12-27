import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { PageTurn } from '../../__benchmarks__/browser/pdf-fixtures'
import { makeInvoicePdf } from '../../__benchmarks__/browser/pdf-fixtures'
import { PdfViewer } from '../../components/pdf-viewer'
import { pageText } from '../../components/pdf-viewer/use-pdf-viewer-document'
import { fold } from '../../components/pdf-viewer/use-pdf-viewer-document-pages'
import { measureSpans } from '../../components/pdf-viewer/use-pdf-viewer-span-rects'
import { attach, getSlot, present, renderUI, screen, waitFor } from '../helpers'
import { openSearch, pageImage, servePdfFor } from './helpers/pdf-viewer'
import { budget } from './helpers/wall-clock'

/**
 * The search of a `src` document marks the characters of a match in the text over the page.
 *
 * pdf.js reads and draws the text, and only a real layout knows where a word sits in its run, so
 * each case measures in the browser.
 */

/** The size of the fixture page in points. */
const PAGE = { width: 612, height: 792 }

/** How far a mark can be from its ink, in points. The boxes of the fonts differ by engine. */
const INK_TOLERANCE = 4

function setup(pageCount = 1, rotate: PageTurn | readonly PageTurn[] = 0) {
	return renderUI(
		<div style={{ width: '400px', height: '600px' }}>
			<PdfViewer
				src={servePdfFor(makeInvoicePdf(pageCount, undefined, rotate))}
				thumbnails="sheet"
			/>
		</div>,
	)
}

/** The marks on the page, once there are `count` of them. */
function marks(container: HTMLElement, count: number) {
	return waitFor(
		() => {
			const found = [
				...getSlot(container, 'pdf-viewer-search-hits').querySelectorAll<HTMLElement>('span'),
			]

			expect(found).toHaveLength(count)

			return found
		},
		{ timeout: budget(10_000) },
	)
}

/** The place of `mark` on the page, in points, before the turn of the reader. */
function place(mark: HTMLElement) {
	const { left, top, width } = mark.style

	return {
		left: (Number.parseFloat(left) / 100) * PAGE.width,
		top: (Number.parseFloat(top) / 100) * PAGE.height,
		width: (Number.parseFloat(width) / 100) * PAGE.width,
	}
}

function expectNear(value: number, target: number) {
	expect(Math.abs(value - target), `${value} is near ${target}`).toBeLessThanOrEqual(INK_TOLERANCE)
}

describe('pdf viewer search of the document text (real browser)', () => {
	// The fixture writes "Total due on receipt" in 10 points, 400 points from the left edge, with
	// its baseline 66 points above the bottom edge.
	it('marks the characters of a match, and keeps them on their ink when the page turns', async () => {
		const { container } = setup()

		await pageImage(container)

		const { status } = await openSearch(container, 'due on')

		expect(status).toHaveTextContent('1 of 1')

		const [mark] = await marks(container, 1)

		const before = place(present(mark, 'the mark'))

		expectNear(before.left, 424)

		expectNear(before.top, PAGE.height - 66 - 10)

		expectNear(before.width, 33)

		await userEvent.keyboard('{Escape}{Escape}')

		for (const turns of [1, 2, 3]) {
			await userEvent.click(screen.getByRole('button', { name: /rotate/i }))

			// A new query measures in the turned page.
			await openSearch(container, 'total due')

			const [turned] = await marks(container, 1)

			const after = place(present(turned, `the mark after ${turns} turns`))

			expectNear(after.left, 400)

			expectNear(after.top, PAGE.height - 66 - 10)

			expectNear(after.width, 42)

			await userEvent.keyboard('{Escape}{Escape}')
		}
	})

	it('marks the match in a page that the document turns, after a page that it does not', async () => {
		const { container } = setup(2, [0, 90])

		await pageImage(container)

		await openSearch(container, 'due on')

		await marks(container, 1)

		await userEvent.keyboard('{Enter}')

		await waitFor(() =>
			expect(getSlot(container, 'pdf-viewer-page-status')).toHaveTextContent('Page 2 of 2'),
		)

		const [mark] = await marks(container, 1)

		const layer = getSlot(container, 'pdf-viewer-search-hits').getBoundingClientRect()

		const box = present(mark, 'the mark').getBoundingClientRect()

		const point = layer.height / PAGE.width

		expectNear((box.top - layer.top) / point, 424)

		expectNear((box.left - layer.left) / point, 66)

		expectNear(box.height / point, 33)
	})

	it('turns to a match on the next page, and marks it there', async () => {
		const { container } = setup(3)

		await pageImage(container)

		const { status } = await openSearch(container, 'total due')

		expect(status).toHaveTextContent('1 of 3')

		await marks(container, 1)

		await userEvent.keyboard('{Enter}')

		await waitFor(() =>
			expect(getSlot(container, 'pdf-viewer-page-status')).toHaveTextContent('Page 2 of 3'),
		)

		const [mark] = await marks(container, 1)

		expect(mark).toHaveAttribute('data-current')
	})

	it('scrolls to the match of a new query in a zoomed page', async () => {
		const { container } = setup()

		await pageImage(container)

		for (let step = 0; step < 4; step++) {
			await userEvent.click(screen.getByRole('button', { name: /zoom in/i }))
		}

		// The page has the word in its title and in the number of the invoice.
		await openSearch(container, 'invoice')

		await marks(container, 2)

		await userEvent.fill(screen.getByRole('searchbox'), 'due on')

		const viewport = getSlot(container, 'pdf-viewer-viewport').getBoundingClientRect()

		await waitFor(() => {
			const box = present(
				container.querySelector('[data-slot="pdf-viewer-search-hits"] [data-current]'),
				'the current mark',
			).getBoundingClientRect()

			expect(box.top).toBeGreaterThanOrEqual(viewport.top - 1)

			expect(box.bottom).toBeLessThanOrEqual(viewport.bottom + 1)

			expect(box.left).toBeGreaterThanOrEqual(viewport.left - 1)

			expect(box.right).toBeLessThanOrEqual(viewport.right + 1)
		})
	})

	// The fold makes some characters shorter and joins white space, so a place in the folded
	// text is not the place in the run.
	it.each([
		{ name: 'a letter with a separate mark', lines: ['Cafe\u0301 total'], query: 'total' },
		{ name: 'a letter with its mark in one character', lines: ['Caf\u00e9 total'], query: 'cafe' },
		{ name: 'a letter with a stroke', lines: ['R\u00f8st total'], query: 'rost' },
		{ name: 'a run of white space', lines: ['  Net   total'], query: 'total' },
		{ name: 'a character of two code units', lines: ['\u{1F600} \u{10400} total'], query: 'total' },
		{ name: 'an earlier line', lines: ['Net ', ' amount', 'total'], query: 'total' },
		{ name: 'a Japanese line end', lines: ['東京', '都 net', 'total'], query: 'total' },
		{
			name: 'a line that starts with an accent',
			lines: ['東京', '\u0301都 net', 'total'],
			query: 'total',
		},
	])('finds the place of a match after $name', ({ lines, query }) => {
		const page = attach(document.createElement('div'))

		const runs = document.createElement('div')

		lines.forEach((line, index) => {
			const run = document.createElement('span')

			run.style.whiteSpace = 'pre'

			run.textContent = line

			if (index > 0) runs.append(document.createElement('br'))

			runs.append(run)
		})

		page.append(runs)

		const text = fold(pageText(lines.map((line) => ({ str: line, hasEOL: true }))))

		const start = text.indexOf(query)

		const [rects] = measureSpans(runs, [{ start, end: start + query.length }], 0)

		const last = present(runs.lastElementChild, 'the last run')

		const node = last.firstChild as Text

		const source = node.data

		const range = document.createRange()

		// Each query is at the end of the source, or at its start.
		range.setStart(node, source.endsWith(query) ? source.length - query.length : 0)

		range.setEnd(node, source.endsWith(query) ? source.length : 4)

		const expected = range.getBoundingClientRect()

		const box = page.getBoundingClientRect()

		expect(rects).toHaveLength(1)

		expect((rects?.[0]?.x ?? 0) * box.width).toBeCloseTo(expected.left - box.left, 1)

		expect((rects?.[0]?.width ?? 0) * box.width).toBeCloseTo(expected.width, 1)
	})

	it('gives one box on each line for a Japanese word that a line end splits', () => {
		const page = attach(document.createElement('div'))

		page.innerHTML = '<div><span>私は東京</span><br><span>都に住む</span></div>'

		const runs = present(page.firstElementChild, 'the runs') as HTMLElement

		const start = pageText([
			{ str: '私は東京', hasEOL: true },
			{ str: '都に住む', hasEOL: true },
		]).indexOf('東京都')

		const [rects] = measureSpans(runs, [{ start, end: start + 3 }], 0)

		expect(rects).toHaveLength(2)

		// Two of the four characters of the first line, and one of the second.
		expect((rects?.[1]?.width ?? 0) / (rects?.[0]?.width ?? 0)).toBeCloseTo(0.5, 1)
	})

	it('gives one box for each run that a match touches, and none for a page with no layout', () => {
		const page = attach(document.createElement('div'))

		page.innerHTML = '<div><span>Net total</span><br><span>due now</span></div>'

		const runs = present(page.firstElementChild, 'the runs') as HTMLElement

		// "total due" crosses the end of the line.
		const span = { start: 4, end: 13 }

		expect(measureSpans(runs, [span], 0)[0]).toHaveLength(2)

		page.style.display = 'none'

		expect(measureSpans(runs, [span], 0)).toEqual([])
	})
})
