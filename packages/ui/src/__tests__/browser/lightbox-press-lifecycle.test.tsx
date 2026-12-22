import { describe, expect, it, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import type { LightboxPhoto } from '../../components/lightbox'
import { Lightbox, LightboxTrigger } from '../../components/lightbox'
import { SWIPE_EDGE_RESISTANCE } from '../../components/lightbox/lightbox-utilities'
import { frames, getSlot, present, renderUI, screen } from '../helpers'
import { press } from './helpers/drag'
import { holdTweens, waitForNoTween } from './helpers/motion-frame'
import { pause } from './helpers/wall-clock'

/**
 * The life of a press on the stage of a `Lightbox`. A press ends when its pointer has no button
 * down, when the stage loses the capture of its pointer, and on a cancel for its own pointer. A
 * step first ends the live press, and the restore of a swipe to close that did not close. A
 * swipe to close that the owner refuses puts the photo back at rest. A swipe on the step pill
 * moves the track as a swipe on the stage does.
 *
 * Rides the real browser because the track reads the real layout, Motion runs real tweens, and
 * the first case needs a release that the browser sends to a control, not to the stage.
 */

function photo(alt: string, fill: string): LightboxPhoto {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="${fill}"/></svg>`

	return {
		src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
		alt,
		width: 1200,
		height: 900,
	}
}

const photos = [
	photo('Teal field', 'teal'),
	photo('Red barn', 'firebrick'),
	photo('Gold dune', 'gold'),
]

function stage() {
	return getSlot(document, 'lightbox-stage')
}

function track() {
	return present(stage().firstElementChild, 'track') as HTMLElement
}

/** The photo in the center slot. */
function center() {
	return present(document.querySelector<HTMLImageElement>('[data-offset="0"] img'), 'photo')
}

/** The alt of each photo that a transform moves from its rest. */
function photosOffRest() {
	return [...document.querySelectorAll<HTMLImageElement>('[data-slot="lightbox-photo"]')]
		.filter((photo) => !['', 'none'].includes(photo.style.transform))
		.map((photo) => photo.alt)
}

/** The opacity that a swipe to close paints on the layer of the controls. */
function controlsOpacity() {
	const layer = getSlot(document, 'lightbox-controls')

	return Number(getComputedStyle(present(layer.parentElement, 'controls layer')).opacity)
}

/** Waits until no tween runs on the page: the flight, a slide, or a restore. */
async function settle() {
	await waitForNoTween(() => document.getAnimations())

	await frames()
}

/**
 * Opens the viewer at the first photo, and waits for the photo to land. With an
 * `index`, the owner holds the viewer open at that photo.
 */
const open = vi.defineHelper(async ({ index: held }: { index?: number } = {}) => {
	renderUI(
		<Lightbox photos={photos} index={held}>
			{photos.map((photo, index) => (
				<LightboxTrigger key={photo.alt} index={index} className="size-16" />
			))}
		</Lightbox>,
	)

	if (held === undefined) {
		await userEvent.click(screen.getByRole('button', { name: 'Teal field' }))
	}

	await expect.poll(() => document.querySelector('[data-slot="lightbox-stage"]')).not.toBeNull()

	await settle()
})

/**
 * Checks that the viewer stepped to the second photo and came to rest: no photo is off its rest,
 * the stage is not raised, and the controls show in full.
 */
const expectSteppedAtRest = vi.defineHelper(() => {
	expect(center()).toHaveAttribute('alt', 'Red barn')

	expect(screen.getByText('2 / 3')).toBeVisible()

	expect(photosOffRest()).toEqual([])

	expect(stage()).not.toHaveAttribute('data-raised')

	expect(controlsOpacity()).toBe(1)
})

/**
 * Sends a pointer event to `target`, the stage by default, at `(dx, dy)` from the center of the stage. Each event carries its own
 * time, in ms, so the speed of a move does not depend on the speed of the runner.
 */
function fire(
	type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
	dx: number,
	dy: number,
	timeStamp: number,
	{
		pointerId = 1,
		pointerType = 'touch',
		target = stage(),
	}: { pointerId?: number; pointerType?: string; target?: HTMLElement } = {},
) {
	const box = stage().getBoundingClientRect()

	const event = new PointerEvent(type, {
		bubbles: true,
		cancelable: true,
		pointerId,
		pointerType,
		isPrimary: pointerId === 1,
		button: 0,
		buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
		clientX: box.left + box.width / 2 + dx,
		clientY: box.top + box.height / 2 + dy,
	})

	Object.defineProperty(event, 'timeStamp', { value: timeStamp })

	target.dispatchEvent(event)
}

/**
 * Moves the held mouse to `dx` px along the line from the center of the Next button. The point is
 * from the box of the stage, under the controls, so the move does not wait for the stage to be
 * the top element there.
 */
async function hoverFromNext(dx: number) {
	const button = screen.getByRole('button', { name: 'Next photo' }).getBoundingClientRect()

	const box = stage().getBoundingClientRect()

	await userEvent.hover(stage(), {
		force: true,
		position: {
			x: button.left + button.width / 2 + dx - box.left,
			y: button.top + button.height / 2 - box.top,
		},
	})
}

function arrowRight() {
	getSlot(document, 'lightbox').dispatchEvent(
		new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
	)
}

describe('Lightbox press lifecycle (real browser)', () => {
	it('ends a press that the stage did not see lift, such as a release over the step pill', async () => {
		await open()

		const rest = { photo: center().style.transform, track: track().style.transform }

		await press('[data-slot="lightbox-stage"]')

		// The release goes to the Next button, which is not in the stage.
		await commands.releasePointer('[aria-label="Next photo"]')

		// The mouse comes back over the stage, 100px left of the press, with no button held.
		const box = stage().getBoundingClientRect()

		await userEvent.hover(stage(), { position: { x: box.width / 2 - 100, y: box.height / 2 } })

		await frames()

		expect(stage()).not.toHaveAttribute('data-raised')

		expect(center().style.transform).toBe(rest.photo)

		expect(track().style.transform).toBe(rest.track)

		expect(document.querySelector('style[data-drag-cursor]')).toBeNull()
	})

	it('ends a swipe when the stage loses the capture of its pointer', async () => {
		await open()

		const box = stage().getBoundingClientRect()

		const at = (dx: number) => ({ position: { x: box.width / 2 + dx, y: box.height / 2 } })

		await press('[data-slot="lightbox-stage"]')

		await userEvent.hover(stage(), at(-50))

		// The capture that the swipe sets takes effect at the next move.
		await userEvent.hover(stage(), at(-60))

		// The swipe holds the track.
		expect(track().style.transform).toMatch(/^translateX\(-/)

		stage().releasePointerCapture(1)

		// The button is still down, but the stage no longer holds the pointer.
		await userEvent.hover(stage(), at(-120))

		await settle()

		// The track slid back to rest.
		expect(['', 'none']).toContain(track().style.transform)
	})

	it('keeps a swipe through a cancel from a finger that it ignores', async () => {
		await open()

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', -60, 0, 500)

		// A second finger during a swipe is not part of the press.
		fire('pointerdown', 40, 40, 600, { pointerId: 7 })

		fire('pointercancel', 40, 40, 700, { pointerId: 7 })

		fire('pointermove', -120, 0, 1000)

		expect(track().style.transform).toBe('translateX(-120px)')

		fire('pointerup', -120, 0, 1500)

		await settle()
	})

	it('moves the track with a swipe that starts on a step button, and steps at the lift', async () => {
		await open()

		await press('[aria-label="Next photo"]')

		await hoverFromNext(-10)

		// The capture that the swipe sets takes effect at the next move.
		await hoverFromNext(-60)

		expect(track().style.transform).toMatch(/^translateX\(-/)

		await hoverFromNext(-300)

		await commands.releasePointer()

		await settle()

		expectSteppedAtRest()
	})

	it('starts a swipe of a mouse on a step button at the threshold of a swipe', async () => {
		await open()

		const next = screen.getByRole('button', { name: 'Next photo' })

		fire('pointerdown', 0, 0, 0, { pointerType: 'mouse', target: next })

		fire('pointermove', -8, 0, 100, { pointerType: 'mouse', target: next })

		expect(track().style.transform).toMatch(/^translateX\(-/)

		fire('pointerup', -8, 0, 200, { pointerType: 'mouse', target: next })
	})

	it('swipes, and does not close, on a vertical press that catches the track during a slide', async () => {
		await open()

		// The slide holds at its middle, so the press catches the track between two photos.
		const slide = await holdTweens(() => document.getAnimations(), 0.5, {
			during: async () => arrowRight(),
		})

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', 0, 60, 500)

		expect(photosOffRest()).toEqual([])

		expect(stage()).not.toHaveAttribute('data-raised')

		fire('pointerup', 0, 60, 1000)

		for (const tween of slide) tween.play()
	})

	it('holds the photo when a press catches the slide back from the edge of the first photo', async () => {
		await open()

		const painted = () => new DOMMatrix(getComputedStyle(track()).transform).m41

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', 200, 0, 500)

		// No photo is before the first one, so the track moves less than the finger, and the lift
		// slides it back. The slide holds near its start.
		await holdTweens(() => document.getAnimations(), 0.1, {
			during: async () => fire('pointerup', 200, 0, 1000),
		})

		fire('pointerdown', 0, 0, 1500)

		const caught = painted()

		expect(caught).toBeGreaterThan(20)

		fire('pointermove', 10, 0, 2000)

		expect(painted()).toBeCloseTo(caught + 10 * SWIPE_EDGE_RESISTANCE, 1)

		// The finger takes the track back past its rest by 10 px, toward the photo after it. The lift
		// reads the same travel, so it does not step.
		const back = -(caught / SWIPE_EDGE_RESISTANCE) - 10

		fire('pointermove', back, 0, 2500)

		expect(painted()).toBeCloseTo(-10, 1)

		fire('pointerup', back, 0, 3000)

		await settle()

		expect(center()).toHaveAttribute('alt', 'Teal field')
	})

	it('holds the photo when a drag from a step button catches the slide back from the edge', async () => {
		await open()

		const painted = () => new DOMMatrix(getComputedStyle(track()).transform).m41

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', 200, 0, 500)

		await holdTweens(() => document.getAnimations(), 0.1, {
			during: async () => fire('pointerup', 200, 0, 1000),
		})

		const next = screen.getByRole('button', { name: 'Next photo' })

		const caught = painted()

		expect(caught).toBeGreaterThan(20)

		fire('pointerdown', 0, 0, 1500, { target: next })

		fire('pointermove', 20, 0, 2000, { target: next })

		expect(painted()).toBeCloseTo(caught + 20 * SWIPE_EDGE_RESISTANCE, 1)

		fire('pointerup', 20, 0, 2500, { target: next })

		await settle()
	})

	it('holds the photo when a drag from a step button catches the slide from the first photo', async () => {
		await open()

		await holdTweens(() => document.getAnimations(), 0.5, { during: async () => arrowRight() })

		const next = screen.getByRole('button', { name: 'Next photo' })

		const left = () => center().getBoundingClientRect().left

		fire('pointerdown', 0, 0, 0, { target: next })

		fire('pointermove', -20, 0, 500, { target: next })

		expect(center()).toHaveAttribute('alt', 'Red barn')

		const caught = left()

		fire('pointermove', -30, 0, 1000, { target: next })

		expect(left()).toBeCloseTo(caught - 10, 1)

		const travel = new DOMMatrix(getComputedStyle(track()).transform).m41

		// The landed photo comes in from the right, so the track is to the right of rest, less than a slot.
		expect(travel).toBeGreaterThan(0)

		expect(travel).toBeLessThan(stage().clientWidth)

		fire('pointerup', -30, 0, 1500, { target: next })

		await settle()
	})

	it('does not click a step button that a swipe starts and ends on', async () => {
		await open()

		await press('[aria-label="Next photo"]')

		// A mouse has no implicit capture, so the swipe starts over the button.
		await hoverFromNext(5)

		await hoverFromNext(10)

		await hoverFromNext(120)

		await hoverFromNext(0)

		// A still mouse is not a flick at the lift.
		await pause(100)

		// The swipe captured the pointer, so the click goes to the pill, and not to the button.
		await commands.releasePointer('[aria-label="Next photo"]')

		await settle()

		expect(center()).toHaveAttribute('alt', 'Teal field')

		expect(screen.getByText('1 / 3')).toBeVisible()

		expect(['', 'none']).toContain(track().style.transform)
	})

	it('ends a swipe along the line when an arrow key steps', async () => {
		await open()

		fire('pointerdown', 0, 0, 0, { pointerType: 'mouse' })

		fire('pointermove', -60, 0, 500, { pointerType: 'mouse' })

		arrowRight()

		// The step ended the press, so the mouse no longer moves the track.
		fire('pointermove', -160, 0, 1000, { pointerType: 'mouse' })

		fire('pointerup', -160, 0, 1500, { pointerType: 'mouse' })

		await settle()

		expect(center()).toHaveAttribute('alt', 'Red barn')

		expect(screen.getByText('2 / 3')).toBeVisible()

		expect(track().style.transform).toBe('none')
	})

	it('ends a swipe to close when an arrow key steps', async () => {
		await open()

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', 0, 60, 500)

		arrowRight()

		fire('pointerup', 0, 60, 1000)

		await settle()

		expectSteppedAtRest()
	})

	it('puts the photo back when the owner keeps the viewer open after a swipe to close', async () => {
		await open({ index: 0 })

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', 0, 200, 500)

		fire('pointerup', 0, 200, 1000)

		await settle()

		expect(photosOffRest()).toEqual([])

		expect(stage()).not.toHaveAttribute('data-raised')

		expect(controlsOpacity()).toBe(1)
	})

	it('steps during the restore of a swipe to close that did not close', async () => {
		await open()

		fire('pointerdown', 0, 0, 0)

		fire('pointermove', 0, 40, 500)

		// Too short and too slow to close, so the photo starts back to rest.
		fire('pointerup', 0, 40, 1000)

		arrowRight()

		await settle()

		expectSteppedAtRest()
	})
})
