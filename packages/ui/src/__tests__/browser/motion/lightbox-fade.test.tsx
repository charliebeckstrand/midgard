import { describe, expect, it } from 'vitest'
import { Lightbox, LightboxTrigger } from '../../../components/lightbox'
import { present, renderUI, screen } from '../../helpers'
import { fieldPhoto, viewerTweens } from '../helpers/lightbox'
import { holdTweens, waitForNoTween } from '../helpers/motion-frame'

/**
 * A `Lightbox` photo whose thumbnail the reader does not see. The photo has no
 * place to rise from, so it fades in at its place on the stage, from clear.
 *
 * Rides the real browser, with real Motion, because jsdom lays nothing out
 * and runs no tween.
 */

const photo = fieldPhoto('teal')

/** The photo in the center slot. */
const center = () => document.querySelector<HTMLElement>('[data-offset="0"] img')

describe('Lightbox fade from a thumbnail out of view (real browser)', () => {
	it('fades the photo in from clear', async () => {
		renderUI(
			<div className="h-[100px] overflow-auto">
				<div className="h-[300px]" />
				<Lightbox photos={[photo]}>
					<LightboxTrigger className="size-24" />
				</Lightbox>
			</div>,
		)

		// The scroller hides the thumbnail, so the click does not go through the pointer.
		const fade = await holdTweens(() => center()?.getAnimations() ?? [], 0, {
			during: async () => screen.getByRole('button', { name: photo.alt }).click(),
		})

		const image = present(center(), 'the photo')

		expect(getComputedStyle(image).opacity).toBe('0')

		for (const tween of fade) tween.play()

		await waitForNoTween(viewerTweens)

		expect(getComputedStyle(image).opacity).toBe('1')
	})
})
