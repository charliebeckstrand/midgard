import { describe, expect, it } from 'vitest'
import { PdfViewerThumbnailList } from '../../../components/pdf-viewer/pdf-viewer-thumbnail-list'
import { present, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The frame of a tile does not clip, so the ring of the current page can sit
 * outside it. A box with a ratio and no clip takes the height of its content
 * as its least height, so the frame keeps its box only through `min-h-0`.
 */
describe('PdfViewer thumbnail frame (real browser)', () => {
	it('keeps the box of a frame when its image is taller than the ratio of the frame', async () => {
		const tall = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="40"/>')}`

		const { container } = renderUI(
			<div style={{ display: 'flex', flexDirection: 'column', width: 240, height: 600 }}>
				<PdfViewerThumbnailList
					items={[{ key: 0, pageNumber: 1, label: 'Page 1', thumbnail: tall }]}
					loading={false}
					safePage={1}
					goToPage={() => {}}
					scrollCurrentIntoView={null}
					defaultRatio={612 / 792}
				/>
			</div>,
		)

		const image = present<HTMLImageElement>(container.querySelector('img'), 'image')

		await expect.poll(() => image.complete && image.naturalHeight > 0).toBe(true)

		const frame = present(image.parentElement, 'frame').getBoundingClientRect()

		expect(frame.height).toBeNear((frame.width * 792) / 612, HALF_PIXEL)
	})
})
