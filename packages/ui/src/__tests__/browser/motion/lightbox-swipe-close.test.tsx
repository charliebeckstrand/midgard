import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { Gallery, fieldPhoto, viewerTweens } from '../helpers/lightbox'
import { waitForNoTween } from '../helpers/motion-frame'

/**
 * A swipe that closes a `Lightbox`. The photo goes back to its thumbnail from
 * where the finger left it, over the controls. The restore of a swipe that does
 * not close must not start, because it lights the controls again.
 *
 * Rides the real browser, with real Motion, because the instant Motion mock
 * removes the viewer in the commit that closes it.
 */

const photo = fieldPhoto('teal')

/** Sends a touch to the stage, at `dy` px below the point of the press. */
function touch(type: 'pointerdown' | 'pointermove' | 'pointerup', dy: number) {
	getSlot(document, 'lightbox-stage').dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId: 1,
			pointerType: 'touch',
			isPrimary: true,
			buttons: type === 'pointerup' ? 0 : 1,
			clientX: 200,
			clientY: 200 + dy,
		}),
	)
}

describe('Lightbox closed by a swipe (real browser)', () => {
	it('returns the photo from where the finger left it, over dim controls', async () => {
		renderUI(<Gallery photos={[photo]} />)

		await userEvent.click(screen.getByRole('button', { name: photo.alt }))

		await waitForNoTween(viewerTweens)

		const stage = getSlot(document, 'lightbox-stage')

		// A dispatched pointer is not an active pointer of the browser, so a capture of it throws.
		vi.spyOn(stage, 'setPointerCapture').mockImplementation(() => {})

		const controls = present(getSlot(document, 'lightbox-controls').parentElement, 'controls layer')

		touch('pointerdown', 0)

		touch('pointermove', 200)

		const dimmed = controls.style.opacity

		expect(Number(dimmed)).toBeLessThan(1)

		touch('pointerup', 200)

		await expect.poll(() => viewerTweens().length).toBeGreaterThan(0)

		expect(stage).toHaveAttribute('data-raised')

		expect(controls.getAnimations()).toEqual([])

		expect(controls.style.opacity).toBe(dimmed)

		await expect.poll(() => document.querySelector('[data-slot="lightbox"]')).toBeNull()
	})
})
