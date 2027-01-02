import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { renderUI, screen } from '../../helpers'
import { Gallery, fieldPhotos, viewerTweens } from '../helpers/lightbox'
import { holdTweens, waitForNoTween } from '../helpers/motion-frame'

/**
 * `onOpenComplete` and `onCloseComplete` of a `Lightbox`: each reports after
 * the motion, and not at the press. Rides the real browser, because jsdom
 * runs no tween.
 */

const photos = fieldPhotos(['teal', 'tomato'])

const thumbnail = (index: number) => screen.getByRole('button', { name: photos[index]?.alt ?? '' })

const hold = (during: () => Promise<unknown>) => holdTweens(viewerTweens, 0.5, { during })

const play = (tweens: readonly Animation[]) => {
	for (const tween of tweens) tween.play()
}

describe('Lightbox complete callbacks (real browser)', () => {
	afterEach(async () => {
		await waitForNoTween(viewerTweens)
	})

	it.for([{ reduced: false }, { reduced: true }])(
		'reports the open and the close after the motion, with reduced motion $reduced',
		async ({ reduced }) => {
			const onOpenComplete = vi.fn()

			const onCloseComplete = vi.fn()

			renderUI(<Gallery {...{ photos, reduced, onOpenComplete, onCloseComplete }} />)

			const raise = await hold(() => userEvent.click(thumbnail(0)))

			expect(onOpenComplete).not.toHaveBeenCalled()

			play(raise)

			await expect.poll(() => onOpenComplete.mock.calls.length).toBe(1)

			await waitForNoTween(viewerTweens)

			await userEvent.click(screen.getByRole('button', { name: 'Next photo' }))

			await waitForNoTween(viewerTweens)

			const back = await hold(() => userEvent.keyboard('{Escape}'))

			expect(onCloseComplete).not.toHaveBeenCalled()

			play(back)

			await expect.poll(() => onCloseComplete.mock.calls.length).toBe(1)

			expect(document.querySelector('[data-slot="lightbox"]')).toBeNull()

			expect(onOpenComplete).toHaveBeenCalledOnce()
		},
	)

	it('reports a second open, and no close, for a viewer that opens again during the return', async () => {
		const onOpenComplete = vi.fn()

		const onCloseComplete = vi.fn()

		renderUI(<Gallery {...{ photos, onOpenComplete, onCloseComplete }} />)

		await userEvent.click(thumbnail(0))

		await expect.poll(() => onOpenComplete.mock.calls.length).toBe(1)

		await waitForNoTween(viewerTweens)

		await hold(() => userEvent.keyboard('{Escape}'))

		thumbnail(1).click()

		await expect.poll(() => onOpenComplete.mock.calls.length).toBe(2)

		expect(onCloseComplete).not.toHaveBeenCalled()
	})
})
