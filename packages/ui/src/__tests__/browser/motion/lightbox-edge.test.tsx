import { beforeAll, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { Lightbox, LightboxAside, LightboxEdge } from '../../../components/lightbox'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { fieldPhoto, viewerTweens } from '../helpers/lightbox'
import { holdTweens, waitForNoTween } from '../helpers/motion-frame'
import { pause } from '../helpers/wall-clock'

/**
 * The moves of the details of a `Lightbox` and of the photo: the edge comes out and goes back while
 * the two fly, it waits for a photo that fades in, and a swipe puts it back as far as it travels.
 * The content stays under the photo, and fades before the page shows through the scrim. A close stops the move that makes room for an aside.
 *
 * Rides the real browser because jsdom runs no animation.
 */

beforeAll(() => page.viewport(1280, 800))

const nextFrame = () => new Promise(requestAnimationFrame)

/** The viewer with an edge, closed with an `index` of `null`. */
const viewer = (
	index: number | null,
	thumbnail?: HTMLImageElement,
	aside = false,
	onOpenComplete?: () => void,
) => (
	<Lightbox
		onOpenComplete={onOpenComplete}
		photos={[fieldPhoto('white')]}
		index={index}
		details={{
			thumbnail,
			fallback: 'No photo',
			content: (
				<>
					<LightboxEdge className="isolate">
						<span>Record</span>
					</LightboxEdge>

					{aside && <LightboxAside onClose={() => {}}>Tracks</LightboxAside>}
				</>
			),
		}}
	/>
)

/** The parts that move, and how they stand in this frame. */
function getMoves() {
	const stage = getSlot(document, 'lightbox-stage')

	const photo = present(stage.querySelector('[data-offset="0"] img'), 'the photo')

	const edge = getSlot(document, 'lightbox-edge')

	const content = present(edge.firstElementChild, 'the content of the edge')

	const body = getSlot(document, 'lightbox-details')

	const read = () => {
		const box = edge.getBoundingClientRect()

		const { right, bottom, width } = photo.getBoundingClientRect()

		return {
			/** How far the content is behind the photo, from 0 to 1. */
			hidden: (box.left - content.getBoundingClientRect().left) / box.width,
			/** The space between the photo and the edge. */
			gap: box.left - right,
			/** The space between the photo and the content under it. */
			under: body.getBoundingClientRect().top - bottom,
			width,
			/** The opacity of the content under the photo. */
			text: Number(getComputedStyle(body).opacity),
			scrim: Number(getComputedStyle(getSlot(document, 'lightbox-backdrop')).opacity),
		}
	}

	return { stage, photo, edge, read }
}

it('comes out and goes back while it flies with the photo', async () => {
	const thumbnail = document.createElement('img')

	thumbnail.style.cssText = 'position: fixed; inset: 0 auto auto 0; width: 40px; height: 40px'

	document.body.append(thumbnail)

	onTestFinished(() => thumbnail.remove())

	const { rerender } = renderUI(viewer(0, thumbnail))

	const { edge, read } = getMoves()

	const first = read()

	// A class of the caller comes with those of the edge.
	expect(getComputedStyle(edge)).toMatchObject({ isolation: 'isolate', position: 'absolute' })

	const opening = [first]

	for (let now = first; now.hidden > 0; now = read()) {
		opening.push(now)

		await nextFrame()
	}

	const rest = read().width

	rerender(viewer(null, thumbnail))

	const closing: ReturnType<typeof read>[] = []

	while (edge.isConnected) {
		closing.push(read())

		await nextFrame()
	}

	expect(first.hidden).toBeNear(1, 0.01)

	// The text is not over the page: it comes after the scrim, and it is gone before it.
	expect(first.text).toBe(0)

	expect(opening.some(({ text, scrim }) => text === 0 && scrim > 0.3)).toBe(true)

	expect(closing.some(({ text, scrim }) => text === 0 && scrim > 0.1)).toBe(true)

	for (const moves of [opening, closing]) {
		// The record is on its way while the photo flies, and no frame has a space between the two.
		expect(
			moves.filter(({ hidden, width }) => hidden > 0 && hidden < 1 && width < rest).length,
		).toBeGreaterThan(1)

		for (const { gap, under } of moves) {
			expect(gap).toBeNear(0, 1)

			expect(under).toBeNear(0, 1)
		}
	}
})

it('fades the content first on the close of a viewer with no photo, and brings it back on a reopen', async () => {
	const show = (index: number | null) => (
		<Lightbox photos={[]} index={index} details={{ fallback: 'No photo', content: 'Tracks' }} />
	)

	const { rerender } = renderUI(show(0))

	const opacity = (slot: string) => Number(getComputedStyle(getSlot(document, slot)).opacity)

	await expect.poll(() => opacity('lightbox-details')).toBe(1)

	rerender(show(null))

	while (opacity('lightbox-details') > 0) await nextFrame()

	expect(opacity('lightbox-backdrop')).toBeGreaterThan(0.1)

	rerender(show(0))

	await expect.poll(() => opacity('lightbox-details')).toBe(1)
})

it('fades the photo in its place when its thumbnail left the page before the close', async () => {
	const thumbnail = document.createElement('img')

	thumbnail.style.cssText = 'position: fixed; inset: 0 auto auto 0; width: 40px; height: 40px'

	document.body.append(thumbnail)

	const { rerender } = renderUI(viewer(0, thumbnail))

	const { photo } = getMoves()

	await waitForNoTween(viewerTweens)

	const rest = photo.getBoundingClientRect()

	thumbnail.remove()

	rerender(viewer(null, thumbnail))

	const fades: number[] = []

	while (photo.isConnected) {
		expect(photo.getBoundingClientRect()).toMatchBox(rest, { tolerance: HALF_PIXEL })

		fades.push(Number(getComputedStyle(photo).opacity))

		await nextFrame()
	}

	expect(fades.some((opacity) => opacity > 0 && opacity < 1)).toBe(true)
})

it('waits for a photo with no thumbnail, which fades in', async () => {
	renderUI(viewer(0))

	const { stage, read } = getMoves()

	expect(stage).toHaveAttribute('data-fading')

	while (stage.hasAttribute('data-fading')) {
		expect(screen.getByText('Record')).not.toBeVisible()

		await nextFrame()
	}

	expect(read().hidden).toBeGreaterThan(0.5)

	await expect.poll(() => read().hidden).toBe(0)
})

/** Sends a touch to the stage, at `dy` px from the point of the press. */
function touch(stage: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', dy: number) {
	stage.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId: 1,
			pointerType: 'touch',
			isPrimary: true,
			buttons: type === 'pointerup' ? 0 : 1,
			clientX: 400,
			clientY: 200 + dy,
		}),
	)
}

it.each([
	{ name: 'closes the viewer', dy: 200, closes: true },
	{ name: 'is too short to close it', dy: 60, closes: false },
])('follows the photo of a swipe that $name', async ({ dy, closes }) => {
	const { rerender } = renderUI(viewer(0))

	const { stage, edge, read } = getMoves()

	await waitForNoTween(viewerTweens)

	vi.spyOn(stage, 'setPointerCapture').mockImplementation(() => {})

	const rest = read()

	touch(stage, 'pointerdown', 0)

	touch(stage, 'pointermove', 20)

	const tucked = [dy / 2, dy].map((travel) => {
		touch(stage, 'pointermove', travel)

		return read().hidden
	})

	const held = read()

	// The edge is behind the photo as far as the finger travels: all of it at half the height of the stage.
	expect(tucked[0]).toBeNear(dy / 2 / 400, 0.01)

	expect(tucked[1]).toBeNear(dy / 400, 0.01)

	// The photo is smaller under the finger, and the edge is still against it.
	expect(held.width).toBeLessThan(rest.width)

	expect(held.gap).toBeNear(0, 1)

	expect(held.under).toBeNear(0, 1)

	// The finger rests before it lifts, so the lift is no flick.
	await pause(200)

	// The content is gone at a third of the travel that puts the edge away.
	expect(read().text).toBeNear(Math.max(1 - (3 * dy) / 400, 0), 0.01)

	touch(stage, 'pointerup', dy)

	if (closes) rerender(viewer(null))

	const moves = [read()]

	while (edge.isConnected && (closes || read().width < rest.width - 0.1)) {
		moves.push(read())

		await nextFrame()
	}

	expect(moves.length).toBeGreaterThan(3)

	// The lift starts from the place that the finger left, and no frame jumps.
	expect(moves[0]?.hidden).toBeNear(held.hidden, 0.1)

	for (const { gap, under } of moves) {
		expect(gap).toBeNear(0, 1)

		expect(under).toBeNear(0, 1)
	}

	if (!closes) {
		// The edge comes out while the photo goes back, and does not wait for its end.
		expect(moves.at(-1)?.hidden).toBeLessThan(held.hidden / 2)

		await expect.poll(() => [read().hidden, read().text]).toEqual([0, 1])
	}
})

it('holds the move that makes room for an aside from the close on, and ends it on a reopen', async () => {
	const { rerender } = renderUI(viewer(0))

	await waitForNoTween(viewerTweens)

	const { edge, photo } = getMoves()

	const moving = [
		present(photo.closest<HTMLElement>('[data-offset="0"]')?.parentElement, 'the track'),
		present(edge.parentElement, 'the layer of the edge'),
		getSlot(document, 'lightbox-details'),
	]

	const read = () => moving.map((element) => getComputedStyle(element).translate)

	const before = read()

	rerender(viewer(0, undefined, true))

	while (read().some((translate, at) => translate === before[at])) await nextFrame()

	rerender(viewer(null, undefined, true))

	const held = read()

	for (let frame = 0; frame < 5; frame++) {
		await nextFrame()

		expect(read()).toEqual(held)
	}

	rerender(viewer(0, undefined, true))

	await waitForNoTween(viewerTweens)

	// Each part goes on to its place beside the aside.
	for (const [at, translate] of read().entries()) expect(translate).not.toBe(held[at])
})

it('reports the open only after the edge is out', async () => {
	const onOpenComplete = vi.fn()

	renderUI(viewer(0, undefined, false, onOpenComplete))

	const { edge } = getMoves()

	const content = present(edge.firstElementChild, 'the content of the edge')

	const [move] = await holdTweens(() => content.getAnimations(), 0.5)

	await waitForNoTween(() => viewerTweens().filter((tween) => tween !== move))

	expect(onOpenComplete).not.toHaveBeenCalled()

	move?.play()

	await expect.poll(() => onOpenComplete.mock.calls.length).toBe(1)
})

it('reports no open for a viewer that closes while the edge comes out', async () => {
	const onOpenComplete = vi.fn()

	const { rerender } = renderUI(viewer(0, undefined, false, onOpenComplete))

	const content = present(getMoves().edge.firstElementChild, 'the content of the edge')

	const [move] = await holdTweens(() => content.getAnimations(), 0.5)

	await waitForNoTween(() => viewerTweens().filter((tween) => tween !== move))

	rerender(viewer(null, undefined, false, onOpenComplete))

	await expect.poll(() => document.querySelector('[data-slot="lightbox"]')).toBeNull()

	expect(onOpenComplete).not.toHaveBeenCalled()
})
