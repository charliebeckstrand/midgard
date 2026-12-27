import { prepareZXingModule, purgeZXingModule, readBarcodes } from 'zxing-wasm/reader'

// By default, the decoder comes from a CDN. The app serves its own copy, so no
// other site takes part in a scan.
const DECODER = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href

function prepareDecoder(): void {
	prepareZXingModule({ overrides: { locateFile: () => DECODER } })
}

prepareDecoder()

/** The digits as the sleeve prints them. The decoder gives a UPC-A of 12 digits a zero in front. */
function printedDigits(text: string): string {
	return text.length === 13 && text.startsWith('0') ? text.slice(1) : text
}

/**
 * Makes a reader of the barcode on a sleeve in a frame of a video. It resolves
 * to the digits of the barcode, or to `null` for a frame with none.
 */
export function createBarcodeReader(): (video: HTMLVideoElement) => Promise<string | null> {
	const canvas = document.createElement('canvas')

	const context = canvas.getContext('2d', { willReadFrequently: true })

	return async (video) => {
		const { videoWidth: width, videoHeight: height } = video

		if (context === null || width === 0) return null

		canvas.width = width

		canvas.height = height

		context.drawImage(video, 0, 0)

		const [barcode] = await readBarcodes(context.getImageData(0, 0, width, height), {
			formats: ['EAN13', 'UPCA', 'EAN8'],
			maxNumberOfSymbols: 1,
		}).catch((error: unknown) => {
			// The library keeps a load that failed, so the next scan would fail too.
			purgeZXingModule()

			prepareDecoder()

			throw error
		})

		return barcode === undefined ? null : printedDigits(barcode.text)
	}
}
