import { describe, expect, it, vi } from 'vitest'
import { makeInvoicePdf } from '../../__benchmarks__/browser/pdf-fixtures'
import { PdfViewer } from '../../components/pdf-viewer'
import { MAX_RASTER_PIXELS } from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { PDF_VIEWER_THUMBNAIL_WIDTH } from '../../components/pdf-viewer/pdf-viewer-rail'
import { getSlot, present, renderUI, waitFor } from '../helpers'
import { pageImage, servePdfFor } from './helpers/pdf-viewer'
import { budget } from './helpers/wall-clock'

/** Renders a viewer of `bytes` with its thumbnail rail open. */
function renderViewer(bytes: Uint8Array) {
	return renderUI(
		<div style={{ width: 400, height: 500 }}>
			<PdfViewer
				src={servePdfFor(bytes)}
				thumbnails="rail"
				fit="width"
				className="h-full"
				aria-label="Invoice"
			/>
		</div>,
	)
}

/** Waits for the raster of the first thumbnail, and gives its width in device pixels. */
function thumbnailWidth(container: HTMLElement) {
	return waitFor(
		() => {
			const image = present<HTMLImageElement>(
				getSlot(container, 'pdf-viewer-thumbnail').querySelector('img'),
				'the image of the first thumbnail',
			)

			expect(image.complete && image.naturalWidth > 0).toBe(true)

			return image.naturalWidth
		},
		{ timeout: budget(10_000) },
	)
}

/**
 * A render draws each CSS pixel as up to 2 device pixels. A denser screen gets the 2x raster,
 * and the browser scales it. A thumbnail is the width of the widest rail, less its padding, at that density, and
 * not the size of the page. A full raster holds no more than `MAX_RASTER_PIXELS`, so a large
 * page renders smaller than its slot.
 */
describe('pdf viewer raster scale (real browser)', () => {
	it('renders a page and its thumbnail at 2x on a 3x screen', async () => {
		vi.stubGlobal('devicePixelRatio', 3)

		const { container } = renderViewer(makeInvoicePdf(1))

		const page = (await pageImage(container)) as HTMLCanvasElement

		expect(page.width).toBe(612 * 2)

		expect(await thumbnailWidth(container)).toBe(PDF_VIEWER_THUMBNAIL_WIDTH * 2)
	})

	it('renders a thumbnail at the width of the widest rail less its padding, not of the page', async () => {
		vi.stubGlobal('devicePixelRatio', 1)

		const { container } = renderViewer(makeInvoicePdf(1))

		expect(await thumbnailWidth(container)).toBe(PDF_VIEWER_THUMBNAIL_WIDTH)
	})

	it('renders a large page under the pixel cap, at the scale that the cap permits', async () => {
		vi.stubGlobal('devicePixelRatio', 1)

		const size = 2000

		const { container } = renderViewer(makeInvoicePdf(1, { width: size, height: size }))

		const page = (await pageImage(container)) as HTMLCanvasElement

		expect(page.width * page.height).toBeLessThanOrEqual(MAX_RASTER_PIXELS)

		expect(page.width).toBe(Math.floor(Math.sqrt(MAX_RASTER_PIXELS)))
	})
})
