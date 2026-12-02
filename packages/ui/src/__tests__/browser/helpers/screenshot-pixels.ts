import { page } from 'vitest/browser'

/** The RGBA pixels of a screenshot of `element`, as a canvas reads them. */
export async function screenshotPixels(element: HTMLElement): Promise<ImageData> {
	const image = new Image()

	image.src = `data:image/png;base64,${await page.screenshot({ element, save: false })}`

	await image.decode()

	const canvas = document.createElement('canvas')

	canvas.width = image.width

	canvas.height = image.height

	const ctx = canvas.getContext('2d')

	if (!ctx) throw new Error('expected a 2D context')

	ctx.drawImage(image, 0, 0)

	return ctx.getImageData(0, 0, image.width, image.height)
}
