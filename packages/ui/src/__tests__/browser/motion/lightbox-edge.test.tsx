import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import { Lightbox, LightboxEdge } from '../../../components/lightbox'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { fieldPhoto } from '../helpers/lightbox'

/**
 * The moves of a `LightboxEdge` and of the photo: the edge comes out and goes back while the two
 * fly, and it waits for a photo that fades in.
 *
 * Rides the real browser because jsdom runs no animation.
 */

beforeAll(() => page.viewport(1280, 800))

const nextFrame = () => new Promise(requestAnimationFrame)

/** The viewer with an edge, closed with an `index` of `null`. */
const viewer = (index: number | null, thumbnail?: HTMLImageElement) => (
	<Lightbox
		photos={[fieldPhoto('white')]}
		index={index}
		details={{
			thumbnail,
			fallback: 'No photo',
			content: (
				<LightboxEdge>
					<span>Record</span>
				</LightboxEdge>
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

	const read = () => {
		const box = edge.getBoundingClientRect()

		const { right, width } = photo.getBoundingClientRect()

		return {
			/** How far the content is behind the photo, from 0 to 1. */
			hidden: (box.left - content.getBoundingClientRect().left) / box.width,
			/** The space between the photo and the edge. */
			gap: box.left - right,
			width,
		}
	}

	return { stage, edge, read }
}

it('comes out and goes back while it flies with the photo', async () => {
	const thumbnail = document.createElement('img')

	thumbnail.style.cssText = 'position: fixed; inset: 0 auto auto 0; width: 40px; height: 40px'

	document.body.append(thumbnail)

	onTestFinished(() => thumbnail.remove())

	const { rerender } = renderUI(viewer(0, thumbnail))

	const { edge, read } = getMoves()

	const first = read()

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

	for (const moves of [opening, closing]) {
		// The record is on its way while the photo flies, and no frame has a space between the two.
		expect(
			moves.filter(({ hidden, width }) => hidden > 0 && hidden < 1 && width < rest).length,
		).toBeGreaterThan(1)

		for (const { gap } of moves) expect(gap).toBeNear(0, 1)
	}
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
