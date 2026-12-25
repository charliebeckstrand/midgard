import { describe, expect, it, onTestFinished } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { makeInvoicePdf } from '../../__benchmarks__/browser/pdf-fixtures'
import type { PdfViewerHighlight } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { getSlot, present, renderUI, screen, waitFor } from '../helpers'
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

/** The box of the text of a run, without its padding. */
function textBox(run: Element) {
	const range = document.createRange()

	range.selectNodeContents(run)

	return range.getBoundingClientRect()
}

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

			const title = run('INVOICE')

			const { x, y } = textBox(title)

			// The run without its padding is the box of its text, at the same place.
			Object.assign(title.style, { padding: '', margin: '', transformOrigin: '' })

			const bare = textBox(title)

			expect(Math.hypot(bare.x - x, bare.y - y)).toBeLessThan(0.1)

			const box = title.getBoundingClientRect()

			const point = Math.min(page.width, page.height) / PAGE_WIDTH

			const near = (value: number, target: number) =>
				expect(Math.abs(value / point - target)).toBeLessThanOrEqual(INK_TOLERANCE)

			near(box.left - page.left, expected.left)

			near(box.top - page.top, expected.top)

			near(box.width, expected.width)

			near(box.height, expected.height)
		},
	)

	it.each([0, 90] as const)(
		'gives the space of a page turned by %i to the runs, up to its edges, and none to a hole',
		async (rotate) => {
			const { layer } = await setup({ rotate })

			const { x, y, width, height } = layer.getBoundingClientRect()

			const missed: string[] = []

			let points = 0

			for (let across = 0.01; across < 1; across += 0.02) {
				for (let down = 0.01; down < 1; down += 0.02) {
					const hit = document.elementFromPoint(x + across * width, y + down * height)

					points++

					if (hit?.tagName !== 'SPAN' || hit.textContent?.trim() === '')
						missed.push(`${across.toFixed(2)}, ${down.toFixed(2)}`)
				}
			}

			// Lines of unequal width leave a few small holes, which take no selection.
			expect(missed.length / points).toBeLessThan(0.01)

			expect(getComputedStyle(present(layer.firstElementChild, 'the runs')).userSelect).toBe('none')
		},
	)

	it('holds a selection on the text near the pointer, over the space between the runs', async () => {
		const { container, layer, run } = await setup()

		run('Linehaul segment 1, lane 0 to 0').id = 'from'

		await press('#from', { x: 0.01, y: 0.5 })

		const from = textBox(run('Linehaul segment 1, lane 0 to 0'))

		const page = layer.getBoundingClientRect()

		// The gap after the text, on its line.
		await userEvent.hover(layer, {
			force: true,
			position: { x: from.right - page.left + 4, y: from.top - page.top + from.height / 2 },
		})

		await waitFor(() => expect(selected().trim()).toBe('Linehaul segment 1, lane 0 to 0'))

		// The space beside the page.
		await userEvent.hover(run('Linehaul segment 3, lane 62 to 34'))

		await waitFor(() => expect(selected()).toContain('Linehaul segment 2, lane 31 to 17'))

		await userEvent.hover(getSlot(container, 'pdf-viewer-viewport'), {
			force: true,
			position: { x: 3, y: 200 },
		})

		expect(selected()).toContain('Linehaul segment 2, lane 31 to 17')

		expect(selected()).not.toContain('INVOICE')

		await commands.releasePointer()

		expect(selected()).toContain('Linehaul segment 2, lane 31 to 17')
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
