import type { ReactElement } from 'react'
import { startTransition, use, useLayoutEffect, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Lightbox, LightboxTrigger } from '../../../components/lightbox'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { act, getSlot, present, renderUI, screen } from '../../helpers'
import { deferred } from '../../helpers/deferred'
import { Gallery, centerAlt, fieldPhoto, viewerTweens } from '../helpers/lightbox'
import { sampleMotionFrames, waitForNoTween } from '../helpers/motion-frame'

/**
 * A swipe that closes a `Lightbox`. The photo goes back to its thumbnail from
 * where the finger left it, over the controls. The restore of a swipe that does
 * not close must not start, because it lights the controls again.
 *
 * Rides the real browser, with real Motion, because the instant Motion mock
 * removes the viewer in the commit that closes it.
 */

const photo = fieldPhoto('teal')

const photos = [photo, fieldPhoto('olive')]

/** Sends a touch to `target`, at `dx` px and `dy` px from the point of the press. */
function touch(
	type: 'pointerdown' | 'pointermove' | 'pointerup',
	dy: number,
	{ dx = 0, target = getSlot(document, 'lightbox-stage') }: { dx?: number; target?: Element } = {},
) {
	target.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId: 1,
			pointerType: 'touch',
			isPrimary: true,
			buttons: type === 'pointerup' ? 0 : 1,
			clientX: 200 + dx,
			clientY: 200 + dy,
		}),
	)
}

/**
 * The owner of a controlled viewer that answers a close in a transition, as a
 * router that holds the open photo in the address does. The transition commits
 * when `answer` resolves.
 */
function LateOwner({
	answer,
	refuses = false,
	reduced = false,
}: {
	answer: Promise<void>
	refuses?: boolean
	reduced?: boolean
}) {
	const [state, setState] = useState<{ index: number | null; asked: boolean }>({
		index: null,
		asked: false,
	})

	if (state.asked) use(answer)

	return (
		<ReducedMotionContext value={createFixedStore(reduced)}>
			<Lightbox
				photos={photos}
				index={state.index}
				onIndexChange={(index) => {
					if (index !== null) setState({ index, asked: false })
					else startTransition(() => setState({ index: refuses ? 0 : null, asked: true }))
				}}
			>
				<LightboxTrigger index={0} className="size-16" />
			</Lightbox>
		</ReducedMotionContext>
	)
}

/** An owner that takes the close in a transition, and closes the viewer from a layout effect of that commit. */
function SettlingOwner() {
	const [index, setIndex] = useState<number | null>(null)

	const [asked, setAsked] = useState(false)

	useLayoutEffect(() => {
		if (asked) setIndex(null)
	}, [asked])

	return (
		<Lightbox
			photos={photos}
			index={index}
			onIndexChange={(next) =>
				next === null ? startTransition(() => setAsked(true)) : setIndex(next)
			}
		>
			<LightboxTrigger index={0} className="size-16" />
		</Lightbox>
	)
}

/** Opens the viewer of `ui`, and swipes the photo down by 200 px to close it. */
async function swipeOwner(ui: ReactElement) {
	renderUI(ui)

	await userEvent.click(screen.getByRole('button', { name: photo.alt }))

	await waitForNoTween(viewerTweens)

	const stage = getSlot(document, 'lightbox-stage')

	vi.spyOn(stage, 'setPointerCapture').mockImplementation(() => {})

	const controls = present(getSlot(document, 'lightbox-controls').parentElement, 'controls layer')

	const image = getSlot(document, 'lightbox-photo')

	touch('pointerdown', 0)

	touch('pointermove', 200)

	const track = present(stage.firstElementChild as HTMLElement | null, 'track')

	const held = {
		dim: controls.style.opacity,
		transform: image.style.transform,
		travel: track.style.transform,
	}

	touch('pointerup', 200)

	/** What the photo, the controls, and the track show, and whether a tween moves them. */
	const read = () => ({
		dim: controls.style.opacity,
		transform: image.style.transform,
		travel: track.style.transform,
		tweens: viewerTweens().length,
	})

	return { controls, held, read }
}

/** The opacity of `controls` in each frame until the viewer is gone. */
async function readDims(controls: HTMLElement) {
	const dims = new Set<string>()

	await sampleMotionFrames(
		() => {
			if (controls.isConnected) dims.add(controls.style.opacity)

			return document.querySelector('[data-slot="lightbox"]')
		},
		(viewer) => viewer === null,
	)

	return [...dims]
}

/** Reads `read` in each of the next frames, enough for a restore to move the photo. */
async function readFrames<T>(read: () => T) {
	const reads: T[] = []

	await sampleMotionFrames(
		() => reads.push(read()),
		(frames) => frames === 10,
	)

	return reads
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

		// The close button has a layer of its own, which fades with the controls.
		const close = screen.getByRole('button', { name: 'Close' })

		const corner = present(close.parentElement?.parentElement, 'corner layer')

		expect(corner.style.opacity).toBe(dimmed)

		touch('pointerup', 200)

		await expect.poll(() => viewerTweens().length).toBeGreaterThan(0)

		expect(stage).toHaveAttribute('data-raised')

		expect(controls.getAnimations()).toEqual([])

		expect(controls.style.opacity).toBe(dimmed)

		await expect.poll(() => document.querySelector('[data-slot="lightbox"]')).toBeNull()
	})

	it('closes at the lift, and opens again, while an async action of the page waits', async () => {
		const work = deferred<void>()

		renderUI(<Gallery photos={photos} />)

		const trigger = screen.getByRole('button', { name: photo.alt })

		await userEvent.click(trigger)

		await waitForNoTween(viewerTweens)

		vi.spyOn(getSlot(document, 'lightbox-stage'), 'setPointerCapture').mockImplementation(() => {})

		startTransition(async () => work.promise)

		touch('pointerdown', 0)

		touch('pointermove', 200)

		touch('pointerup', 200)

		const viewer = getSlot(document, 'lightbox')

		await expect.poll(() => viewer).not.toHaveAttribute('data-open')

		trigger.click()

		await expect.poll(() => viewer).toHaveAttribute('data-open')

		// The close ended the wait for the answer, so the viewer steps again.
		screen.getByRole('button', { name: 'Next photo' }).click()

		await expect.poll(centerAlt).toBe('olive field')

		await act(async () => work.resolve())
	})

	it.each([
		['with motion', false],
		['under reduced motion', true],
	])('holds the photo until a late owner closes, %s', async (_, reduced) => {
		const answer = deferred<void>()

		const { controls, held, read } = await swipeOwner(
			<LateOwner answer={answer.promise} reduced={reduced} />,
		)

		for (const shown of await readFrames(read)) expect(shown).toEqual({ ...held, tweens: 0 })

		await act(async () => answer.resolve())

		// The controls never light again on the way.
		expect(await readDims(controls)).toEqual([held.dim])
	})

	it('closes in one move when the owner closes from a layout effect of its answer', async () => {
		const { controls, held } = await swipeOwner(<SettlingOwner />)

		expect(await readDims(controls)).toEqual([held.dim])
	})

	it.each([
		['with motion', false],
		['under reduced motion', true],
	])('holds the photo until a late owner refuses, and then restores it, %s', async (_, reduced) => {
		const answer = deferred<void>()

		const { controls, held, read } = await swipeOwner(
			<LateOwner answer={answer.promise} refuses reduced={reduced} />,
		)

		const pill = present(
			screen.getByRole('button', { name: 'Next photo' }).parentElement,
			'pill of the step buttons',
		)

		vi.spyOn(pill, 'setPointerCapture').mockImplementation(() => {})

		// Before the answer, no finger, no key, and no step button takes the photo.
		touch('pointerdown', 0)

		touch('pointermove', -100)

		touch('pointerup', -100)

		touch('pointerdown', 0, { target: pill })

		touch('pointermove', 0, { target: pill, dx: -100 })

		await userEvent.keyboard('{ArrowRight}+')

		screen.getByRole('button', { name: 'Next photo' }).click()

		for (const shown of await readFrames(read)) expect(shown).toEqual({ ...held, tweens: 0 })

		await act(async () => answer.resolve())

		await expect.poll(read).toEqual({ ...held, dim: '', transform: 'none', tweens: 0 })

		expect(centerAlt()).toBe(photo.alt)

		// The next swipe takes the photo again.
		touch('pointerdown', 0)

		touch('pointermove', 200)

		expect(controls.style.opacity).toBe(held.dim)
	})
})
