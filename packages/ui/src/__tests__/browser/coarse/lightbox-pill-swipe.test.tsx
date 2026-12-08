import { describe, expect, it } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { frames, renderUI, screen } from '../../helpers'
import { Gallery, centerAlt, fieldPhotos } from '../helpers/lightbox'

/**
 * A swipe of a finger on the pill of the step buttons of a `Lightbox`. The pill
 * keeps only the pans across the line (`hannou.drag.horizontal`), and its press
 * moves the photos only when `createAxisGate` gives a drag along the line. A swipe
 * along the pill thus steps, and a swipe across it steps nothing. The mouse and
 * the jsdom halves are in `components/lightbox.test.tsx`.
 *
 * Rides the coarse instance because only a real touch through the input
 * pipeline of the browser reads `touch-action`, and can cancel the pointer.
 */

const PILL = '[data-slot="lightbox-controls"] div:has(> button[aria-label="Next photo"])'

/**
 * Opens the viewer at the first of four photos, and gives their alt texts. Under
 * reduced motion, a step lands at once, so a test reads the photo of a step at once.
 */
async function open() {
	const photos = fieldPhotos(['red', 'green', 'blue', 'gold'])

	renderUI(<Gallery photos={photos} reduced />)

	await userEvent.click(screen.getByRole('button', { name: photos[0]?.alt }))

	await expect.poll(() => document.querySelector(PILL)).not.toBeNull()

	await frames()

	return photos.map((photo) => photo.alt)
}

describe('Lightbox pill swipe with a finger (real browser)', () => {
	it('steps to the next photo on a swipe along the pill', async () => {
		const alts = await open()

		await commands.swipeTouch(PILL, { x: 0.9, y: 0.5 }, [
			{ x: 0.7, y: 0.5 },
			{ x: 0.3, y: 0.5 },
			{ x: -1, y: 0.5 },
			{ x: -2, y: 0.5 },
		])

		await frames()

		expect(centerAlt()).toBe(alts[1])
	})

	it('steps nothing on a swipe across the pill', async () => {
		const alts = await open()

		// The finger moves up, and drifts toward the inline start.
		await commands.swipeTouch(PILL, { x: 0.9, y: 0.5 }, [
			{ x: 0.85, y: -0.5 },
			{ x: 0.7, y: -2 },
			{ x: 0.3, y: -4 },
			{ x: -1, y: -6 },
		])

		await frames()

		expect(centerAlt()).toBe(alts[0])
	})
})
