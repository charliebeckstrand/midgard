import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import { Lightbox, LightboxEdge } from '../../../components/lightbox'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { fieldPhoto } from '../helpers/lightbox'

/**
 * The order of the moves of a `LightboxEdge` and of the photo: the photo lands before the
 * edge comes out, and the edge goes back while the two fly to the thumbnail.
 *
 * Rides the real browser because jsdom runs no animation.
 */

beforeAll(() => page.viewport(1280, 800))

const nextFrame = () => new Promise(requestAnimationFrame)

it('comes out after the photo lands, and goes back while it flies with the photo', async () => {
	const thumbnail = document.createElement('img')

	thumbnail.style.cssText = 'position: fixed; inset: 0 auto auto 0; width: 40px; height: 40px'

	document.body.append(thumbnail)

	onTestFinished(() => thumbnail.remove())

	const viewer = (index: number | null) => (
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

	const { rerender } = renderUI(viewer(0))

	const stage = getSlot(document, 'lightbox-stage')

	const clip = present(stage.querySelector('[data-offset="0"]'), 'the clip of the photo')

	const edge = getSlot(document, 'lightbox-edge')

	const content = present(edge.firstElementChild, 'the content of the edge')

	/** How far the content is behind the photo, from 0 to 1. */
	const hidden = () =>
		(edge.getBoundingClientRect().left - content.getBoundingClientRect().left) /
		edge.getBoundingClientRect().width

	while (stage.hasAttribute('data-rising')) {
		expect(screen.getByText('Record')).not.toBeVisible()

		await nextFrame()
	}

	expect(hidden()).toBeGreaterThan(0.5)

	await expect.poll(hidden).toBe(0)

	const rest = clip.getBoundingClientRect().width

	rerender(viewer(null))

	const moves: { hidden: number; gap: number; isHome: boolean }[] = []

	while (edge.isConnected) {
		const photo = clip.getBoundingClientRect()

		moves.push({
			hidden: hidden(),
			gap: edge.getBoundingClientRect().left - photo.right,
			isHome: photo.width === rest,
		})

		await nextFrame()
	}

	// The record is on its way while the photo flies, and no frame has a space between the two.
	expect(
		moves.filter((move) => move.hidden > 0 && move.hidden < 1 && !move.isHome).length,
	).toBeGreaterThan(1)

	for (const { gap } of moves) expect(gap).toBeNear(0, 1)
})
