import { describe, expect, it, onTestFinished } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { makeInvoicePdf } from '../../__benchmarks__/browser/pdf-fixtures'
import type { PdfViewerHighlight } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { bySlot, getSlot, present, renderUI, screen, waitFor } from '../helpers'
import { press } from './helpers/drag'
import { pageImage, servePdfFor } from './helpers/pdf-viewer'
import { budget } from './helpers/wall-clock'

/**
 * The text of a `src` document sits over the page image as clear runs, so the reader selects
 * and copies it.
 *
 * pdf.js reads the text and the browser lays it out, so each case renders a real document. The
 * drags use the real mouse, because only the browser turns a drag into a selection.
 */

/** The width of the fixture page in points. */
const PAGE_WIDTH = 612

/** How far a run can be from its ink, in points. The boxes of the fonts differ by engine. */
const INK_TOLERANCE = 3

/** A region over the first cell of the first line of the invoice, and one over the fourth line. */
const highlights: PdfViewerHighlight[] = [
	{
		id: 'line',
		page: 1,
		rect: { x: 0.08, y: 0.14, width: 0.03, height: 0.02 },
		label: 'Line number',
	},
	{
		id: 'fourth',
		page: 1,
		rect: { x: 0.14, y: 0.2, width: 0.4, height: 0.018 },
		label: 'Fourth line',
	},
]

/** Renders an invoice, and waits for the runs of its page. */
async function setup({ rotate, userUnit, highlights }: Setup = {}) {
	onTestFinished(() => document.getSelection()?.removeAllRanges())

	const { container } = renderUI(
		<div style={{ width: '400px', height: '700px' }}>
			<PdfViewer
				src={servePdfFor(makeInvoicePdf(1, undefined, rotate, userUnit))}
				highlights={highlights}
				onActiveHighlightIdChange={highlights && (() => {})}
			/>
		</div>,
	)

	const image = await pageImage(container)

	const layer = await waitFor(
		() => {
			const found = getSlot(container, 'pdf-viewer-text-layer')

			expect(found.querySelector('span')).not.toBeNull()

			return found
		},
		{ timeout: budget(10_000) },
	)

	/** The run whose text is `text`. */
	const run = (text: string) =>
		present(
			[...layer.querySelectorAll('span')].find((span) => span.textContent === text),
			`the run "${text}"`,
		)

	return { container, image, layer, run }
}

type Setup = { rotate?: 0 | 90 | 180 | 270; userUnit?: number; highlights?: PdfViewerHighlight[] }

/** The text that the reader has selected. */
const selected = () => String(document.getSelection())

describe('pdf viewer text layer (real browser)', () => {
	// The fixture writes "INVOICE" in 20 points, 54 points from the left edge, with its baseline
	// 740 points above the bottom edge. A turn of the document moves the ink with the page, and a
	// user unit makes the page and its ink larger together.
	it.each([
		{ rotate: 0, left: 54, top: 36, width: 82, height: 20 },
		{ rotate: 0, userUnit: 2, left: 54, top: 36, width: 82, height: 20 },
		{ rotate: 90, left: 736, top: 54, width: 20, height: 82 },
		{ rotate: 180, left: 476, top: 736, width: 82, height: 20 },
		{ rotate: 270, left: 36, top: 476, width: 20, height: 82 },
	] as const)(
		'puts a run on its ink in a page turned by $rotate with user unit $userUnit',
		async (expected) => {
			const { image, run } = await setup(expected)

			const page = image.getBoundingClientRect()

			const box = run('INVOICE').getBoundingClientRect()

			const point = Math.min(page.width, page.height) / PAGE_WIDTH

			const near = (value: number, target: number) =>
				expect(Math.abs(value / point - target)).toBeLessThanOrEqual(INK_TOLERANCE)

			near(box.left - page.left, expected.left)

			near(box.top - page.top, expected.top)

			near(box.width, expected.width)

			near(box.height, expected.height)
		},
	)

	it('selects the text under a drag, and holds it over the space between the runs', async () => {
		const { container, layer, run } = await setup()

		run('Linehaul segment 1, lane 0 to 0').id = 'from'

		await press('#from', { x: 0.01, y: 0.5 })

		await userEvent.hover(run('Linehaul segment 3, lane 62 to 34'))

		await waitFor(() => expect(selected()).toContain('Linehaul segment 2, lane 31 to 17'))

		expect(selected()).not.toContain('INVOICE')

		// The margin at the bottom of the page is far from each run.
		const { width, height } = layer.getBoundingClientRect()

		await userEvent.hover(layer, { force: true, position: { x: width / 2, y: height * 0.98 } })

		expect(selected()).toContain('Linehaul segment 2, lane 31 to 17')

		expect(selected()).not.toContain('Linehaul segment 4')

		expect(selected()).not.toContain('INVOICE')

		// So is the space beside the page.
		await userEvent.hover(getSlot(container, 'pdf-viewer-viewport'), {
			force: true,
			position: { x: 3, y: 200 },
		})

		expect(selected()).toContain('Linehaul segment 2, lane 31 to 17')

		expect(selected()).not.toContain('INVOICE')

		await commands.releasePointer()

		expect(selected()).toContain('Linehaul segment 2, lane 31 to 17')

		expect(bySlot(container, 'pdf-viewer-text-backstop')).toBeNull()
	})

	it('selects the text under a region that a drag crosses', async () => {
		const { run } = await setup({ highlights })

		run('Linehaul segment 1, lane 0 to 0').id = 'from'

		await press('#from', { x: 0.01, y: 0.5 })

		await userEvent.hover(run('Linehaul segment 2, lane 31 to 17'))

		await userEvent.hover(run('Linehaul segment 4, lane 93 to 51'), { force: true })

		await waitFor(() => expect(selected()).toContain('Linehaul segment 3, lane 62 to 34'))

		expect(selected()).not.toContain('Linehaul segment 5')

		await commands.releasePointer()

		// The region takes a press again.
		const region = screen.getByRole('button', { name: 'Fourth line' })

		await userEvent.click(region)

		expect(region).toHaveAttribute('aria-current', 'true')
	})

	it('washes the runs of a selection, but not the line ends, which have no ink', async () => {
		const { layer, run } = await setup()

		const wash = (element: Element) => getComputedStyle(element, '::selection').backgroundColor

		const clear = 'rgba(0, 0, 0, 0)'

		expect(wash(run('INVOICE'))).not.toBe(clear)

		expect(wash(present(layer.querySelector('br'), 'a line end'))).toBe(clear)
	})

	it('clears the region on a click on text that is selected, and on the space beside the page', async () => {
		const { container, run } = await setup({ highlights })

		const region = await screen.findByRole('button', { name: 'Line number' })

		const viewport = getSlot(container, 'pdf-viewer-viewport')

		for (const click of [
			() => userEvent.click(run('Total due on receipt')),
			() => userEvent.click(viewport, { position: { x: 3, y: 200 } }),
		]) {
			await userEvent.click(region)

			document.getSelection()?.selectAllChildren(run('Total due on receipt'))

			await click()

			expect(region).not.toHaveAttribute('aria-current')
		}
	})

	it('keeps the selected region when a drag selects text', async () => {
		const { layer, run } = await setup({ highlights })

		const region = await screen.findByRole('button', { name: 'Line number' })

		await userEvent.click(region)

		expect(region).toHaveAttribute('aria-current', 'true')

		run('Linehaul segment 1, lane 0 to 0').id = 'from'

		await press('#from', { x: 0.01, y: 0.5 })

		// The drag ends on the run where it started, so the browser sends a click to it.
		await commands.releasePointer('#from')

		expect(selected()).toContain('Linehaul')

		expect(region).toHaveAttribute('aria-current', 'true')

		// A press with no drag clears the text, and then the region. It also does so between runs.
		await userEvent.click(run('Total due on receipt'))

		expect(selected()).toBe('')

		expect(region).not.toHaveAttribute('aria-current')

		await userEvent.click(region)

		const { width, height } = layer.getBoundingClientRect()

		await userEvent.click(layer, { position: { x: width / 2, y: height * 0.98 } })

		expect(region).not.toHaveAttribute('aria-current')
	})
})
