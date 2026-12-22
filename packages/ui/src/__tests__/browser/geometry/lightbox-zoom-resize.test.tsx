import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { getSlot, present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { Gallery, fieldPhoto } from '../helpers/lightbox'

/**
 * A zoomed `Lightbox` photo covers the stage after the stage changes size, as
 * at the turn of a phone. The photo starts at another place on the new stage, so
 * the translation of the old stage would leave an empty band at one side.
 *
 * Rides the real browser because jsdom lays nothing out.
 */

const photo = fieldPhoto('teal')

describe('Lightbox zoom after a resize (real browser)', () => {
	beforeAll(() => page.viewport(1200, 500))

	it('covers the stage with a zoomed photo when the stage gets wider', async () => {
		renderUI(<Gallery photos={[photo]} reduced />)

		await userEvent.click(screen.getByRole('button', { name: photo.alt }))

		const viewer = getSlot(document, 'lightbox')

		viewer.style.width = '300px'

		// The largest scale, then a pan to the left edge of the photo.
		await userEvent.keyboard('{=>4/}{ArrowLeft>20/}')

		const image = present(document.querySelector('[data-offset="0"] img'), 'photo')

		expect(image.getBoundingClientRect().left).toBeNear(0, HALF_PIXEL)

		viewer.style.width = ''

		await expect.poll(() => image.getBoundingClientRect().left).toBeNear(0, HALF_PIXEL)

		expect(image.getBoundingClientRect().right).toBeGreaterThanOrEqual(1200)
	})
})
