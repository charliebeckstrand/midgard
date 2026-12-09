import type { CSSProperties } from 'react'
import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import type { LightboxPhoto } from '../../../components/lightbox'
import { Lightbox, LightboxTrigger } from '../../../components/lightbox'
import { renderUI } from '../../helpers'

/**
 * The box of a `LightboxTrigger` with no size class, in a grid cell that
 * stretches it. The server paints the final box, so the load of the
 * thumbnail, or its failure, does not move the layout. A photo with a size
 * takes its aspect ratio. A photo with none is square.
 *
 * Rides the real browser because jsdom lays nothing out.
 */

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1000"><rect width="1500" height="1000" fill="teal"/></svg>`

const src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`

/** An image that the browser cannot decode, so its thumbnail fails to load. */
const broken = 'data:image/png;base64,AAAA'

function render(photo: LightboxPhoto, style?: CSSProperties) {
	renderUI(
		<div style={{ display: 'grid', width: 300 }}>
			<Lightbox photos={[photo]}>
				<LightboxTrigger style={style} />
			</Lightbox>
		</div>,
	)
}

function box(photo: LightboxPhoto) {
	render(photo)

	return page.getByRole('button', { name: photo.alt })
}

/** The still placeholder that a thumbnail that fails leaves, with its box. */
async function failedBox(photo: LightboxPhoto, style?: CSSProperties) {
	render({ ...photo, src: broken }, style)

	// The button holds an image of the same name until the load fails.
	await expect.element(page.getByRole('button', { name: photo.alt })).not.toBeInTheDocument()

	return page.getByRole('img', { name: photo.alt }).element().getBoundingClientRect()
}

describe('LightboxTrigger box', () => {
	it('keeps a square box for a photo with no size, before and after its thumbnail loads', async () => {
		const trigger = box({ src, alt: 'Teal field' })

		const before = trigger.element().getBoundingClientRect()

		expect(before.width).toBe(300)

		expect(before.height).toBe(300)

		await expect.element(trigger).toBeEnabled()

		const after = trigger.element().getBoundingClientRect()

		expect(after.height).toBe(before.height)
	})

	it('takes the aspect ratio of a photo with a size before its thumbnail loads', () => {
		const trigger = box({ src, alt: 'Teal field', width: 1500, height: 1000 })

		const { width, height } = trigger.element().getBoundingClientRect()

		expect(width).toBe(300)

		expect(height).toBe(200)
	})

	it('keeps the square box of a photo with no size when its thumbnail fails', async () => {
		const { width, height } = await failedBox({ src, alt: 'Teal field' })

		expect(width).toBe(300)

		expect(height).toBe(300)
	})

	it('keeps the aspect ratio of a photo with a size when its thumbnail fails', async () => {
		const { width, height } = await failedBox({ src, alt: 'Teal field', width: 1500, height: 1000 })

		expect(width).toBe(300)

		expect(height).toBe(200)
	})
	it('keeps the style of the trigger on the placeholder of a thumbnail that fails', async () => {
		const { width, height } = await failedBox({ src, alt: 'Teal field' }, { width: 80 })

		expect(width).toBe(80)

		expect(height).toBe(80)
	})
})
