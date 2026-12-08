import { describe, expect, it } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { frames, renderUI, screen } from '../../helpers'
import { Gallery, centerAlt, fieldPhotos, rowThumbnail, thumbnailRow } from '../helpers/lightbox'

/**
 * A scrub of the row of thumbnails of a `Lightbox` with a finger. The row keeps
 * only the pans across the line (`hannou.drag.horizontal`), so the browser does
 * not pan the row and cancel the pointer, and the scrub follows the finger past
 * the thumbnails that do not fit. A swipe across the row scrubs nothing. The
 * mouse half is in `browser/lightbox-scrub.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input
 * pipeline of the browser reads `touch-action` and can start a pan.
 */

const ROW = '[data-slot="lightbox-controls"] div:has(> button img)'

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

	it('shows no other photo on a swipe across the row', async () => {
		const photos = fieldPhotos(
			Array.from({ length: 16 }, (_, index) => `hsl(${index * 22} 60% 50%)`),
		)

		renderUI(<Gallery photos={photos} thumbnails />)

		await userEvent.click(screen.getByRole('button', { name: photos[0]?.alt }))

		await expect.poll(() => document.querySelector(ROW)).not.toBeNull()

		const row = thumbnailRow()

		const box = row.getBoundingClientRect()

		const along = (index: number) => {
			const rect = rowThumbnail(index).getBoundingClientRect()

			return (rect.left + rect.width / 2 - box.left) / box.width
		}

		// The finger moves up from the first thumbnail, and drifts to the second.
		const from = { x: along(0), y: 0.5 }

		await commands.swipeTouch(ROW, from, [
			{ x: from.x, y: 0 },
			{ x: (from.x + along(1)) / 2, y: -1 },
			{ x: along(1), y: -2 },
			{ x: along(1), y: -3 },
		])

		await frames()

		expect(centerAlt()).toBe(photos[0]?.alt)
	})

	// The row scrolls along the line, so it is a scroll container, and the pan of
	// the overlay (`touch-none`) does not reach it. A swipe across the row must not
	// chain to the page under the modal viewer.
	it('scrolls nothing under the viewer on a swipe across a row that scrolls', async () => {
		const photos = fieldPhotos(
			Array.from({ length: 16 }, (_, index) => `hsl(${index * 22} 60% 50%)`),
		)

		renderUI(
			<div className="h-[3000px]">
				<Gallery photos={photos} thumbnails />
			</div>,
		)

		await userEvent.click(screen.getByRole('button', { name: photos[0]?.alt }))

		await expect.poll(() => document.querySelector(ROW)).not.toBeNull()

		const row = thumbnailRow()

		expect(row.scrollWidth).toBeGreaterThan(row.clientWidth)

		const page = document.scrollingElement as Element

		const before = { top: page.scrollTop, row: row.scrollTop }

		for (const path of [
			[-1, -3, -5, -7],
			[2, 4, 6, 8],
		]) {
			await commands.swipeTouch(
				ROW,
				{ x: 0.2, y: 0.5 },
				path.map((y) => ({ x: 0.2, y })),
			)
		}

		await frames()

		expect({ top: page.scrollTop, row: row.scrollTop }).toEqual(before)

		expect(window.visualViewport?.offsetTop ?? 0).toBe(0)
	})
})
