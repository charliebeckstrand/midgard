import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Lightbox, LightboxTrigger } from '../../../components/lightbox'
import { act, frame, getSlot, present, renderUI, screen } from '../../helpers'
import { Gallery, centerAlt, fieldPhotos, liveCount, viewerTweens } from '../helpers/lightbox'
import { holdTweens, waitForNoTween } from '../helpers/motion-frame'

/**
 * A move of a `Lightbox` photo that starts while another one runs. The new move
 * ends the one that runs, so the photo never keeps a part of the two, and a
 * change of the photo from outside ends a slide.
 *
 * Rides the real browser, with real Motion, because jsdom lays nothing out
 * and runs no tween.
 */

const photos = fieldPhotos(['teal', 'tomato', 'gold', 'navy', 'plum'])

const slot = () => present(document.querySelector<HTMLElement>('[data-offset="0"]'), 'the slot')

const image = () => present(slot().querySelector<HTMLElement>('img'), 'the photo')

const track = () => present(slot().parentElement, 'the track')

const key = (name: string) =>
	getSlot(document, 'lightbox').dispatchEvent(
		new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
	)

/** Opens the first photo, and holds the raise halfway. */
const startRaise = () =>
	holdTweens(
		() => document.querySelector('[data-offset="0"]')?.getAnimations({ subtree: true }) ?? [],
		0.5,
		{
			during: () => userEvent.click(screen.getByRole('button', { name: photos[0]?.alt ?? '' })),
		},
	)

/** Lets the tweens that a test held go on, and waits for the viewer to come to rest. */
async function letGo(tweens: readonly Animation[]) {
	for (const tween of tweens) if (tween.playState === 'paused') tween.play()

	await waitForNoTween(viewerTweens)

	await frame()

	await frame()
}

/** Moves a finger on the stage, at `dy` px down from its center. */
function touch(type: 'pointerdown' | 'pointermove' | 'pointerup', dy: number) {
	const stage = getSlot(document, 'lightbox-stage')

	const box = stage.getBoundingClientRect()

	stage.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId: 1,
			pointerType: 'touch',
			isPrimary: true,
			buttons: type === 'pointerup' ? 0 : 1,
			clientX: box.left + box.width / 2,
			clientY: box.top + box.height / 2 + dy,
		}),
	)
}

describe('Lightbox moves that meet (real browser)', () => {
	// A case that fails can leave a tween held.
	afterEach(async () => {
		for (const tween of viewerTweens()) tween.play()

		await waitForNoTween(viewerTweens)
	})

	it.each([
		{ to: 1, name: 'the photo that the slide goes to' },
		{ to: 3, name: 'another photo' },
	])('stays on the photo of the app when the app shows $name during a slide', async ({ to }) => {
		let show: (index: number) => void = () => {}

		const onIndexChange = vi.fn()

		function Controlled() {
			const [index, setIndex] = useState<number | null>(0)

			show = setIndex

			return (
				<Lightbox
					photos={photos}
					index={index}
					onIndexChange={(next) => {
						onIndexChange(next)

						setIndex(next)
					}}
				>
					<LightboxTrigger index={0} />
				</Lightbox>
			)
		}

		renderUI(<Controlled />)

		await waitForNoTween(viewerTweens)

		const slide = await holdTweens(() => track().getAnimations(), 0.5, {
			during: async () => key('ArrowRight'),
		})

		act(() => show(to))

		expect(getComputedStyle(track()).transform).toBe('none')

		await letGo(slide)

		expect(centerAlt()).toBe(photos[to]?.alt)

		expect(liveCount()).toBe(`${to + 1} of 5`)

		expect(onIndexChange).not.toHaveBeenCalled()
	})

	it('zooms a photo from where it paints during the raise, with no clip', async () => {
		renderUI(<Gallery photos={photos} />)

		await startRaise()

		const painted = image().getBoundingClientRect()

		const zoom = await holdTweens(() => image().getAnimations(), 0, {
			during: async () => key('+'),
		})

		expect(image().getBoundingClientRect().left).toBeNear(painted.left, 1)

		expect(image().getBoundingClientRect().width).toBeNear(painted.width, 1)

		await letGo(zoom)

		expect(getComputedStyle(slot()).transform).toBe('none')

		expect(getComputedStyle(image()).transform).toMatch(/^matrix\(1\.5,/)
	})

	it('keeps the photo under a finger that swipes to close it during the raise', async () => {
		renderUI(<Gallery photos={photos} />)

		const raise = await startRaise()

		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		touch('pointerdown', 0)

		touch('pointermove', 40)

		const held = image().style.transform

		expect(held).toMatch(/^translate/)

		await letGo(raise)

		expect(image().style.transform).toBe(held)

		expect(getComputedStyle(slot()).transform).toBe('none')

		touch('pointermove', 0)

		touch('pointerup', 0)
	})
})
