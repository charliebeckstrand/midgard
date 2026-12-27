// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { prepareZXingModule, purgeZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { createBarcodeReader } from '../../components/barcode-scanner/barcode-reader'

// jsdom has no WebAssembly picture to decode. The browser check covers the decoder.
vi.mock('zxing-wasm/reader', () => ({
	prepareZXingModule: vi.fn(),
	purgeZXingModule: vi.fn(),
	readBarcodes: vi.fn(),
}))

const picture = { width: 1280, height: 720 }

beforeEach(() => {
	vi.mocked(readBarcodes).mockReset().mockResolvedValue([])

	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
		drawImage: () => {},
		getImageData: () => picture,
	} as never)
})

/** Reads one frame of a video of a width, with the texts that the decoder finds in it. */
function readFrame(width: number, ...texts: string[]) {
	vi.mocked(readBarcodes).mockResolvedValue(texts.map((text) => ({ text })) as never)

	const video = { videoWidth: width, videoHeight: 720 } as HTMLVideoElement

	return createBarcodeReader()(video)
}

it.each([
	['a UPC-A without the zero of the decoder', '0880882162313', '880882162313'],
	['an EAN-13 as it is', '5099902987613', '5099902987613'],
	['an EAN-8 as it is', '01234565', '01234565'],
])('gives %s', async (_, decoded, printed) => {
	expect(await readFrame(1280, decoded)).toBe(printed)

	expect(readBarcodes).toHaveBeenCalledWith(picture, expect.anything())
})

it('gives null for a frame with no barcode', async () => {
	expect(await readFrame(1280)).toBeNull()
})

it('decodes nothing before the video has a picture', async () => {
	expect(await readFrame(0, '5099902987613')).toBeNull()

	expect(readBarcodes).not.toHaveBeenCalled()
})

it('loads the decoder of the app again after a load that failed', async () => {
	const video = { videoWidth: 1280, videoHeight: 720 } as HTMLVideoElement

	vi.mocked(readBarcodes).mockRejectedValue(new Error('No decoder.'))

	vi.mocked(prepareZXingModule).mockClear()

	await expect(createBarcodeReader()(video)).rejects.toThrow('No decoder.')

	expect(purgeZXingModule).toHaveBeenCalledOnce()

	expect(prepareZXingModule).toHaveBeenCalledExactlyOnceWith({
		overrides: { locateFile: expect.any(Function) },
	})
})
