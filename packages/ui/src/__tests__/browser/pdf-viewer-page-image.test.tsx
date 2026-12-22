import { Activity } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PdfViewer } from '../../components/pdf-viewer'
import { PdfViewerPageImage } from '../../components/pdf-viewer/pdf-viewer-page-image'
import { getSlot, renderUI, waitFor } from '../helpers'
import { attach } from '../helpers/attach'
import { hydrate } from '../helpers/hydrate'
import { pageImage, whitePage } from './helpers/pdf-viewer'

describe('pdf viewer page image (real browser)', () => {
	// The panel renders the same element on the reveal, so the canvas attaches with the bitmap
	// that the cache closed while the panel was hidden.
	it('mounts an empty canvas when a hidden panel shows again with a closed bitmap', async () => {
		const bitmap = await createImageBitmap(new ImageData(20, 30))

		const image = (
			<PdfViewerPageImage page={{ id: 1, src: '', width: 20, height: 30, bitmap }} alt="Page 1" />
		)

		const panel = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{image}</Activity>

		const { container, rerender } = renderUI(panel('visible'))

		const canvas = getSlot<HTMLCanvasElement>(container, 'pdf-viewer-page-image')

		expect([canvas.width, canvas.height]).toEqual([20, 30])

		rerender(panel('hidden'))

		bitmap.close()

		rerender(panel('visible'))

		expect(getSlot(container, 'pdf-viewer-page-image')).toBe(canvas)

		expect([canvas.width, canvas.height]).toEqual([0, 0])
	})

	// The `load` event fires before React listens, and React does not play it again.
	it('shows a page whose image loaded before hydration', async ({ signal }) => {
		const viewer = <PdfViewer pages={[{ src: whitePage() }]} />

		const container = attach(document.createElement('div'))

		container.innerHTML = renderToString(viewer)

		const image = (await pageImage(container)) as HTMLImageElement

		await waitFor(() => expect(image.complete && image.naturalWidth > 0).toBe(true))

		expect(getComputedStyle(image).visibility).toBe('hidden')

		signal.throwIfAborted()

		hydrate(container, viewer)

		expect(getComputedStyle(image).visibility).toBe('visible')
	})
})
