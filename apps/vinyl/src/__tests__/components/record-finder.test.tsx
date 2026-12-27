// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAlbum, fetchRelease, searchCatalog } from '../../api/catalog-api'
import type { BarcodeScannerProps } from '../../components/barcode-scanner'
import { HeaderFinder, RecordFinderProvider } from '../../components/record-finder'
// The press on a button starts the first load of the search, the scanner, and the
// drawer. A cold load can take longer than the budget of `findByRole`, so the file
// loads them at collection (CONVENTIONS §10.14).
import '../../components/record-finder/finder-panels'
import type { AlbumSearch } from '../../types'
import { makeAlbum, makePressing, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({
	fetchAlbum: vi.fn(),
	fetchRelease: vi.fn(),
	searchCatalog: vi.fn(),
}))

let scanner: BarcodeScannerProps

// The scanner needs a camera. Its own suite tests it.
vi.mock('../../components/barcode-scanner', () => ({
	BarcodeScanner: (props: BarcodeScannerProps) => {
		scanner = props

		return props.open ? <p>Camera</p> : null
	},
}))

const BARCODE = '880882162313'

const found = (...albums: AlbumSearch['albums']): AlbumSearch => ({ albums, partial: false })

beforeEach(() => {
	vi.mocked(searchCatalog).mockReset().mockResolvedValue(found(makeAlbum()))

	vi.mocked(fetchRelease)
		.mockReset()
		.mockImplementation(async (id) => makeRelease({ id }))

	vi.mocked(fetchAlbum).mockReset().mockResolvedValue(makeAlbum())
})

function setup() {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<RecordFinderProvider>
					<HeaderFinder />
				</RecordFinderProvider>
			</UIProvider>
		</QueryClientProvider>,
	)
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** Opens the search and types a text. */
async function search(text: string) {
	press('Search')

	const field = await screen.findByRole('combobox', { name: 'Search everywhere' })

	fireEvent.change(field, { target: { value: text } })

	return field
}

/** Opens the scanner and shows it a barcode. */
async function scan() {
	press('Scan')

	await screen.findByText('Camera')

	// The block gives no promise, so `act` does not wait for the answer of the catalog.
	await act(async () => {
		scanner.onScan(BARCODE)
	})
}

describe('the search', () => {
	it('lists the albums, and opens the one that the reader picks', async () => {
		setup()

		await search('rainbows ')

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		const drawer = await screen.findByRole('dialog', { name: 'In Rainbows' })

		expect(await within(drawer).findByText('15 Step')).toBeInTheDocument()

		expect(searchCatalog).toHaveBeenCalledExactlyOnceWith('rainbows', expect.anything())

		expect(fetchRelease).toHaveBeenCalledWith('united', expect.anything())
	})

	it('counts the pressings, unless the catalog left some out', async () => {
		setup()

		await search('rainbows')

		expect(await screen.findByText('Radiohead · 2007 · 1 pressing')).toBeInTheDocument()

		vi.mocked(searchCatalog).mockResolvedValue({ albums: [makeAlbum()], partial: true })

		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'radiohead' } })

		expect(await screen.findByText('Radiohead · 2007')).toBeInTheDocument()
	})

	it('takes no press on the albums of the last text while the reader types', async () => {
		setup()

		const field = await search('rainbows')

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		fireEvent.change(field, { target: { value: 'rumours' } })

		expect(album).toHaveAttribute('aria-disabled', 'true')
	})

	it('keeps the albums of the last text, with no press, until the next ones load', async () => {
		setup()

		const field = await search('rainbows')

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		vi.mocked(searchCatalog).mockReturnValue(new Promise(() => {}))

		fireEvent.change(field, { target: { value: 'rumours' } })

		await waitFor(() =>
			expect(searchCatalog).toHaveBeenLastCalledWith('rumours', expect.anything()),
		)

		expect(album).toBeInTheDocument()

		expect(album).toHaveAttribute('aria-disabled', 'true')
	})

	it('tells that the catalog is busy', async () => {
		vi.mocked(searchCatalog).mockRejectedValue(new Error('busy'))

		setup()

		await search('rainbows')

		expect(
			await screen.findByRole('option', { name: /MusicBrainz is busy\. ?Trying again/ }),
		).toBeInTheDocument()
	})

	it('opens the scanner', async () => {
		setup()

		press('Search')

		fireEvent.click(await screen.findByRole('option', { name: 'Scan a barcode' }))

		expect(await screen.findByText('Camera')).toBeInTheDocument()

		await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())

		expect(screen.getByText('Camera')).toBeInTheDocument()
	})

	it('opens with the keyboard before its code loads', async () => {
		setup()

		fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

		expect(await screen.findByRole('combobox')).toHaveValue('')
	})

	it('opens with the keyboard, and starts empty again', async () => {
		setup()

		await search('rainbows')

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Close' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

		expect(await screen.findByRole('combobox')).toHaveValue('')
	})
})

describe('a scan', () => {
	it('opens the album over the scanner, and holds the camera until it closes', async () => {
		setup()

		await scan()

		expect(await screen.findByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()

		expect(scanner).toMatchObject({ open: true, paused: true, finding: false })

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(scanner).toMatchObject({ open: true, paused: false })
	})

	it('shows each pressing that has the barcode', async () => {
		vi.mocked(searchCatalog).mockResolvedValue(
			found(makeAlbum({ pressings: [makePressing(), makePressing({ id: 'rainbo' })] })),
		)

		setup()

		await scan()

		const choices = await screen.findAllByRole('radio')

		expect(choices).toHaveLength(2)

		expect(choices[0]).toBeChecked()

		fireEvent.click(choices[1] as HTMLElement)

		await waitFor(() => expect(fetchRelease).toHaveBeenLastCalledWith('rainbo', expect.anything()))

		expect(fetchAlbum).not.toHaveBeenCalled()
	})

	it('goes on in the search when no record has the barcode', async () => {
		vi.mocked(searchCatalog).mockResolvedValue(found())

		setup()

		await scan()

		expect(await screen.findByRole('combobox')).toHaveValue(BARCODE)

		expect(
			await screen.findByRole('option', { name: /No record has this barcode/ }),
		).toBeInTheDocument()

		expect(scanner.open).toBe(false)

		fireEvent.click(screen.getByRole('option', { name: 'Scan again' }))

		expect(scanner.open).toBe(true)
	})

	it('goes on in the search at once when the catalog is busy', async () => {
		vi.mocked(searchCatalog).mockRejectedValue(new Error('busy'))

		setup()

		await scan()

		expect(await screen.findByRole('combobox')).toHaveValue(BARCODE)

		expect(await screen.findByRole('option', { name: /MusicBrainz is busy/ })).toBeInTheDocument()
	})

	it('goes on in the search when more than one album has the barcode', async () => {
		vi.mocked(searchCatalog).mockResolvedValue(
			found(makeAlbum(), makeAlbum({ id: 'disk-2', title: 'In Rainbows Disk 2' })),
		)

		setup()

		await scan()

		expect(await screen.findByRole('option', { name: /Disk 2/ })).toBeInTheDocument()
	})

	it('finds nothing for a barcode that the camera sees while the scanner closes', async () => {
		setup()

		press('Scan')

		await screen.findByText('Camera')

		// The scanner keeps the props of its last open render while it slides out.
		const { onScan } = scanner

		act(() => scanner.onOpenChange(false))

		await act(async () => onScan(BARCODE))

		expect(searchCatalog).not.toHaveBeenCalled()

		expect(scanner.finding).toBe(false)
	})

	it.each([
		['closes the scanner', () => act(() => scanner.onOpenChange(false))],
		[
			'opens the search with the keyboard',
			() => fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true }),
		],
	])('opens nothing after the reader %s', async (_, leave) => {
		let answer: (search: AlbumSearch) => void = () => {}

		vi.mocked(searchCatalog).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		setup()

		await scan()

		expect(scanner.finding).toBe(true)

		leave()

		await act(async () => answer(found(makeAlbum())))

		expect(screen.queryByRole('dialog', { name: 'In Rainbows' })).toBeNull()

		expect(scanner).toMatchObject({ open: false, finding: false })
	})
})
