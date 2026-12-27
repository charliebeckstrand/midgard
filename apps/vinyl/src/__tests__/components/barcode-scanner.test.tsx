// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import type { BarcodeScannerProps } from '../../components/barcode-scanner'
import { BarcodeScanner } from '../../components/barcode-scanner'

const BARCODE = '880882162313'

const read = vi.fn<() => Promise<string | null>>()

// The decoder is a WebAssembly module, and jsdom has no picture for it.
vi.mock('../../components/barcode-scanner/barcode-reader', () => ({
	createBarcodeReader: () => read,
}))

const stop = vi.fn()

const getUserMedia = vi.fn<() => Promise<MediaStream>>()

beforeEach(() => {
	read.mockReset().mockResolvedValue(null)

	stop.mockReset()

	getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop }] } as never)

	vi.stubGlobal('navigator', Object.assign(navigator, { mediaDevices: { getUserMedia } }))

	vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
})

function setup(props: Partial<BarcodeScannerProps> = {}) {
	const onScan = vi.fn()

	const scanner = (next: Partial<BarcodeScannerProps> = {}) => (
		<UIProvider>
			<BarcodeScanner
				open
				onOpenChange={() => {}}
				finding={false}
				paused={false}
				onScan={onScan}
				onSearch={() => {}}
				{...props}
				{...next}
			/>
		</UIProvider>
	)

	const { rerender } = render(scanner())

	return { onScan, change: (next: Partial<BarcodeScannerProps>) => rerender(scanner(next)) }
}

it('gives the barcode that the camera sees', async () => {
	read.mockResolvedValueOnce(null).mockResolvedValue(BARCODE)

	const { onScan } = setup()

	expect(await screen.findByText('Point the camera at the barcode')).toBeInTheDocument()

	await waitFor(() => expect(onScan).toHaveBeenCalledExactlyOnceWith(BARCODE))
})

it('shows what the page puts under the picture', () => {
	setup({ children: <p>In Rainbows</p> })

	expect(screen.getByText('In Rainbows')).toBeInTheDocument()
})

it('goes to the search on a press', () => {
	const onSearch = vi.fn()

	setup({ onSearch })

	fireEvent.click(screen.getByRole('button', { name: 'Search instead' }))

	expect(onSearch).toHaveBeenCalledOnce()
})

it('reads on after a barcode that the page refuses', async () => {
	read.mockResolvedValueOnce(BARCODE).mockResolvedValue('5099902987613')

	const { onScan } = setup()

	await waitFor(() => expect(onScan.mock.calls).toEqual([[BARCODE], ['5099902987613']]))
})

it('gives the same barcode again when the reader comes back before the scanner is gone', async () => {
	read.mockResolvedValue(BARCODE)

	const { onScan, change } = setup()

	await waitFor(() => expect(onScan).toHaveBeenCalledOnce())

	change({ open: false })

	expect(screen.getByLabelText('Camera')).toBeInTheDocument()

	change({ open: true })

	await waitFor(() => expect(onScan).toHaveBeenCalledTimes(2))
})

it('reads nothing while a record covers it', async () => {
	setup({ paused: true })

	await screen.findByText('Point the camera at the barcode')

	expect(read).not.toHaveBeenCalled()
})

it('tells that it finds the record', async () => {
	setup({ finding: true })

	expect(await screen.findByText('Finding the record')).toBeInTheDocument()
})

it.each([
	['Allow the camera to scan', new DOMException('No.', 'NotAllowedError')],
	['No camera here', new DOMException('No.', 'NotFoundError')],
	["Couldn't start the scanner", new DOMException('No.', 'NotReadableError')],
])('says "%s" when the camera does not start', async (hint, error) => {
	getUserMedia.mockRejectedValue(error)

	setup()

	expect(await screen.findByText(hint)).toBeInTheDocument()
})

it('says so when the decoder does not load', async () => {
	read.mockRejectedValue(new Error('No decoder.'))

	setup()

	expect(await screen.findByText("Couldn't start the scanner")).toBeInTheDocument()

	expect(screen.getByLabelText('Camera')).toHaveClass('hidden')
})

it('turns the camera off when it closes', async () => {
	const { change } = setup()

	await screen.findByText('Point the camera at the barcode')

	expect(stop).not.toHaveBeenCalled()

	change({ open: false })

	await waitFor(() => expect(stop).toHaveBeenCalledOnce())
})

it('turns off a camera that the reader allows after they leave', async () => {
	let allow: (stream: MediaStream) => void = () => {}

	getUserMedia.mockReturnValue(
		new Promise((resolve) => {
			allow = resolve
		}),
	)

	const { change } = setup()

	await waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce())

	change({ open: false })

	await waitFor(() => expect(screen.queryByLabelText('Camera')).toBeNull())

	allow({ getTracks: () => [{ stop }] } as never)

	await waitFor(() => expect(stop).toHaveBeenCalledOnce())
})
