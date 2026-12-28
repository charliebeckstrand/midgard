// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAlbum, fetchRelease, searchCatalog } from '../../api/catalog-api'
import { createRecord, removeRecords } from '../../api/records-api'
import type { BarcodeScannerProps } from '../../components/barcode-scanner'
import { HeaderFinder, RecordFinderProvider, StartFinder } from '../../components/record-finder'
// The press on a button starts the first load of the search, the scanner, and the
// drawer. A cold load can take longer than the budget of `findByRole`, so the file
// loads them at collection (CONVENTIONS §10.14).
import '../../components/record-finder/finder-panels'
import { folderKeys } from '../../queries/folders-queries'
import { recordKeys } from '../../queries/records-queries'
import type { Album, FullRecord, VinylRecord } from '../../types'
import { FOLDERS, makeAlbum, makePressing, makeRecord, makeRelease } from '../fixtures'

vi.mock('next/navigation', () => ({
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../../api/catalog-api', () => ({
	fetchAlbum: vi.fn(),
	fetchRelease: vi.fn(),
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

// The code of the search is slow to load the first time, so no test waits for it.
beforeAll(() =>
	Promise.all([
		import('../../components/record-finder/finder-panels'),
		import('../../components/record-finder/shared-panels'),
	]),
)

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(searchCatalog).mockReset().mockResolvedValue([makeAlbum()])

	vi.mocked(fetchRelease)
		.mockReset()
		.mockImplementation(async (id) => makeRelease({ id }))

	vi.mocked(fetchAlbum).mockReset().mockResolvedValue(makeAlbum())

	vi.mocked(createRecord).mockReset().mockResolvedValue(makeRecord())

	vi.mocked(removeRecords).mockReset().mockResolvedValue()
})

function setup(buttons = <HeaderFinder />, held: VinylRecord[] | null = []) {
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

/** Opens the search and types a text. */
async function search(text: string) {
	press('Search')

	const field = await screen.findByRole('combobox', { name: 'Search' })

	fireEvent.change(field, { target: { value: text } })

	return field
}

/** Presses the last row of the search, which opens the form, when it takes a press. */
async function addByHand() {
	const row = await screen.findByRole('option', { name: 'Add by hand' })

	await waitFor(() => expect(row).not.toHaveAttribute('aria-disabled'))

	fireEvent.click(row)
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
	it('lists the albums, and opens the one that the reader picks', async () => {
		setup()

		await search('rainbows ')

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		const drawer = await screen.findByRole('dialog', { name: 'In Rainbows' })

		expect(await within(drawer).findByText('15 Step')).toBeInTheDocument()

		expect(searchCatalog).toHaveBeenCalledExactlyOnceWith('rainbows', expect.anything())

		expect(fetchRelease).toHaveBeenCalledWith('united', expect.anything())
	})

	it('gives the title, the artist, and the year each a line', async () => {
		vi.mocked(searchCatalog).mockResolvedValue([
			makeAlbum(),
			makeAlbum({ id: 'undated', title: 'Undated', year: undefined }),
		])

		setup()

		await search('rainbows')

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		expect(within(album).getByText('Radiohead')).toBeInTheDocument()

		expect(within(album).getByText('2007')).toBeInTheDocument()

		expect(screen.getByRole('option', { name: /Undated/ }).textContent).toBe('UndatedRadiohead')
	})

	it('marks an album that the collection holds', async () => {
		vi.mocked(searchCatalog).mockResolvedValue([
			makeAlbum(),
			makeAlbum({ id: 'other', title: 'Kid A' }),
		])

		setup(<HeaderFinder />, [makeRecord()])

		await search('radiohead')

		const mark = await screen.findByRole('img', { name: 'In your collection' })

		expect(mark.closest('[role="option"]')).toHaveTextContent('In Rainbows')
	})

	it('keeps the drawer open on an album that the reader adds', async () => {
		setup()

		await search('rainbows')

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		await waitFor(() => expect(add).toBeEnabled())

		fireEvent.click(add)

		expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument()

		expect(screen.getByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()
	})

	it('takes no press on the albums of the last text while the reader types', async () => {
		setup()

		const field = await search('rainbows')

		const album = await screen.findByRole('option', { name: /In Rainbows/ })

		fireEvent.change(field, { target: { value: 'rumours' } })

		expect(album).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByRole('option', { name: 'Add by hand' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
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

	it('offers no press before the first albums load, so Enter opens no form', async () => {
		vi.mocked(searchCatalog).mockReturnValue(new Promise(() => {}))

		setup()

		await search('rainbows')

		await waitFor(() => expect(searchCatalog).toHaveBeenCalled())

		expect(document.querySelector('[data-slot="loading-grid"]')).toHaveTextContent('Searching')

		for (const row of screen.getAllByRole('option')) {
			expect(row).toHaveAttribute('aria-disabled', 'true')
		}
	})

	it('lists the scanner and then the form until the reader types', async () => {
		setup()

		press('Search')

		await screen.findByRole('option', { name: 'Scan a barcode' })

		expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
			'Scan a barcode',
			'Add by hand',
		])
	})

	it.each([
		['albums', [makeAlbum()]],
		['no albums', []],
	])('ends with the form after %s', async (_, albums) => {
		vi.mocked(searchCatalog).mockResolvedValue(albums)

		setup()

		await search('rainbows')

		await screen.findByRole('option', { name: 'Add by hand' })

		expect(screen.getAllByRole('option').at(-1)).toHaveTextContent('Add by hand')
	})

	it.each([
		['the catalog has no albums', () => vi.mocked(searchCatalog).mockResolvedValue([])],
		['the catalog is busy', () => vi.mocked(searchCatalog).mockRejectedValue(new Error('busy'))],
	])('takes no press while the reader types again after %s', async (_, answer) => {
		answer()

		setup()

		const field = await search('rainbows')

		await screen.findByRole('option', { name: 'Add by hand' })

		fireEvent.change(field, { target: { value: 'rumours' } })

		for (const row of screen.getAllByRole('option')) {
			expect(row).toHaveAttribute('aria-disabled', 'true')
		}
	})

	it('tells that the catalog is busy, and still offers the form', async () => {
		vi.mocked(searchCatalog).mockRejectedValue(new Error('busy'))

		setup()

		await search('rainbows')

		expect(
			await screen.findByRole('option', { name: /MusicBrainz is busy\. ?Trying again/ }),
		).toBeInTheDocument()

		await addByHand()

		expect(await screen.findByRole('dialog', { name: 'Add by hand' })).toBeInTheDocument()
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

	it('goes back to the camera after an add, with the record in a card that can take it back', async () => {
		setup()

		await scan()

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		await waitFor(() => expect(add).toBeEnabled())

		fireEvent.click(add)

		await waitFor(() => expect(scanner).toMatchObject({ open: true, paused: false }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(screen.getByText('In Rainbows')).toBeInTheDocument()

		expect(screen.getByText('Added')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

		await waitFor(() => expect(screen.queryByText('Added')).toBeNull())

		expect(removeRecords).toHaveBeenCalledExactlyOnceWith(['r1'])
	})

	it('starts the next visit to the scanner with no card', async () => {
		setup()

		await scan()

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		await waitFor(() => expect(add).toBeEnabled())

		fireEvent.click(add)

		expect(await screen.findByText('Added')).toBeInTheDocument()

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		act(() => scanner.onOpenChange(false))

		press('Scan')

		expect(await screen.findByText('Camera')).toBeInTheDocument()

		expect(screen.queryByText('Added')).toBeNull()
	})

	it('starts the next visit with no card when an add ends after the artist link', async () => {
		let answer: (record: FullRecord) => void = () => {}

		vi.mocked(createRecord).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		setup(<HeaderFinder />, [makeRecord({ id: 'other', releaseId: 'other' })])

		await scan()

		const add = await screen.findByRole('button', { name: 'Add to collection' })

		await waitFor(() => expect(add).toBeEnabled())

		fireEvent.click(add)

		await waitFor(() => expect(createRecord).toHaveBeenCalledOnce())

		fireEvent.click(screen.getByRole('link', { name: 'Radiohead' }))

		await act(async () => answer(makeRecord()))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		press('Scan')

		expect(await screen.findByText('Camera')).toBeInTheDocument()

		expect(screen.queryByText('Added')).toBeNull()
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

		// In jsdom, an open list hides itself with the drawer, so its text finds an option.
		fireEvent.click(await screen.findByText('Clear'))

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

		leave()

		await act(async () => answer([makeAlbum()]))

		expect(screen.queryByRole('dialog', { name: 'In Rainbows' })).toBeNull()

		expect(scanner).toMatchObject({ open: false, finding: false })
	})
})

describe('the search of the collection', () => {
	const kidA = makeRecord({ id: 'r2', title: 'Kid A', cover: undefined, year: 2000 })

	it('lists the records at once, and opens the one that the reader picks', async () => {
		setup(<HeaderFinder />, [makeRecord(), kidA])

		await search('kid')

		fireEvent.click(screen.getByRole('radio', { name: 'Your collection' }))

		const field = screen.getByRole('combobox', { name: 'Search collection' })

		expect(field).toHaveValue('kid')

		const record = await screen.findByRole('option', { name: /Kid A/ })

		await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))

		expect(within(record).getByText('2000')).toBeInTheDocument()

		fireEvent.click(record)

		expect(window.location.search).toBe('?record=r2')

		expect(searchCatalog).not.toHaveBeenCalled()
	})

	it('starts with every record again at the next open', async () => {
		setup(<HeaderFinder />, [kidA])

		await search('kid')

		fireEvent.click(screen.getByRole('radio', { name: 'Your collection' }))

		fireEvent.click(await screen.findByRole('option', { name: /Kid A/ }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		press('Search')

		expect(await screen.findByRole('radio', { name: 'Everywhere' })).toBeChecked()
	})

	it('goes on in the catalog with the same text', async () => {
		setup(<HeaderFinder />, [kidA])

		await search('rainbows')

		fireEvent.click(screen.getByRole('radio', { name: 'Your collection' }))

		expect(await screen.findByText('Not in your collection.')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('option', { name: 'Search all records' }))

		expect(await screen.findByRole('option', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(searchCatalog).toHaveBeenCalledExactlyOnceWith('rainbows', expect.anything())

		expect(screen.getByRole('radio', { name: 'Everywhere' })).toBeChecked()
	})
})

describe('a record by hand', () => {
	/** Opens the form from the search, and gives its fields. */
	async function openForm(text: string) {
		await search(text)

		await addByHand()

		const form = within(await screen.findByRole('dialog', { name: 'Add by hand' }))

		// The search is on the page until it has faded out.
		await waitFor(() => expect(screen.queryByRole('combobox', { hidden: true })).toBeNull())

		return {
			title: form.getByRole('textbox', { name: /Title/ }),
			artist: form.getByRole('textbox', { name: /Artist/ }),
			add: form.getByRole('button', { name: 'Add' }),
		}
	}

	it('refuses a title and an artist of spaces, as it does empty ones', async () => {
		setup()

		const { title, artist, add } = await openForm('Demo')

		fireEvent.change(title, { target: { value: ' ' } })

		fireEvent.change(artist, { target: { value: ' ' } })

		fireEvent.click(add)

		expect(await screen.findAllByText('Fill in this field.')).toHaveLength(2)

		expect(createRecord).not.toHaveBeenCalled()
	})

	it('takes no text that is too long for Mimir', async () => {
		setup()

		const { title, artist } = await openForm('a'.repeat(2001))

		expect(title).toHaveValue('a'.repeat(2000))

		expect(title).toHaveAttribute('maxlength', '2000')

		expect(artist).toHaveAttribute('maxlength', '2000')
	})

	it('starts with the text of the search, and opens the stored record in the open folder', async () => {
		window.history.replaceState(null, '', '/?folder=office')

		setup()

		const { title, artist, add } = await openForm(' Demo tape ')

		expect(title).toHaveValue('Demo tape')

		fireEvent.click(add)

		await waitFor(() => expect(artist).toBeInvalid())

		expect(createRecord).not.toHaveBeenCalled()

		fireEvent.change(artist, { target: { value: ' The Neighbors ' } })

		fireEvent.click(add)

		await waitFor(() => expect(window.location.search).toBe('?folder=office&record=r1'))

		expect(createRecord).toHaveBeenCalledExactlyOnceWith({
			folderId: 'office',
			title: 'Demo tape',
			artist: 'The Neighbors',
			genres: [],
			tracks: [],
			photos: [],
			rating: 0,
		})

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('keeps the barcode that the catalog does not have', async () => {
		setup()

		const { title, artist, add } = await openForm('8 80882-162313')

		expect(title).toHaveValue('')

		fireEvent.change(title, { target: { value: 'Demo tape' } })

		fireEvent.change(artist, { target: { value: 'The Neighbors' } })

		fireEvent.click(add)

		await waitFor(() =>
			expect(createRecord).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ barcode: BARCODE }),
			),
		)
	})

	it('starts a new form for another text over an open one', async () => {
		setup()

		await openForm('Demo tape')

		fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

		fireEvent.change(await screen.findByRole('combobox', { name: 'Search' }), {
			target: { value: BARCODE },
		})

		await addByHand()

		const form = within(await screen.findByRole('dialog', { name: 'Add by hand' }))

		await waitFor(() => expect(form.getByRole('textbox', { name: /Title/ })).toHaveValue(''))
	})

	it.each([
		['while the form closes', () => {}],
		['after the form closed', () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())],
	])('opens no record for an add that ends %s', async (_, leave) => {
		let answer: (record: FullRecord) => void = () => {}

		vi.mocked(createRecord).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		setup()

		const { artist, add } = await openForm('Demo tape')

		fireEvent.change(artist, { target: { value: 'The Neighbors' } })

		fireEvent.click(add)

		await waitFor(() => expect(createRecord).toHaveBeenCalledOnce())

		fireEvent.keyDown(artist, { key: 'Escape' })

		await leave()

		await act(async () => answer(makeRecord()))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(window.location.search).toBe('')
	})

	it('waits for the list of the collection', async () => {
		setup(<HeaderFinder />, null)

		const { add } = await openForm('Demo tape')

		expect(add).toBeDisabled()
	})
})

describe('the link of an artist', () => {
	it.each([
		[
			'the search',
			async () => {
				await search('rainbows')

				fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))
			},
		],
		['the scanner', scan],
	])(
		'closes the drawer of an album from %s, and shows the records of the artist',
		async (_, find) => {
			setup(<HeaderFinder />, [makeRecord()])

			await find()

			fireEvent.click(await screen.findByRole('link', { name: 'Radiohead' }))

			await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

			expect(window.location.search).toBe('?artist=radiohead')

			expect(screen.queryByText('Camera')).toBeNull()
		},
	)
})
