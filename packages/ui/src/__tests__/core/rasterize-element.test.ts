import { describe, expect, it, vi } from 'vitest'
import { drawClone } from '../../core/rasterize-element'

/** An `Image` that fails to load, so a raster stops after it asks for its fonts. */
class FailingImage extends EventTarget {
	decoding = ''

	set src(_value: string) {
		queueMicrotask(() => this.dispatchEvent(new Event('error')))
	}
}

describe('drawClone', () => {
	it('asks for the basic and the latin face of the ui font, so accented letters keep the font', async () => {
		const fetched: string[] = []

		// Each load fails, so the raster keeps no font rule for a later case.
		vi.stubGlobal('fetch', async (url: URL) => {
			fetched.push(url.pathname.split('/').at(-1) ?? '')

			return new Response(null, { status: 404 })
		})

		vi.stubGlobal('Image', FailingImage)

		const box = { x: 0, y: 0, width: 10, height: 10 }

		await expect(drawClone(document.createElement('div'), box, 'image/png', null)).rejects.toThrow()

		expect(fetched.toSorted()).toEqual([
			'google-sans-flex-basic.woff2',
			'google-sans-flex-latin.woff2',
		])
	})
})
