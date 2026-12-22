import { describe, expect, it, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import type { LightboxProps } from '../../components/lightbox'
import { frames, getSlot, present, renderUI, screen } from '../helpers'
import { press } from './helpers/drag'
import {
	Gallery,
	centerAlt,
	fieldPhoto,
	fieldPhotos,
	liveCount,
	rowThumbnail,
	thumbnailRow,
	viewerTweens,
} from './helpers/lightbox'
import { holdTweens, waitForNoTween } from './helpers/motion-frame'

/**
 * A scrub of the row of thumbnails of a `Lightbox` with the mouse. A press that
 * travels along the row shows the photo of each thumbnail that the pointer
 * comes to, at once, and the row holds its scroll until the lift. The touch
 * half is in `coarse/lightbox-scrub.test.tsx`.
 *
 * Rides the real browser because the scrub reads the layout of the row, and a
 * real mouse sends the moves, the capture, and the click of the lift.
 */

const SELECTOR = '[data-slot="lightbox-controls"] [aria-current]'

/**
 * The tweens of Motion in the viewer: the raise and a slide. The scroll fades of
 * the row and the fades of the thumbnails are CSS animations and transitions,
 * so they do not count.
 */
const tweens = () =>
	viewerTweens().filter(
		(tween) => !(tween instanceof CSSAnimation || tween instanceof CSSTransition),
	)

/** Opens the viewer at the first photo, and waits for it to come to rest. */
const open = vi.defineHelper(
	async (colors: readonly string[], thumbnails: LightboxProps['thumbnails'] = true) => {
		const photos = fieldPhotos(colors)

		const view = renderUI(<Gallery photos={photos} thumbnails={thumbnails} />)

		await userEvent.click(screen.getByRole('button', { name: `${colors[0]} field` }))

		await expect.poll(() => document.querySelector(SELECTOR)).not.toBeNull()

		await waitForNoTween(tweens)

		await frames()

		return view
	},
)

/**
 * Moves the held mouse to a client point. The target is the stage, which covers
 * the viewer, so the move does not scroll the row to the point.
 */
async function hoverAt(x: number, y: number) {
	const stage = getSlot(document, 'lightbox-stage')

	const box = stage.getBoundingClientRect()

	await userEvent.hover(stage, { force: true, position: { x: x - box.left, y: y - box.top } })

	await frames()
}

/** Moves the held mouse over the center of the thumbnail at `index`. */
async function hoverThumbnail(index: number) {
	const box = rowThumbnail(index).getBoundingClientRect()

	await hoverAt(box.left + box.width / 2, box.top + box.height / 2)
}

describe('Lightbox thumbnail scrub (real browser)', () => {
	it('lets a slide go on when the scrub starts on the thumbnail of its photo', async () => {
		await open(['teal', 'tomato', 'gold'])

		const track = present(getSlot(document, 'lightbox-stage').firstElementChild, 'track')

		const slide = await holdTweens(() => track.getAnimations(), 0.5, {
			during: () => userEvent.keyboard('{ArrowRight}'),
		})

		await press(SELECTOR)

		const box = rowThumbnail(1).getBoundingClientRect()

		await hoverAt(box.left + box.width / 2 + 12, box.top + box.height / 2)

		// The scrub started, and the slide still holds the first photo in the center.
		expect(document.querySelector('style[data-drag-cursor]')).not.toBeNull()

		expect(centerAlt()).toBe('teal field')

		await commands.releasePointer()

		for (const tween of slide) tween.play()

		await waitForNoTween(tweens)

		expect(centerAlt()).toBe('tomato field')
	})

	it('shows the photo of each thumbnail that a held mouse comes to, at once', async () => {
		await open(['teal', 'tomato', 'gold', 'navy', 'plum'])

		// A finger scrubs the row along the line, and does not pan it (`hannou.drag.horizontal`).
		expect(getComputedStyle(thumbnailRow()).touchAction).toBe('pan-y pinch-zoom')

		await press(SELECTOR)

		await hoverThumbnail(2)

		expect(centerAlt()).toBe('gold field')

		expect(rowThumbnail(2)).toHaveAttribute('aria-current', 'true')

		// The photo changes with no slide.
		expect(tweens()).toEqual([])

		// The page holds the cursor of a thumbnail while the pointer scrubs.
		expect(document.querySelector('style[data-drag-cursor]')?.textContent).toContain('pointer')

		await hoverThumbnail(3)

		expect(centerAlt()).toBe('navy field')

		await hoverThumbnail(1)

		expect(centerAlt()).toBe('tomato field')

		expect(liveCount()).toBe('2 of 5')

		// The lift is not the click of a thumbnail, so the photo stays.
		await commands.releasePointer()

		await waitForNoTween(tweens)

		expect(centerAlt()).toBe('tomato field')

		expect(document.querySelector('style[data-drag-cursor]')).toBeNull()
	})

	it.each([
		['Escape', () => userEvent.keyboard('{Escape}')],
		[
			'a context menu',
			async () => {
				window.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
			},
		],
	])(
		'ends a scrub on %s at the photo that it showed last, and keeps the lightbox open',
		async (_name, cancel) => {
			await open(['teal', 'tomato', 'gold', 'navy', 'plum'])

			await press(SELECTOR)

			await hoverThumbnail(2)

			expect(centerAlt()).toBe('gold field')

			await cancel()

			await frames()

			expect(screen.getByRole('dialog')).toBeInTheDocument()

			expect(document.querySelector('style[data-drag-cursor]')).toBeNull()

			// The scrub ended, so the held mouse shows no other photo.
			await hoverThumbnail(3)

			expect(centerAlt()).toBe('gold field')

			await commands.releasePointer()
		},
	)

	// A row that leaves the page during a scrub gives Escape back to the page.
	it('releases its claim of Escape when it unmounts during a scrub', async () => {
		const { unmount } = await open(['teal', 'tomato', 'gold'])

		await press(SELECTOR)

		await hoverThumbnail(2)

		unmount()

		const keydown = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })

		expect(window.dispatchEvent(keydown)).toBe(true)

		await commands.releasePointer()
	})

	it('holds the scroll of the row during the scrub, and centers the current thumbnail at the lift', async () => {
		await open(Array.from({ length: 16 }, (_, index) => `hsl(${index * 22} 60% 50%)`))

		const row = thumbnailRow()

		expect(row.scrollWidth).toBeGreaterThan(row.clientWidth)

		expect(row.scrollLeft).toBe(0)

		const box = row.getBoundingClientRect()

		// The pointer goes to the end of the row, and then below it.
		const x = box.right - 2

		const centers = [...row.children].map((child) => {
			const rect = child.getBoundingClientRect()

			return Math.abs(rect.left + rect.width / 2 - x)
		})

		const end = centers.indexOf(Math.min(...centers))

		expect(end).toBeGreaterThan(0)

		await press(SELECTOR)

		// A mouse has no implicit capture, so the scrub starts on the row.
		await hoverThumbnail(1)

		await hoverAt(x, box.bottom + 24)

		expect(rowThumbnail(end)).toHaveAttribute('aria-current', 'true')

		await frames(4)

		expect(row.scrollLeft).toBe(0)

		await commands.releasePointer()

		await expect.poll(() => row.scrollLeft).toBeGreaterThan(0)

		await waitForNoTween(tweens)

		// The row scrolls with its own `scroll-behavior`, so the poll reads it at rest.
		await expect
			.poll(() => {
				const thumbnail = rowThumbnail(end).getBoundingClientRect()

				return Math.abs(thumbnail.left + thumbnail.width / 2 - (box.left + box.width / 2))
			})
			.toBeLessThan(1)
	})

	it('shows the thumbnail under the pointer after the row scrolls during the scrub', async () => {
		await open(Array.from({ length: 16 }, (_, index) => `hsl(${index * 22} 60% 50%)`))

		const row = thumbnailRow()

		await press(SELECTOR)

		await hoverThumbnail(1)

		// A wheel, or the scroll of the last scrub that still runs, moves the row.
		row.scrollTo({ left: row.scrollWidth, behavior: 'instant' })

		await frames()

		const box = row.getBoundingClientRect()

		const under = [...row.children].findIndex((child) => {
			const rect = child.getBoundingClientRect()

			return rect.left <= box.left + box.width / 2 && box.left + box.width / 2 < rect.right
		})

		expect(under).toBeGreaterThan(1)

		await hoverThumbnail(under)

		expect(rowThumbnail(under)).toHaveAttribute('aria-current', 'true')

		await commands.releasePointer()
	})

	it('keeps the row in place when the scrub shows a photo of another height', async () => {
		const photos = [
			fieldPhoto('teal', { width: 1500, height: 1000 }),
			fieldPhoto('tomato', { width: 800, height: 1600 }),
			fieldPhoto('gold', { width: 1600, height: 600 }),
		]

		renderUI(<Gallery photos={photos} thumbnails />)

		await userEvent.click(screen.getByRole('button', { name: 'teal field' }))

		await expect.poll(() => document.querySelector(SELECTOR)).not.toBeNull()

		await waitForNoTween(tweens)

		const top = thumbnailRow().getBoundingClientRect().top

		const photo = () =>
			present(document.querySelector('[data-offset="0"] img'), 'photo').getBoundingClientRect()

		await press(SELECTOR)

		await hoverThumbnail(1)

		expect(centerAlt()).toBe('tomato field')

		expect(thumbnailRow().getBoundingClientRect().top).toBe(top)

		// The tall photo ends above the row.
		expect(photo().bottom).toBeLessThanOrEqual(top)

		await hoverThumbnail(2)

		expect(centerAlt()).toBe('gold field')

		expect(thumbnailRow().getBoundingClientRect().top).toBe(top)

		await commands.releasePointer()
	})

	it('keeps the photo when `scrub` of `thumbnails` is false', async () => {
		await open(['teal', 'tomato', 'gold'], { scrub: false })

		expect(getComputedStyle(thumbnailRow()).touchAction).toBe('auto')

		await press(SELECTOR)

		await hoverThumbnail(2)

		expect(centerAlt()).toBe('teal field')

		await commands.releasePointer()

		await waitForNoTween(tweens)

		expect(centerAlt()).toBe('teal field')
	})
})
