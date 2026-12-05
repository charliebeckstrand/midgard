import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { getSlot, present, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { fieldPhotos, Gallery, rowThumbnail, thumbnailRow } from '../helpers/lightbox'

/** Opens the viewer of the first photo, with its row of thumbnails. */
async function open() {
	renderUI(<Gallery photos={fieldPhotos(['white', 'teal', 'gold'])} thumbnails />)

	await userEvent.click(
		present(document.querySelectorAll('[data-slot="lightbox-trigger"]')[0], 'trigger'),
	)

	await expect.poll(() => document.querySelector('[data-slot="mark"]')).not.toBeNull()
}

/**
 * The ring of the current thumbnail is apart from the image, so a light
 * thumbnail does not merge into the ring. The focus ring is inside the image,
 * so it does not sit under the ring of the current thumbnail.
 */
describe('Lightbox thumbnail ring (real browser)', () => {
	it('keeps the same space on each side of the ring, and holds the ring in the row', async () => {
		await open()

		const row = thumbnailRow()
		const ring = getComputedStyle(getSlot(row, 'mark'))
		const gap = Number.parseFloat(ring.outlineOffset)
		const reach = gap + Number.parseFloat(ring.outlineWidth)

		expect(gap).toBeGreaterThan(0)

		const first = rowThumbnail(0).getBoundingClientRect()
		const next = rowThumbnail(1).getBoundingClientRect()
		const box = row.getBoundingClientRect()

		// The row clips its overflow, so its padding holds the ring.
		expect(first.left - reach).toBeGreaterThanOrEqual(box.left)

		expect(first.top - reach).toBeGreaterThanOrEqual(box.top)

		expect(first.bottom + reach).toBeLessThanOrEqual(box.bottom)

		// The space between the ring and the next thumbnail is equal to the gap
		// between the ring and its own thumbnail.
		expect(next.left - (first.right + reach)).toBeNear(gap, HALF_PIXEL)
	})

	it('shows the focus of the current thumbnail inside its image', async () => {
		await open()

		const current = rowThumbnail(0)

		for (let tab = 0; tab < 10 && document.activeElement !== current; tab++) {
			await userEvent.keyboard('{Tab}')
		}

		expect(document.activeElement).toBe(current)

		expect(current.matches(':focus-visible')).toBe(true)

		expect(getComputedStyle(current).outlineStyle).toBe('none')

		expect(getComputedStyle(current, '::after').boxShadow).toContain('inset')
	})
})
