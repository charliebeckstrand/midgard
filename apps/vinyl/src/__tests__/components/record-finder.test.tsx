// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { withFakeTimeouts } from 'shared/testing/fake-timeouts'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAlbum, fetchRelease, fetchReleaseAhead, searchCatalog } from '../../api/catalog-api'
import { createRecord, removeRecords } from '../../api/records-api'
import type { BarcodeScannerProps } from '../../components/barcode-scanner'
import { HeaderFinder, RecordFinderProvider, StartFinder } from '../../components/record-finder'
// The press on a button starts the first load of the search, the scanner, and the
// viewer. A cold load can take longer than the budget of `findByRole`, so the file
// loads them at collection (CONVENTIONS §10.14).
import '../../components/record-finder/finder-panels'
import '../../components/record-finder/shared-panels'
import { folderKeys } from '../../queries/folders-queries'
import { recordKeys } from '../../queries/records-queries'
import type { Album, VinylRecord } from '../../types'
import { FOLDERS, makeAlbum, makeCover, makePressing, makeRecord, makeRelease } from '../fixtures'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../../api/catalog-api', () => ({
	fetchAlbum: vi.fn(),
	fetchRelease: vi.fn(),
	fetchReleaseAhead: vi.fn(),
	searchCatalog: vi.fn(),
}))

vi.mock('../../api/records-api', () => ({
	createRecord: vi.fn(),
	removeRecords: vi.fn(),
}))

let scanner: BarcodeScannerProps

// The scanner needs a camera. Its own suite tests it.
vi.mock('../../components/barcode-scanner', () => ({
	BarcodeScanner: (props: BarcodeScannerProps) => {
		scanner = props

		return props.open ? (
			<div>
				<p>Camera</p>
				{props.children}
			</div>
		) : null
	},
}))

const BARCODE = '880882162313'

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(searchCatalog).mockReset().mockResolvedValue([makeAlbum()])

	vi.mocked(fetchRelease)
		.mockReset()
		.mockImplementation(async (id) => makeRelease({ id }))

	vi.mocked(fetchReleaseAhead)
		.mockReset()
		.mockImplementation(async (id) => makeRelease({ id }))

	vi.mocked(fetchAlbum).mockReset().mockResolvedValue(makeAlbum())

	vi.mocked(createRecord).mockReset().mockResolvedValue('r1')

	vi.mocked(removeRecords).mockReset().mockResolvedValue()
})

function setup(buttons = <StartFinder />, held: VinylRecord[] | null = []) {
	const client = new QueryClient()

	if (held) client.setQueryData(recordKeys.list, held)

	client.setQueryData(folderKeys.list, FOLDERS)

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<RecordFinderProvider>{buttons}</RecordFinderProvider>
			</UIProvider>
		</QueryClientProvider>,
	)
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** Opens the search of every record. */
async function openSearch() {
	press('Search')

	fireEvent.click(await screen.findByRole('radio', { name: 'Everywhere' }))

	return screen.findByRole('combobox', { name: 'Search' })
}

/** The ripple in the field, which shows while the rows are still to come. */
const getRipple = () => document.querySelector('[data-slot="loading-ripple"]')

/** Types the text and advances only the typing delay. The panel opens and the results load on the real clock. */
function typeAndSettle(field: HTMLElement, text: string, signal: AbortSignal) {
	signal.throwIfAborted()
	withFakeTimeouts(() => {
		fireEvent.change(field, { target: { value: text } })

		act(() => vi.advanceTimersByTime(400))
	})
}

async function search(text: string, signal: AbortSignal) {
	const field = await openSearch()

	typeAndSettle(field, text, signal)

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

it('opens the search and the scanner from an empty collection', async () => {
	setup(<StartFinder />)

	press('Scan')

	expect(await screen.findByText('Camera')).toBeInTheDocument()

	press('Search')

	expect(await screen.findByRole('combobox', { name: 'Search' })).toBeInTheDocument()
})

describe('the search', () => {
	it('waits 400 ms from the last edit and asks only for the latest text', async ({ signal }) => {
		setup()

		const field = await openSearch()

		signal.throwIfAborted()
		withFakeTimeouts(() => {
			fireEvent.change(field, { target: { value: 'rumours' } })

			act(() => vi.advanceTimersByTime(399))

			expect(searchCatalog).not.toHaveBeenCalled()

			fireEvent.change(field, { target: { value: ' rainbows ' } })

			// The first deadline passes, but the replacement still has 1 ms to go.
			act(() => vi.advanceTimersByTime(399))

			expect(searchCatalog).not.toHaveBeenCalled()

			act(() => vi.advanceTimersByTime(1))
		})

		expect(searchCatalog).toHaveBeenCalledExactlyOnceWith('rainbows', expect.anything())

		expect(await screen.findByRole('option', { name: /In Rainbows/ })).toBeInTheDocument()
	})

	it('lists the albums, and shows the one that the reader picks over the results', async ({
		signal,
	}) => {
		setup()

		await search('rainbows ', signal)

		const panel = screen.getByRole('dialog')

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		const viewer = screen.getByRole('dialog', { name: 'In Rainbows' })
		expect(viewer).toHaveAttribute('data-slot', 'lightbox')

		expect(panel).toBeInTheDocument()

		expect(await within(viewer).findByText('15 Step')).toBeInTheDocument()

		expect(screen.queryByRole('combobox', { name: 'Search' })).toBeNull()

		expect(searchCatalog).toHaveBeenCalledExactlyOnceWith('rainbows', expect.anything())

		expect(fetchRelease).toHaveBeenCalledWith('united', expect.anything())
	})

	it('goes back from an album to the same results', async ({ signal }) => {
		vi.mocked(searchCatalog).mockResolvedValue([makeAlbum({ cover: makeCover('album') })])

		setup()

		await search('rainbows', signal)

		const row = await screen.findByRole('option', { name: /In Rainbows/ })
		const cover = row.querySelector('img')

		fireEvent.click(row)

		expect(cover?.style.visibility).toBe('hidden')

		expect(screen.getByRole('heading', { name: 'In Rainbows' })).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(cover?.style.visibility).toBe(''))

		expect(screen.getByRole('combobox', { name: 'Search' })).toHaveValue('rainbows')

		expect(screen.getByRole('option', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull()

		expect(searchCatalog).toHaveBeenCalledOnce()
	})

	it('gives the title, the artist, and the year each a line', async ({ signal }) => {
		vi.mocked(searchCatalog).mockResolvedValue([
			makeAlbum(),
			makeAlbum({ id: 'undated', title: 'Undated', year: undefined }),
		])

		setup()

		await search('rainbows', signal)

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		expect(within(album).getByText('Radiohead')).toBeInTheDocument()

		expect(within(album).getByText('2007')).toBeInTheDocument()

		expect(screen.getByRole('option', { name: /Undated/ }).textContent).toBe('UndatedRadiohead')
	})

	it('marks an album that the collection holds', async ({ signal }) => {
		vi.mocked(searchCatalog).mockResolvedValue([
			makeAlbum(),
			makeAlbum({ id: 'other', title: 'Kid A' }),
		])

		setup(<HeaderFinder />, [makeRecord()])

		await search('radiohead', signal)

		const mark = await screen.findByRole('img', { name: 'In your collection' })

		expect(mark.closest('[role="option"]')).toHaveTextContent('In Rainbows')
	})

	it('stays on an album that the reader adds', async ({ signal }) => {
		setup()

		await search('rainbows', signal)

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		fireEvent.click(add)

		expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument()

		expect(screen.getByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()
	})

	it('takes no press on the albums of the last text while the reader types', async ({ signal }) => {
		setup()

		const field = await search('rainbows', signal)

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		fireEvent.change(field, { target: { value: 'rumours' } })

		expect(album).toHaveAttribute('aria-disabled', 'true')
	})

	it('keeps the albums of the last text, with no press, until the next ones load', async ({
		signal,
	}) => {
		setup()

		const field = await search('rainbows', signal)

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		signal.throwIfAborted()
		vi.mocked(searchCatalog).mockReturnValue(new Promise(() => {}))

		typeAndSettle(field, 'rumours', signal)

		expect(searchCatalog).toHaveBeenLastCalledWith('rumours', expect.anything())

		expect(album).toBeInTheDocument()

		expect(album).toHaveAttribute('aria-disabled', 'true')
	})

	it('offers no press before the first albums load, so Enter opens nothing', async ({ signal }) => {
		vi.mocked(searchCatalog).mockReturnValue(new Promise(() => {}))

		setup()

		await search('rainbows', signal)

		expect(searchCatalog).toHaveBeenCalled()

		expect(getRipple()).toBeInTheDocument()

		expect(screen.queryByRole('option')).toBeNull()

		expect(screen.queryByText('No results')).toBeNull()
	})

	it('waits with no connection, and does not say that it found nothing', async ({ signal }) => {
		onlineManager.setOnline(false)

		try {
			setup()

			await search('rainbows', signal)

			expect(searchCatalog).not.toHaveBeenCalled()

			expect(getRipple()).toBeInTheDocument()

			expect(screen.queryByText('No results')).toBeNull()
		} finally {
			onlineManager.setOnline(true)
		}
	})

	it('lists nothing until the reader types', async () => {
		setup()

		press('Search')

		await screen.findByRole('combobox')

		expect(screen.queryByRole('option')).toBeNull()
	})

	it('reads the tracks of the pressing that an album under the mouse opens on', async ({
		signal,
	}) => {
		setup()

		await search('rainbows', signal)

		const row = await screen.findByRole('option', { name: /In Rainbows/ })

		fireEvent.pointerEnter(row)

		await waitFor(() => expect(fetchReleaseAhead).toHaveBeenCalled())

		const [id] = vi.mocked(fetchReleaseAhead).mock.lastCall ?? []

		fireEvent.click(row)

		expect(await screen.findByRole('list', { name: 'Side A' })).toBeInTheDocument()

		expect(makeAlbum().pressings.map((pressing) => pressing.id)).toContain(id)

		expect(fetchRelease).not.toHaveBeenCalled()
	})

	it('empties the field and the results with the clear button', async ({ signal }) => {
		setup()

		const field = await search('rainbows', signal)

		await screen.findByRole('option', { name: /In Rainbows/ })

		press('Clear')

		expect(field).toHaveValue('')

		await waitFor(() => expect(screen.queryByRole('option')).toBeNull())
	})

	it('lists the albums alone', async ({ signal }) => {
		setup()

		await search('rainbows', signal)

		await screen.findByRole('option', { name: /In Rainbows/ })

		expect(screen.getAllByRole('option')).toHaveLength(1)

		// The foot of the page has the credit of Discogs.
		expect(screen.queryByText(/Data provided by/)).toBeNull()
	})

	it('announces a catalog failure after a search that found albums, and searches again on Retry', async ({
		signal,
	}) => {
		let answer = () => {}

		vi.mocked(searchCatalog)
			.mockResolvedValueOnce([makeAlbum()])
			.mockRejectedValueOnce(new RequestError('Refused.', 422))
			.mockReturnValueOnce(
				new Promise((resolve) => {
					answer = () => resolve([makeAlbum({ title: 'Rumours' })])
				}),
			)

		setup()

		const field = await search('rainbows', signal)

		await screen.findByRole('option', { name: /In Rainbows/ })

		typeAndSettle(field, 'rumours', signal)

		const retry = await screen.findByRole('option', { name: 'Retry' })

		expect(
			await screen.findByText("Couldn't search Discogs.", {
				selector: '[aria-live="polite"]',
			}),
		).toBeInTheDocument()

		expect(field).toHaveValue('rumours')

		expect(field).not.toBeInvalid()

		fireEvent.click(retry)

		// The albums of the earlier search do not come back while the new one runs.
		await waitFor(() => expect(getRipple()).toBeInTheDocument())

		expect(screen.queryByRole('option', { name: /In Rainbows/ })).toBeNull()

		answer()

		expect(await screen.findByRole('option', { name: /Rumours/ })).toBeInTheDocument()

		expect(searchCatalog).toHaveBeenCalledTimes(3)
	})

	it('announces a busy catalog and leaves the next search to the loading indicator', async ({
		signal,
	}) => {
		vi.mocked(searchCatalog)
			.mockRejectedValueOnce(new Error('busy'))
			.mockReturnValue(new Promise(() => {}))

		setup()

		const field = await search('rainbows', signal)

		expect(
			await screen.findByRole('option', { name: /Discogs is busy\. ?Trying again/ }),
		).toBeInTheDocument()

		expect(screen.getAllByRole('option')).toHaveLength(1)

		await screen.findByText('Discogs is busy. Trying again in a few seconds.', {
			selector: '[aria-live="polite"]',
		})

		typeAndSettle(field, 'rumours', signal)

		await waitFor(() => expect(screen.queryByRole('option')).toBeNull())

		expect(getRipple()).toBeInTheDocument()
	})

	it('opens the scanner', async () => {
		setup()

		press('Search')

		fireEvent.click(await screen.findByRole('button', { name: 'Scan a barcode' }))

		expect(await screen.findByText('Camera')).toBeInTheDocument()

		await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())

		expect(screen.getByText('Camera')).toBeInTheDocument()
	})

	it('has the scanner in the field of every record, and not in that of the collection', async () => {
		setup()

		press('Search')

		const field = (await screen.findByRole('combobox')).closest(
			'[data-slot="command-palette-search"]',
		)

		expect(field).toContainElement(screen.getByRole('button', { name: 'Scan a barcode' }))

		fireEvent.click(screen.getByRole('radio', { name: 'Your collection' }))

		expect(screen.queryByRole('button', { name: 'Scan a barcode' })).toBeNull()
	})

	it('opens with the keyboard before its code loads', async () => {
		setup()

		fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

		expect(await screen.findByRole('combobox')).toHaveValue('')
	})

	it('opens with the keyboard, and starts empty again', async ({ signal }) => {
		setup()

		await search('rainbows', signal)

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
		const input = await screen.findByRole('combobox')
		fireEvent.keyDown(input, { key: 'Escape' })
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

		expect(await screen.findByRole('combobox')).toHaveValue('')
	})
})

describe('a scan', () => {
	it('opens the album over the scanner, and holds the camera until it closes', async () => {
		const cover = makeCover('scan')

		vi.mocked(searchCatalog).mockResolvedValue([makeAlbum({ cover })])

		setup()

		await scan()

		const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })
		expect(viewer).toHaveAttribute('data-slot', 'lightbox')

		expect(await within(viewer).findByText('15 Step')).toBeInTheDocument()

		expect(within(viewer).getByRole('img', { name: 'Cover of In Rainbows' })).toHaveAttribute(
			'src',
			cover.url,
		)

		expect(scanner).toMatchObject({ open: true, paused: true, finding: false })

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(scanner).toMatchObject({ open: true, paused: false })
	})

	it('goes back to the camera after an add, with the record in a card that can take it back', async () => {
		setup()

		await scan()

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		fireEvent.click(add)

		await waitFor(() => expect(scanner).toMatchObject({ open: true, paused: false }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(screen.getByText('In Rainbows')).toBeInTheDocument()

		expect(screen.getByText('Added')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

		await waitFor(() => expect(screen.queryByText('Added')).toBeNull())

		expect(removeRecords).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ id: 'r1' })])
	})

	it('starts the next visit to the scanner with no card', async () => {
		setup()

		await scan()

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		fireEvent.click(add)

		expect(await screen.findByText('Added')).toBeInTheDocument()

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		act(() => scanner.onOpenChange(false))

		press('Scan')

		expect(await screen.findByText('Camera')).toBeInTheDocument()

		expect(screen.queryByText('Added')).toBeNull()
	})

	it('starts the next visit with no card when an add ends after the artist link', async () => {
		let answer: (id: string) => void = () => {}

		vi.mocked(createRecord).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		setup(<StartFinder />, [makeRecord({ id: 'other', releaseId: 'other' })])

		await scan()

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		fireEvent.click(add)

		await waitFor(() => expect(createRecord).toHaveBeenCalledOnce())

		fireEvent.click(screen.getByRole('link', { name: 'Radiohead' }))

		await act(async () => answer('r1'))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		press('Scan')

		expect(await screen.findByText('Camera')).toBeInTheDocument()

		expect(screen.queryByText('Added')).toBeNull()
	})

	it('goes from an album to the record that the collection has', async () => {
		setup(<StartFinder />, [makeRecord({ id: 'other', releaseId: 'other' })])

		await scan()

		fireEvent.click(await screen.findByRole('link', { name: 'You own another' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(scanner.open).toBe(false)

		expect(window.location.search).toBe('?record=other')
	})

	it('lists only the pressings that have the barcode', async () => {
		const pressings = [
			makePressing({ note: 'red vinyl' }),
			makePressing({ id: 'rainbo', note: 'clear' }),
		]

		vi.mocked(searchCatalog).mockResolvedValue([makeAlbum({ pressings })])

		setup()

		await scan()

		const field = await screen.findByRole('combobox', { name: 'Pressing' })

		expect(field).toHaveTextContent('Red vinyl')

		expect(field).toHaveAccessibleDescription(/More than one has this barcode\./)

		fireEvent.click(field)

		// In jsdom, an open list hides itself with the viewer, so its text finds an option.
		fireEvent.click(await screen.findByText('Clear'))

		expect(screen.queryByText('Loading pressings')).toBeNull()

		await waitFor(() => expect(fetchRelease).toHaveBeenLastCalledWith('rainbo', expect.anything()))

		expect(fetchAlbum).not.toHaveBeenCalled()
	})

	it('goes on in the search when no record has the barcode', async () => {
		vi.mocked(searchCatalog).mockResolvedValue([])

		setup()

		await scan()

		expect(await screen.findByRole('combobox')).toHaveValue(BARCODE)

		expect(
			await screen.findByRole('option', { name: /No record has this barcode/ }),
		).toBeInTheDocument()

		expect(scanner.open).toBe(false)

		fireEvent.click(screen.getByRole('button', { name: 'Scan a barcode' }))

		expect(scanner.open).toBe(true)
	})

	it('goes on in the search at once when the catalog is busy', async () => {
		vi.mocked(searchCatalog).mockRejectedValue(new Error('busy'))

		setup()

		await scan()

		expect(await screen.findByRole('combobox')).toHaveValue(BARCODE)

		expect(await screen.findByRole('option', { name: /Discogs is busy/ })).toBeInTheDocument()
	})

	it('goes on in the search when more than one album has the barcode', async () => {
		vi.mocked(searchCatalog).mockResolvedValue([
			makeAlbum(),
			makeAlbum({ id: 'disk-2', title: 'In Rainbows Disk 2' }),
		])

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
		let answer: (albums: Album[]) => void = () => {}

		vi.mocked(searchCatalog).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		setup()

		await scan()

		expect(scanner.finding).toBe(true)

		expect(searchCatalog).toHaveBeenCalledOnce()

		leave()

		expect(vi.mocked(searchCatalog).mock.lastCall?.[1]?.aborted).toBe(true)

		await act(async () => answer([makeAlbum()]))

		expect(screen.queryByRole('dialog', { name: 'In Rainbows' })).toBeNull()

		expect(scanner).toMatchObject({ open: false, finding: false })
	})

	it('drops the album of the scan when the shortcut opens the search over it', async ({
		signal,
	}) => {
		setup()

		await scan()

		expect(await screen.findByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()

		expect(scanner.paused).toBe(true)

		fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

		const field = await screen.findByRole('combobox', { name: 'Search' })

		await waitFor(() => expect(screen.queryByRole('dialog', { name: 'In Rainbows' })).toBeNull())

		vi.mocked(searchCatalog).mockResolvedValue([makeAlbum({ id: 'other', title: 'Rumours' })])

		typeAndSettle(field, 'rumours', signal)

		fireEvent.click(await screen.findByRole('option', { name: /Rumours/ }))

		expect(screen.getByRole('dialog', { name: 'Rumours' })).toBeInTheDocument()

		// One press closes the album of the search.
		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Rumours' })).toBeNull())

		expect(scanner.paused).toBe(false)
	})
})

it('shows the record of the collection in the search, from its album', async ({ signal }) => {
	setup(<HeaderFinder />, [makeRecord()])

	await search('rainbows', signal)

	fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

	fireEvent.click(await screen.findByRole('link', { name: 'In your collection' }))

	expect(await screen.findByRole('button', { name: 'Record actions' })).toBeInTheDocument()

	// The page under the search opens no viewer.
	expect(window.location.search).toBe('')

	fireEvent.click(screen.getByRole('button', { name: 'Close' }))

	expect(screen.getByRole('combobox', { name: 'Search' })).toHaveValue('rainbows')
})

describe('the search of the collection', () => {
	async function searchCollection(text: string) {
		press('Search')

		const field = await screen.findByRole('combobox', { name: 'Search collection' })

		fireEvent.change(field, { target: { value: text } })
	}

	const kidA = makeRecord({ id: 'r2', title: 'Kid A', cover: undefined, releasedOn: '2000' })

	it('lists the records at once, and shows the one that the reader picks', async () => {
		setup(<HeaderFinder />, [makeRecord(), kidA])

		await searchCollection('kid')

		const field = screen.getByRole('combobox', { name: 'Search collection' })

		expect(field).toHaveValue('kid')

		const record = await screen.findByRole('option', { name: /Kid A/ })

		await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))

		expect(within(record).getByText('2000')).toBeInTheDocument()

		fireEvent.click(record)

		expect(await screen.findByRole('dialog', { name: 'Kid A' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Record actions' })).toBeInTheDocument()

		// The page under the search opens no viewer.
		expect(window.location.search).toBe('')

		expect(searchCatalog).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(screen.getByRole('combobox', { name: 'Search collection' })).toHaveValue('kid')
	})

	it('shows the color only of an album in two colors', async () => {
		setup(<HeaderFinder />, [
			makeRecord({ id: 'red', color: 'Red' }),
			makeRecord({ id: 'blue', color: 'Blue' }),
			{ ...kidA, albumId: 'kid-a', color: 'Green' },
		])

		await searchCollection('radiohead')

		await screen.findByRole('option', { name: /Kid A/ })

		expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
			'In RainbowsRadioheadRed',
			'In RainbowsRadioheadBlue',
			'Kid ARadiohead2000',
		])
	})

	it('goes back to the results after the reader removes the record', async () => {
		setup(<HeaderFinder />, [makeRecord(), kidA])

		await searchCollection('radiohead')

		fireEvent.click(await screen.findByRole('option', { name: /Kid A/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Record actions' }))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }))

		fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))

		await waitFor(() => expect(removeRecords).toHaveBeenCalledExactlyOnceWith([kidA]))

		expect(await screen.findByRole('combobox', { name: 'Search collection' })).toBeInTheDocument()

		await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
	})

	it('has the tracks of the record under the mouse before the reader opens it', async () => {
		setup(
			<HeaderFinder />,
			[makeRecord(), kidA].map((one) => ({ ...one, releaseId: `rel-${one.id}` })),
		)

		await searchCollection('radiohead')

		const row = await screen.findByRole('option', { name: /Kid A/ })

		fireEvent.pointerEnter(row)

		await waitFor(() => expect(fetchReleaseAhead).toHaveBeenLastCalledWith('rel-r2', undefined))

		fireEvent.click(row)

		expect(await screen.findByRole('list', { name: 'Side A' })).toBeInTheDocument()

		expect(fetchRelease).not.toHaveBeenCalled()
	})

	it('reads the tracks of the highlighted record, and not of each one that the keys pass', async () => {
		const records = ['a', 'b', 'c', 'd'].map((id) =>
			makeRecord({ id, title: `Album ${id}`, releaseId: `rel-${id}`, cover: undefined }),
		)

		setup(<HeaderFinder />, records)

		await searchCollection('album')

		await waitFor(() => expect(fetchReleaseAhead).toHaveBeenCalledOnce())

		const field = screen.getByRole('combobox')

		for (let step = 0; step < 3; step += 1) fireEvent.keyDown(field, { key: 'ArrowDown' })

		await waitFor(() => expect(fetchReleaseAhead).toHaveBeenCalledTimes(2))

		const highlighted = document.getElementById(field.getAttribute('aria-activedescendant') ?? '')

		const id = highlighted?.textContent?.match(/Album (.)/)?.[1]

		expect(fetchReleaseAhead).toHaveBeenLastCalledWith(`rel-${id}`, undefined)
	})

	it('opens the form over the record, and goes back to it', async () => {
		const name = 'Edit Kid A'

		setup(<HeaderFinder />, [kidA])

		await searchCollection('kid')

		fireEvent.click(await screen.findByRole('option', { name: /Kid A/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Record actions' }))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }))

		fireEvent.keyDown(await screen.findByRole('dialog', { name }), { key: 'Escape' })

		await waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull())

		expect(screen.getByRole('dialog', { name: 'Kid A' })).toBeInTheDocument()
	})

	it('closes for the records of a folder', async () => {
		setup(<HeaderFinder />, [{ ...kidA, folderId: 'office' }])

		await searchCollection('kid')

		fireEvent.click(await screen.findByRole('option', { name: /Kid A/ }))

		fireEvent.click(await screen.findByRole('link', { name: 'Office' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(window.location.search).toBe('?folder=office')
	})

	it('comes first in the switch, and lists nothing until the reader types', async () => {
		setup(<HeaderFinder />, [makeRecord(), kidA])

		await searchCollection('  ')

		const scopes = screen.getAllByRole('radio')

		expect(scopes.map((scope) => scope.getAttribute('aria-label'))).toEqual([
			'Your collection',
			'Everywhere',
		])

		expect(scopes[0]).toBeChecked()

		expect(screen.queryByRole('option')).toBeNull()

		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'kid' } })

		expect(await screen.findByRole('option', { name: /Kid A/ })).toBeInTheDocument()
	})

	it('changes its rows one time, when the reader stops typing', async ({ signal }) => {
		setup(<HeaderFinder />, [makeRecord(), kidA])

		await searchCollection('radiohead')

		// The search did not look yet, so it does not say that it found nothing.
		expect(screen.queryByText('No results')).toBeNull()

		expect(getRipple()).toBeInTheDocument()

		const rows = () => screen.getAllByRole('option')

		await waitFor(() => expect(rows()).toHaveLength(2))

		signal.throwIfAborted()
		withFakeTimeouts(() => {
			const field = screen.getByRole('combobox')

			const type = (text: string) => fireEvent.change(field, { target: { value: text } })

			const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

			for (const text of ['k', 'ki', 'kid']) {
				type(text)

				wait(199)

				expect(rows()).toHaveLength(2)

				expect(getRipple()).toBeInTheDocument()
			}

			// The rows are still those of the last text, so a press opens none of them.
			fireEvent.click(rows()[0] as HTMLElement)

			expect(screen.queryByRole('button', { name: 'Record actions' })).toBeNull()

			wait(1)

			expect(rows()).toHaveLength(1)

			expect(getRipple()).toBeNull()

			// An empty field has nothing to wait for, also in the middle of a wait.
			type('ki')

			expect(getRipple()).toBeInTheDocument()

			type('')

			expect(getRipple()).toBeNull()

			expect(screen.queryByRole('option')).toBeNull()
		})
	})

	it('drops the wait of a search that closes, so the next one starts empty', async ({ signal }) => {
		setup(<HeaderFinder />, [kidA])

		press('Search')

		const field = await screen.findByRole('combobox')

		signal.throwIfAborted()
		withFakeTimeouts(() => {
			fireEvent.change(field, { target: { value: 'kid' } })

			fireEvent.keyDown(field, { key: 'Escape' })

			fireEvent.click(screen.getByRole('button', { name: 'Search', hidden: true }))

			act(() => vi.advanceTimersByTime(400))
		})

		expect(await screen.findByRole('combobox')).toHaveValue('')

		expect(screen.queryByRole('option')).toBeNull()

		expect(getRipple()).toBeNull()
	})

	it('gives way to the search of every record when the collection has none', async () => {
		setup(<HeaderFinder />)

		press('Search')

		expect(await screen.findByRole('radio', { name: 'Everywhere' })).toBeChecked()
	})

	it('starts with the collection again at the next open', async ({ signal }) => {
		setup(<HeaderFinder />, [kidA])

		await search('rainbows', signal)

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
		const input = await screen.findByRole('combobox')
		fireEvent.keyDown(input, { key: 'Escape' })
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		press('Search')

		expect(await screen.findByRole('radio', { name: 'Your collection' })).toBeChecked()

		expect(screen.getByRole('combobox')).toHaveValue('')
	})

	it('goes on in the catalog with the same text', async () => {
		setup(<HeaderFinder />, [kidA])

		await searchCollection('rainbows')

		expect(
			await screen.findByRole('option', { name: 'Not in your collection.' }),
		).toBeInTheDocument()

		fireEvent.click(screen.getByRole('option', { name: 'Search all records' }))

		expect(await screen.findByRole('option', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(searchCatalog).toHaveBeenCalledExactlyOnceWith('rainbows', expect.anything())

		expect(screen.getByRole('radio', { name: 'Everywhere' })).toBeChecked()
	})
})

describe('the link of an artist', () => {
	it.for([
		{
			source: 'the search',
			find: async (signal: AbortSignal) => {
				await search('rainbows', signal)

				fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))
			},
		},
		{ source: 'the scanner', find: scan },
	])(
		'closes an album from $source, and shows the records of the artist',
		async ({ find }, { signal }) => {
			setup(<StartFinder />, [makeRecord()])

			await find(signal)

			fireEvent.click(await screen.findByRole('link', { name: 'Radiohead' }))

			await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

			expect(window.location.search).toBe('?artist=radiohead')

			expect(screen.queryByText('Camera')).toBeNull()
		},
	)
})
