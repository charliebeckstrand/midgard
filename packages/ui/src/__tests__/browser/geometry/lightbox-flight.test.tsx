import { useState } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { LightboxPhoto } from '../../../components/lightbox'
import { Lightbox, LightboxTrigger } from '../../../components/lightbox'
import { BreakpointFrame } from '../../../primitives/breakpoint/breakpoint-frame'
import { frames, nonEmpty, present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL, PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The first frame of the raise of a `Lightbox` photo. The photo paints only
 * the part of the thumbnail that the reader sees. Thus a hidden part does not
 * show over a sticky bar for a frame.
 * An ancestor cuts the thumbnail only on each axis that it clips, and an
 * ancestor above a fixed box does not cut it. The first frame sits on the
 * thumbnail also when the viewer is not at the top of the viewport.
 *
 * Rides the real browser because jsdom lays nothing out.
 */

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1000"><rect width="1500" height="1000" fill="teal"/></svg>`

const photos: LightboxPhoto[] = [
	{
		src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
		alt: 'Teal field',
		width: 1500,
		height: 1000,
	},
]

/**
 * Reads the first frame of the raise when Motion starts the tween of the slot,
 * the first tween of the raise. At that time, no tween paints the slot, and
 * the inline style is the first frame. At the end of the raise, Motion writes
 * the last frame inline, and a loaded runner can get to that end before the
 * test reads the photo. A pause does not hold the raise, because Motion sets
 * the start time of each tween, and that starts the tween again.
 */
function watchRaise(): DOMRect[] {
	const native = Element.prototype.animate

	const frames: DOMRect[] = []

	vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
		this: Element,
		...args: Parameters<Element['animate']>
	) {
		const [keyframes] = args

		// The slot of the photo is the clip, and its box on the screen is the clip.
		if (
			this instanceof HTMLElement &&
			this.hasAttribute('data-offset') &&
			keyframes &&
			'transform' in keyframes
		) {
			frames.push(this.getBoundingClientRect())
		}

		return native.apply(this, args)
	})

	return frames
}

/**
 * Clicks `trigger` at `position`, and gives the box of the clip in the first
 * frame of the raise.
 */
async function raiseFrom(trigger: HTMLElement, position: { x: number; y: number }) {
	const raise = watchRaise()

	await userEvent.click(trigger, { position })

	await expect.poll(() => raise.length).toBe(1)

	const [first] = nonEmpty(raise, 'first frame of the raise')

	return first
}

/** The thumbnail of the photo. */
const thumbnail = () => screen.getByRole('button', { name: 'Teal field' })

function Panel() {
	const [source, setSource] = useState<HTMLImageElement>()
	const [photo] = nonEmpty(photos, 'photo')
	return (
		<>
			<button
				type="button"
				className="absolute start-10 top-96 size-20"
				onClick={(event) =>
					setSource(present(event.currentTarget.querySelector('img'), 'thumbnail'))
				}
			>
				<img className="size-full object-cover" src={`${photo.src}#thumbnail`} alt="Teal field" />
			</button>
			<Lightbox
				photos={photos}
				index={source ? 0 : null}
				onIndexChange={() => setSource(undefined)}
				details={{
					thumbnail: source,
					fallback: 'No photo',
					content: <button type="button">Read</button>,
				}}
			/>
		</>
	)
}

describe('Lightbox first frame of the raise (real browser)', () => {
	beforeAll(() => page.viewport(390, 664))

	it('raises from an external image, leaves the panel below it and returns on close', async () => {
		renderUI(<Panel />)

		const opener = thumbnail()

		const image = present(opener.querySelector('img'), 'image')

		const start = image.getBoundingClientRect()

		const first = await raiseFrom(opener, { x: 25, y: 25 })

		expect(first).toMatchBox(start, { tolerance: HALF_PIXEL })

		expect(image).not.toBeVisible()

		const cover = screen.getByRole('img', { name: 'Teal field' })

		const read = screen.getByRole('button', { name: 'Read' })

		await expect
			.poll(() => cover.getBoundingClientRect().bottom)
			.toBeNear(read.getBoundingClientRect().top, PIXEL)

		await userEvent.click(cover)

		expect(screen.getAllByRole('dialog')).toHaveLength(1)

		await userEvent.click(read)

		await userEvent.click(screen.getByRole('button', { name: 'Close' }))

		await expect.poll(() => image.style.visibility).toBe('')
	})

	it('starts at the part of the thumbnail below the scroll padding of its scroller', async ({
		signal,
	}) => {
		const { container } = renderUI(
			<div className="h-[300px] overflow-auto scroll-pt-[40px]">
				<div className="h-[200px]" />
				<Lightbox photos={photos}>
					<LightboxTrigger index={0} className="size-24" />
				</Lightbox>
				<div className="h-[600px]" />
			</div>,
		)

		const box = present(container.firstElementChild, 'box') as HTMLElement

		// The thumbnail starts 20px under the bar that the padding names.
		box.scrollTo(0, 180)

		await frames()

		const top = box.getBoundingClientRect().top

		expect(thumbnail().getBoundingClientRect().top).toBeNear(top + 20, HALF_PIXEL)

		signal.throwIfAborted()

		const first = await raiseFrom(thumbnail(), { x: 48, y: 80 })

		expect(first.top).toBeNear(top + 40, HALF_PIXEL)
	})

	it('starts at the part of the thumbnail before the end scroll padding of its scroller', async () => {
		const { container } = renderUI(
			<div className="w-[200px] overflow-x-auto overflow-y-hidden scroll-pr-[40px]">
				<div className="flex w-[400px]">
					<div className="w-[120px] shrink-0" />
					<Lightbox photos={photos}>
						<LightboxTrigger index={0} className="size-24 shrink-0" />
					</Lightbox>
				</div>
			</div>,
		)

		const box = present(container.firstElementChild, 'box').getBoundingClientRect()

		const home = thumbnail().getBoundingClientRect()

		// The thumbnail ends 56px past the bar that the padding names, at 160px.
		const first = await raiseFrom(thumbnail(), { x: 10, y: 48 })

		expect(first).toMatchBox(
			{ left: home.left, top: home.top, right: box.left + 160, bottom: home.bottom },
			{ tolerance: HALF_PIXEL },
		)
	})

	it.for([
		{ axis: 'x', clip: 'overflow-x-clip', cut: false },
		{ axis: 'y', clip: 'overflow-y-clip', cut: true },
	])(
		'cuts the thumbnail only on the $axis axis of an ancestor that clips it',
		async ({ clip, cut }) => {
			const { container } = renderUI(
				<div className={`h-[40px] ${clip}`}>
					<Lightbox photos={photos}>
						<LightboxTrigger index={0} className="size-24" />
					</Lightbox>
				</div>,
			)

			const box = present(container.firstElementChild, 'box').getBoundingClientRect()

			const home = thumbnail().getBoundingClientRect()

			// The thumbnail is 96px tall, and goes 56px past the bottom of the ancestor.
			const first = await raiseFrom(thumbnail(), { x: 48, y: 20 })

			expect(first).toMatchBox(
				{
					left: home.left,
					top: home.top,
					right: home.right,
					bottom: cut ? box.bottom : home.bottom,
				},
				{ tolerance: HALF_PIXEL },
			)
		},
	)

	it('does not cut a thumbnail in a fixed box by an ancestor of that box', async () => {
		renderUI(
			<div className="h-[20px] overflow-hidden">
				<div className="fixed top-[200px] left-[20px]">
					<Lightbox photos={photos}>
						<LightboxTrigger index={0} className="size-24" />
					</Lightbox>
				</div>
			</div>,
		)

		const home = thumbnail().getBoundingClientRect()

		const first = await raiseFrom(thumbnail(), { x: 48, y: 48 })

		expect(first).toMatchBox(home, { tolerance: HALF_PIXEL })
	})

	it('starts at the thumbnail when the viewer is not at the top of the viewport', async () => {
		renderUI(
			<div className="pt-[120px]">
				<BreakpointFrame viewport className="h-[400px] w-[300px]">
					<Lightbox photos={photos}>
						<LightboxTrigger index={0} className="size-24" />
					</Lightbox>
				</BreakpointFrame>
			</div>,
		)

		const home = thumbnail().getBoundingClientRect()

		const first = await raiseFrom(thumbnail(), { x: 48, y: 48 })

		expect(first).toMatchBox(home, { tolerance: HALF_PIXEL })
	})
})
