import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { ZOOM_KEY_STEP, parseMatrix } from '../../../components/lightbox/lightbox-utilities'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { Gallery, fieldPhoto, viewerTweens } from '../helpers/lightbox'
import { holdTweens, waitForNoTween } from '../helpers/motion-frame'

/**
 * A pinch that starts while a zoom of a `Lightbox` photo runs. The zoom stops,
 * and the photo stays at the scale that it paints, as the start of the pinch.
 * The zoom writes the scale that it ends at on the photo, under its tween. Thus
 * a stop that does not write the painted scale shows the end of the zoom.
 *
 * Rides the real browser, with real Motion, because jsdom runs no tween.
 */

const photo = fieldPhoto('teal')

/** The scale that the photo paints now. */
function paintedScale(image: HTMLElement) {
	const [scale = 1] = parseMatrix(getComputedStyle(image).transform)

	return scale
}

/** Puts a finger on the stage, at `dx` px from its center. */
function touch(type: 'pointerdown' | 'pointerup', pointerId: number, dx: number) {
	const stage = getSlot(document, 'lightbox-stage')

	const box = stage.getBoundingClientRect()

	stage.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId,
			pointerType: 'touch',
			isPrimary: pointerId === 1,
			button: 0,
			buttons: type === 'pointerdown' ? 1 : 0,
			clientX: box.left + box.width / 2 + dx,
			clientY: box.top + box.height / 2,
		}),
	)
}

describe('Lightbox zoom held by a pinch (real browser)', () => {
	it('keeps the scale that the photo paints when a pinch stops the zoom', async () => {
		renderUI(<Gallery photos={[photo]} />)

		await userEvent.click(screen.getByRole('button', { name: photo.alt }))

		await waitForNoTween(viewerTweens)

		const image = present(document.querySelector<HTMLElement>('[data-offset="0"] img'), 'the photo')

		await holdTweens(() => image.getAnimations(), 0.5, {
			during: () => userEvent.keyboard('='),
		})

		const painted = paintedScale(image)

		// A dispatched pointer is not an active pointer of the browser, so a capture of it throws.
		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		expect(painted).toBeGreaterThan(1)

		expect(painted).toBeLessThan(ZOOM_KEY_STEP)

		touch('pointerdown', 1, -40)

		touch('pointerdown', 2, 40)

		expect(paintedScale(image)).toBeCloseTo(painted, 3)

		touch('pointerup', 2, 40)

		touch('pointerup', 1, -40)
	})
})
