import { describe, expect, it, onTestFinished } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { getSlot, renderUI, screen, waitFor } from '../../helpers'
import { press } from '../helpers/drag'
import { Gallery, fieldPhotos, liveCount, viewerTweens } from '../helpers/lightbox'
import { waitForNoTween } from '../helpers/motion-frame'
import { pause } from '../helpers/wall-clock'

/**
 * When the viewer closes, the photo lands in the thumbnail of the photo on the
 * stage, and the focus goes to that thumbnail, not to the thumbnail that
 * opened the viewer. The overlay moves the focus at the close, as the photo
 * starts back. A focus in a hidden or inert subtree makes Chromium report an
 * error, so no focus may go into one on the way.
 *
 * A mouse press on the stage, such as a drag of the photo, keeps the focus in
 * the viewer, so the arrow keys still step after it.
 *
 * The viewer itself takes the focus at the open, so the close button, which
 * is clear until it has the keyboard focus, does not show. A script focus
 * after a keyboard press matches `:focus-visible`, as a script focus after a
 * tap does in Safari, so a focus on the close button would show it.
 *
 * The real engine and real Motion are necessary. The photo lands at the end of
 * the exit of the overlay, and the instant Motion mock removes the overlay in
 * the commit that closes it, so no exit occurs.
 */

const photos = fieldPhotos(['teal', 'tomato', 'gold', 'navy'])

const thumbnail = (index: number) => screen.getByRole('button', { name: photos[index]?.alt ?? '' })

const viewer = () => document.querySelector('[data-slot="lightbox"]')

describe('Lightbox focus (real engine, real Motion)', () => {
	it.for([
		{ reduced: false, name: 'the flight' },
		{ reduced: true, name: 'the fade' },
	])('moves the focus to the thumbnail that the photo lands in, for $name', async ({ reduced }) => {
		renderUI(<Gallery photos={photos} reduced={reduced} />)

		// Each element that takes the focus in a subtree that the overlay hides.
		const hidden: Element[] = []

		const onFocusIn = (event: FocusEvent) => {
			const target = event.target as Element

			if (target.closest('[aria-hidden="true"], [inert]')) hidden.push(target)
		}

		document.addEventListener('focusin', onFocusIn)

		onTestFinished(() => document.removeEventListener('focusin', onFocusIn))

		await userEvent.click(thumbnail(0))

		await waitFor(() => expect(viewer()).toContainElement(document.activeElement as HTMLElement))

		await waitForNoTween(viewerTweens)

		await userEvent.keyboard('{ArrowRight}')

		await expect.poll(liveCount).toBe('2 of 4')

		await waitForNoTween(viewerTweens)

		await userEvent.keyboard('{ArrowRight}')

		await expect.poll(liveCount).toBe('3 of 4')

		await waitForNoTween(viewerTweens)

		await userEvent.keyboard('{Escape}')

		// The focus is on the thumbnail while the photo goes back to it.
		expect(viewer()).not.toBeNull()

		expect(document.activeElement).toBe(thumbnail(2))

		// The overlay unmounts after the photo lands, so its focus manager is gone.
		await expect.poll(viewer).toBeNull()

		expect(document.activeElement).toBe(thumbnail(2))

		expect(hidden).toEqual([])
	})

	it('keeps the close button clear at an open from the keyboard, until Tab', async () => {
		renderUI(<Gallery photos={photos} />)

		thumbnail(0).focus()

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(document.activeElement).toBe(viewer()))

		const close = screen.getByRole('button', { name: 'Close' })

		expect(close.matches(':focus-visible')).toBe(false)

		expect(getComputedStyle(close).opacity).toBe('0')

		await userEvent.keyboard('{Tab}')

		expect(close).toHaveFocus()

		expect(close.matches(':focus-visible')).toBe(true)
	})

	it('keeps the focus in the viewer after a mouse drag on the stage', async () => {
		renderUI(<Gallery photos={photos} />)

		await userEvent.click(thumbnail(0))

		await waitFor(() => expect(viewer()).toContainElement(document.activeElement as HTMLElement))

		await waitForNoTween(viewerTweens)

		const stage = getSlot(document, 'lightbox-stage')

		const box = stage.getBoundingClientRect()

		const at = (dx: number) => ({ position: { x: box.width / 2 + dx, y: box.height / 2 } })

		// The mouse drags the photo a short way to the side, holds still, and lets go.
		await press('[data-offset="0"] img')

		await userEvent.hover(stage, at(-20))

		await userEvent.hover(stage, at(-30))

		await pause(300)

		await commands.releasePointer()

		await waitForNoTween(viewerTweens)

		expect(liveCount()).toBe('1 of 4')

		expect(viewer()).toContainElement(document.activeElement as HTMLElement)

		// The arrow keys still step.
		await userEvent.keyboard('{ArrowRight}')

		await expect.poll(liveCount).toBe('2 of 4')
	})
})
