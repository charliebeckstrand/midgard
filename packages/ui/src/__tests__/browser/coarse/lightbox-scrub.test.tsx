import { describe, expect, it } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { renderUI, screen } from '../../helpers'
import { centerAlt, fieldPhotos, Gallery, rowThumbnail, thumbnailRow } from '../helpers/lightbox'

/**
 * A scrub of the row of thumbnails of a `Lightbox` with a finger. The row takes
 * each touch, so the browser does not pan the row and cancel the pointer, and
 * the scrub follows the finger past the thumbnails that do not fit. The mouse
 * half is in `browser/lightbox-scrub.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input
 * pipeline of the browser reads `touch-action` and can start a pan.
 */

const ROW = '[data-slot="lightbox-controls"] div:has(> button > img)'

describe('Lightbox thumbnail scrub with a finger (real browser)', () => {
	it('shows the photo of each thumbnail that the finger comes to, and does not pan the row', async () => {
		const photos = fieldPhotos(
			Array.from({ length: 16 }, (_, index) => `hsl(${index * 22} 60% 50%)`),
		)

		renderUI(<Gallery photos={photos} thumbnails />)

		await userEvent.click(screen.getByRole('button', { name: photos[0]?.alt }))

		await expect.poll(() => document.querySelector(ROW)).not.toBeNull()

		const row = thumbnailRow()

		// The row scrolls, so a finger that moves along it would pan it.
		expect(row.scrollWidth).toBeGreaterThan(row.clientWidth)

		const box = row.getBoundingClientRect()

		const first = rowThumbnail(0).getBoundingClientRect()

		const third = rowThumbnail(2).getBoundingClientRect()

		const along = (rect: DOMRect) => (rect.left + rect.width / 2 - box.left) / box.width

		// The finger moves from the first thumbnail to the third, then to the end of the row.
		const from = { x: along(first), y: 0.5 }

		const steps = [0.25, 0.5, 0.75, 1].map((t) => ({
			x: from.x + (along(third) - from.x) * t,
			y: 0.5,
		}))

		await commands.swipeTouch(ROW, from, steps)

		await expect.poll(centerAlt).toBe(photos[2]?.alt)

		const end = [...row.children].findLastIndex(
			(child) => child.getBoundingClientRect().left < box.right - 4,
		)

		await commands.swipeTouch(ROW, from, [
			{ x: 0.5, y: 0.5 },
			{ x: (box.right - 4 - box.left) / box.width, y: 0.5 },
		])

		await expect.poll(centerAlt).toBe(photos[end]?.alt)
	})
})
