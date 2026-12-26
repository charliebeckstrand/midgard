import type { Srgb } from '../../../utilities/contrast'

/** The color that `layers` paint, the first at the bottom, as the browser blends them. */
export function painted(...layers: string[]): Srgb {
	const canvas = document.createElement('canvas')

	canvas.width = 1

	canvas.height = 1

	const context = canvas.getContext('2d')

	if (!context) throw new Error('No 2d context')

	for (const layer of layers) {
		context.fillStyle = layer

		context.fillRect(0, 0, 1, 1)
	}

	const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data

	return [red / 255, green / 255, blue / 255]
}
