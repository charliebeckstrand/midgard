import { describe, expect, it } from 'vitest'
import { makeInvoicePdf } from '../../__benchmarks__/browser/pdf-fixtures'
import { PdfViewer } from '../../components/pdf-viewer'
import { getSlot, renderUI } from '../helpers'
import { pageImage, servePdfFor } from './helpers/pdf-viewer'

/** The height of the content box of the pane over its width. US Letter is 8.5 in by 11 in. */
const LETTER_RATIO = 11 / 8.5

/** The content box of the pane, without its padding. */
function contentBox(pane: HTMLElement) {
	const style = getComputedStyle(pane)

	const box = pane.getBoundingClientRect()

	return {
		width: box.width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight),
		height:
			box.height - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom),
	}
}

/**
 * Under `fit="width"` the viewer fills the height of its host. A host with no height gave the
 * viewer none, so the pane was as tall as its padding and the viewer showed its toolbar and a
 * strip. The pane now keeps the ratio of the page, which gives the height only where the host
 * gives none.
 */
describe('pdf viewer height under fit="width" (real browser)', () => {
	it('takes the height of the page ratio in a host with no height', async () => {
		const src = servePdfFor(makeInvoicePdf(1))

		const { container } = renderUI(
			<div style={{ width: 600 }}>
				<PdfViewer src={src} fit="width" aria-label="Invoice" />
			</div>,
		)

		await pageImage(container)

		const { width, height } = contentBox(getSlot(container, 'pdf-viewer-pane'))

		expect(height).toBeCloseTo(width * LETTER_RATIO, 0)
	})

	it('fills a host with a height, and the page ratio does not change it', async () => {
		const src = servePdfFor(makeInvoicePdf(1))

		const { container } = renderUI(
			<div style={{ width: 600, height: 300 }}>
				<PdfViewer src={src} fit="width" aria-label="Invoice" />
			</div>,
		)

		await pageImage(container)

		const root = getSlot(container, 'pdf-viewer').getBoundingClientRect()

		expect(root.height).toBeCloseTo(300, 0)

		// The root clips its content, so the pane must end inside it.
		expect(
			getSlot(container, 'pdf-viewer-pane').getBoundingClientRect().bottom,
		).toBeLessThanOrEqual(root.bottom)
	})
	// The ratio gives the viewer a content height, and a flex item does not shrink below its
	// content. The TSDoc of `fit` tells a consumer to give such an item `min-h-0`, and the same
	// holds for a grid item.
	it('fills a flex track whose item has min-h-0', async () => {
		const src = servePdfFor(makeInvoicePdf(1))

		const { container } = renderUI(
			<div style={{ display: 'flex', flexDirection: 'column', width: 900, height: 500 }}>
				<div style={{ height: 64 }} />
				<div style={{ flex: 1, minHeight: 0 }}>
					<PdfViewer src={src} fit="width" aria-label="Invoice" />
				</div>
			</div>,
		)

		await pageImage(container)

		expect(getSlot(container, 'pdf-viewer').getBoundingClientRect().height).toBeCloseTo(436, 0)
	})
	it('fills a grid track whose item has min-h-0', async () => {
		const src = servePdfFor(makeInvoicePdf(1))

		const { container } = renderUI(
			<div style={{ display: 'grid', gridTemplateRows: 'auto 1fr', width: 900, height: 500 }}>
				<div style={{ height: 64 }} />
				<div style={{ minHeight: 0 }}>
					<PdfViewer src={src} fit="width" aria-label="Invoice" />
				</div>
			</div>,
		)

		await pageImage(container)

		expect(getSlot(container, 'pdf-viewer').getBoundingClientRect().height).toBeCloseTo(436, 0)
	})
})
