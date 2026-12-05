import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PdfViewerThumbnailList } from '../../../components/pdf-viewer/pdf-viewer-thumbnail-list'
import { getSlot, present, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { fieldPhotos, Gallery, rowThumbnail, thumbnailRow } from '../helpers/lightbox'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { budget } from '../helpers/wall-clock'

/** One frame of the mark: whether it travels, and its box. */
type Sample = { traveling: boolean; box: DOMRect }

/** The mark in `root`, the ring of the current thumbnail. */
const mark = (root: ParentNode) => getSlot(root, 'mark')

/**
 * Samples the mark in `root` while `press` makes another thumbnail current,
 * until the mark stops.
 */
async function sampleTravel(root: ParentNode, press: () => Promise<unknown>) {
	const samples: Sample[] = []

	await sampleMotionFrames(
		() => {
			const current = root.querySelector<HTMLElement>('[data-slot="mark"]')

			if (current)
				samples.push({
					traveling: current.dataset.traveling !== undefined,
					box: current.getBoundingClientRect(),
				})

			return samples
		},
		(read) => read.some(({ traveling }) => traveling) && read.at(-1)?.traveling === false,
		// The Lightbox changes its current photo when the slide of the track lands.
		{ during: press, deadline: budget(3000) },
	)

	return samples
}

const pages = Array.from({ length: 6 }, (_, index) => ({
	key: index,
	pageNumber: index + 1,
	label: `Page ${index + 1}`,
	thumbnail: '',
}))

/** A rail of the width of the sidebar. A press on a tile makes its page current. */
function Rail() {
	const [page, setPage] = useState(1)

	return (
		<div style={{ display: 'flex', flexDirection: 'column', width: 240, height: 600 }}>
			<PdfViewerThumbnailList
				items={pages}
				loading={false}
				safePage={page}
				goToPage={setPage}
				scrollCurrentIntoView={null}
				defaultRatio={612 / 792}
			/>
		</div>
	)
}

/**
 * The ring of the current thumbnail is a `Mark` outside the image. It travels
 * to the next current thumbnail, and the box that scrolls the thumbnails does
 * not clip it.
 */
describe('the ring of the current thumbnail (real browser)', () => {
	it('travels down the PdfViewer rail, and the rail does not clip it on the first tile', async () => {
		const { container } = renderUI(<Rail />)

		await nextPaint()

		const ring = mark(container)

		const rail = getSlot(container, 'pdf-viewer-thumbnails')

		// The outline and its offset reach 4px outside the frame. The rail
		// scrolls, so it clips at its padding box.
		const width = Number.parseFloat(getComputedStyle(ring).outlineWidth)

		const offset = Number.parseFloat(getComputedStyle(ring).outlineOffset)

		expect(width + offset).toBe(4)

		expect(ring.getBoundingClientRect().top - 4).toBeGreaterThanOrEqual(
			rail.getBoundingClientRect().top,
		)

		const tiles = container.querySelectorAll<HTMLElement>('[data-slot="pdf-viewer-thumbnail"]')

		// A DOM click. A click of the browser pointer timed out here: Playwright
		// did not find the tile stable.
		const samples = await sampleTravel(container, async () => present(tiles[1], 'tile').click())

		const travel = samples.filter(({ traveling }) => traveling)

		expect(travel.length).toBeGreaterThan(1)

		// The mark moves down the rail, from the first tile to the second.
		const frame = present(tiles[1]?.querySelector('span'), 'frame').getBoundingClientRect()

		expect(travel[0]?.box.top).toBeLessThan(frame.top)

		expect(mark(container).getBoundingClientRect().top).toBeCloseTo(frame.top, 0)

		expect(container.querySelectorAll('[data-slot="mark"]')).toHaveLength(1)
	})

	it('travels along the Lightbox row, outside the clip of the image', async () => {
		renderUI(<Gallery photos={fieldPhotos(['teal', 'tomato', 'gold'])} thumbnails />)

		await userEvent.click(
			present(document.querySelectorAll('[data-slot="lightbox-trigger"]')[0], 'trigger'),
		)

		await expect.poll(() => document.querySelector('[data-slot="mark"]')).not.toBeNull()

		const row = thumbnailRow()

		// The ring is not in the box that clips the image, so it can leave the
		// thumbnail.
		expect(mark(row).parentElement).toBe(rowThumbnail(0))

		const samples = await sampleTravel(row, () => userEvent.click(rowThumbnail(2)))

		const travel = samples.filter(({ traveling }) => traveling)

		expect(travel.length).toBeGreaterThan(1)

		const target = rowThumbnail(2).getBoundingClientRect()

		expect(travel[0]?.box.left).toBeLessThan(target.left)

		expect(mark(row).parentElement).toBe(rowThumbnail(2))

		expect(mark(row).getBoundingClientRect().left).toBeCloseTo(target.left, 0)
	})
})
