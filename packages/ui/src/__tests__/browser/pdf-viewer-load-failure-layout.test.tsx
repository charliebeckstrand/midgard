import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PdfViewer } from '../../components/pdf-viewer'
import {
	ensureDocumentLoad,
	resetDocumentCache,
} from '../../components/pdf-viewer/pdf-viewer-document-cache'
import { PdfFetchError } from '../../components/pdf-viewer/pdf-viewer-load-error'
import { act, deferred, getSlot, renderUI, screen } from '../helpers'

/** The boxes that a change from the loading viewer to the failure must not move. */
function boxes(container: HTMLElement) {
	const box = (element: Element) => {
		const { x, y, width, height } = element.getBoundingClientRect()

		return { x, y, width, height }
	}

	return {
		toolbar: box(screen.getByRole('toolbar', { name: 'PDF controls' })),
		sidebar: box(getSlot(container, 'pdf-viewer-sidebar')),
		pane: box(getSlot(container, 'pdf-viewer-pane')),
		frame: box(getSlot(container, 'pdf-viewer-page-frame')),
	}
}

/**
 * A load that fails keeps the layout of the loading viewer. Before, the failure removed the
 * toolbar, the rail, and the frame of the page, and the pane shrank to the height of a line.
 */
describe('pdf viewer load failure (real browser)', () => {
	beforeEach(() => {
		resetDocumentCache()
	})

	afterEach(() => {
		resetDocumentCache()
	})

	it('moves no box from the loading viewer to the failure', async () => {
		const load = deferred()

		ensureDocumentLoad('/missing.pdf', () => load.promise)

		const { container } = renderUI(
			<div style={{ width: 1200, height: 800, display: 'flex', flexDirection: 'column' }}>
				<PdfViewer src="/missing.pdf" thumbnails="rail" aria-label="Document" />
			</div>,
		)

		const loading = boxes(container)

		await act(async () => {
			load.reject(new PdfFetchError(404))

			await load.promise.catch(() => {})
		})

		expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this PDF")

		expect(boxes(container)).toEqual(loading)

		// The failure fills the frame of the page.
		const failure = getSlot(container, 'pdf-viewer-load-failure').getBoundingClientRect()

		expect(failure.width).toBeCloseTo(loading.frame.width, 0)

		expect(failure.height).toBeCloseTo(loading.frame.height, 0)
	})
})
