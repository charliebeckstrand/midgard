import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { getSlot, present, renderUI } from '../../helpers'
import { Gallery, fieldPhotos, rowThumbnail, thumbnailRow } from '../helpers/lightbox'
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

/**
 * The ring of the current thumbnail is a `Mark` outside the box that clips the
 * image. It travels to the next current thumbnail.
 */
describe('Lightbox thumbnail mark (real browser)', () => {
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
