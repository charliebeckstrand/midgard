import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Lightbox, LightboxTrigger } from '../../../components/lightbox'
import { act, frame, getSlot, present, renderUI, screen } from '../../helpers'
import { Gallery, centerAlt, fieldPhotos, liveCount, viewerTweens } from '../helpers/lightbox'
import { holdTweens, waitForNoTween } from '../helpers/motion-frame'
import { pause } from '../helpers/wall-clock'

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

/** Sends an event of a finger on the stage, at `dx` and `dy` px from its center. */
function touch(
	type: 'pointerdown' | 'pointermove' | 'pointerup',
	dy: number,
	{ pointerId = 1, dx = 0 }: { pointerId?: number; dx?: number } = {},
) {
	const stage = getSlot(document, 'lightbox-stage')

	const box = stage.getBoundingClientRect()

	stage.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId,
			pointerType: 'touch',
			isPrimary: pointerId === 1,
			buttons: type === 'pointerup' ? 0 : 1,
			clientX: box.left + box.width / 2 + dx,
			clientY: box.top + box.height / 2 + dy,
		}),
	)
}

/** A `Lightbox` that the app holds open at the first photo, and that `show` takes to another one. */
function renderControlled() {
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

	return { show: (index: number) => show(index), onIndexChange }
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
		const { show, onIndexChange } = renderControlled()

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

		// The slide that ended leaves no aim, so the controls show the photo in the center.
		act(() => show(0))

		expect(liveCount()).toBe('1 of 5')
	})

	it('counts the photo of the app after a swipe that slides back', async () => {
		const { show } = renderControlled()

		await waitForNoTween(viewerTweens)

		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		touch('pointerdown', 0)

		touch('pointermove', 0, { dx: -20 })

		await pause(60)

		touch('pointerup', 0, { dx: -20 })

		await waitForNoTween(viewerTweens)

		act(() => show(2))

		expect(liveCount()).toBe('3 of 5')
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

		expect(slot().style.borderRadius).toBe('')

		expect(getComputedStyle(image()).transform).toMatch(/^matrix\(1\.5,/)
	})

	it('ends a zoom that runs when the stage changes size', async () => {
		renderUI(<Gallery photos={photos} />)

		await letGo(await startRaise())

		await holdTweens(() => image().getAnimations(), 0.5, { during: async () => key('+') })

		getSlot(document, 'lightbox').style.width = '300px'

		await expect.poll(() => image().getAnimations()).toEqual([])

		expect(getComputedStyle(image()).transform).toMatch(/^matrix\(1\.5,/)
	})

	it('counts the photo in the center after a close and a reopen at the start of a slide', async () => {
		renderUI(<Gallery photos={photos} />)

		await letGo(await startRaise())

		const back = await holdTweens(() => slot().getAnimations({ subtree: true }), 0.5, {
			during: async () => {
				key('ArrowRight')

				key('Escape')
			},
		})

		present(
			document.querySelector<HTMLElement>(`button:has(img[alt="${photos[0]?.alt}"])`),
			'thumbnail',
		).click()

		await letGo(back)

		expect(centerAlt()).toBe(photos[0]?.alt)

		expect(liveCount()).toBe('1 of 5')
	})

	it('puts the track at rest after a press on a slide whose photo did not load', async () => {
		renderUI(<Gallery photos={photos.slice(0, 2)} />)

		await letGo(await startRaise())

		await holdTweens(() => track().getAnimations(), 0.5, {
			during: async () => key('ArrowRight'),
		})

		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		const thumbnail = document.querySelector(`button img[alt="${photos[1]?.alt}"]`)

		act(() => {
			thumbnail?.dispatchEvent(new Event('error'))
		})

		touch('pointerdown', 0)

		touch('pointermove', 20)

		await pause(60)

		touch('pointerup', 20)

		await waitForNoTween(viewerTweens)

		expect(centerAlt()).toBe(photos[0]?.alt)

		expect(getComputedStyle(track()).transform).toBe('none')
	})

	it('fades out from the opacity that a close during the fade in paints', async () => {
		renderUI(<Gallery photos={photos} reduced />)

		await startRaise()

		const painted = Number(getComputedStyle(image()).opacity)

		expect(painted).toBeLessThan(1)

		act(() => {
			key('Escape')
		})

		expect(getSlot(document, 'lightbox-stage')).toHaveAttribute('data-raised')

		expect(Number(getComputedStyle(image()).opacity)).toBeCloseTo(painted, 2)
	})

	it('keeps the zoom that starts in the frame in which the raise lands', async () => {
		renderUI(<Gallery photos={photos} />)

		const raise = await startRaise()

		await frame()

		const landing = frame()

		for (const tween of raise) tween.finish()

		await landing

		key('+')

		await waitForNoTween(viewerTweens)

		expect(getComputedStyle(slot()).transform).toBe('none')

		expect(getComputedStyle(image()).transform).toMatch(/^matrix\(1\.5,/)
	})

	it('takes the clip of the raise off a photo that a pinch holds during the raise', async () => {
		renderUI(<Gallery photos={photos} />)

		const raise = await startRaise()

		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		touch('pointerdown', 0, { dx: -20 })

		touch('pointerdown', 0, { pointerId: 2, dx: 20 })

		touch('pointermove', 0, { pointerId: 2, dx: 60 })

		const pinched = getComputedStyle(image()).transform

		expect(getComputedStyle(slot()).transform).toBe('none')

		await letGo(raise)

		expect(getComputedStyle(image()).transform).toBe(pinched)

		touch('pointerup', 0, { pointerId: 2, dx: 60 })

		touch('pointerup', 0, { dx: -20 })
	})

	it('lets the restore of a swipe to close go on through a step', async () => {
		renderUI(<Gallery photos={photos} />)

		await letGo(await startRaise())

		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		const swiped = image()

		const restore = await holdTweens(() => swiped.getAnimations(), 0.5, {
			during: async () => {
				touch('pointerdown', 0)

				touch('pointermove', 40)

				// The finger is still before the lift, so the swipe does not close.
				await pause(60)

				touch('pointerup', 40)
			},
		})

		const painted = getComputedStyle(swiped).transform

		expect(painted).not.toBe('none')

		key('ArrowRight')

		expect(getComputedStyle(swiped).transform).toBe(painted)

		await letGo(restore)

		expect(centerAlt()).toBe(photos[1]?.alt)

		expect(getComputedStyle(swiped).transform).toBe('none')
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
