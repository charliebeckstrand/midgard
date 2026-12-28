// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { fetchFolders } from '../../api/folders-api'
import { fetchRecords } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import { SETTINGS_COOKIE, formatSettings, parseSettings } from '../../utilities/collection-settings'
import { FOLDERS, makeRecord } from '../fixtures'

// jsdom has no animation engine for Motion, so the slide of the card ends at once.
MotionGlobalConfig.skipAnimations = true

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	fetchTracks: vi.fn(() => new Promise(() => {})),
}))

vi.mock('../../api/folders-api', () => ({ fetchFolders: vi.fn() }))

vi.mock('../../api/snapshots-api', () => ({ fetchSnapshots: vi.fn(async () => []) }))

vi.mock('next/navigation', () => import('../next-address'))

const records = [
	makeRecord({ id: 'r1', title: 'In Rainbows', year: 2007, folderId: 'office' }),
	makeRecord({ id: 'r2', title: 'Kid A', year: 2000, createdAt: '2026-12-26T20:00:00.000Z' }),
	makeRecord({ id: 'r3', title: 'Amnesiac', year: 2001, createdAt: '2026-12-25T20:00:00.000Z' }),
]

/** The name and the content of each file that the page downloads, in order. */
let files: { name: string; blob: Blob }[]

beforeEach(() => {
	files = []

	let blob: Blob

	URL.createObjectURL = vi.fn((made: Blob) => {
		blob = made

		return 'blob:file'
	})

	URL.revokeObjectURL = vi.fn()

	vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
		this: HTMLAnchorElement,
	) {
		files.push({ name: this.download, blob })
	})

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue(records)
})

afterEach(() => {
	Reflect.deleteProperty(URL, 'createObjectURL')

	Reflect.deleteProperty(URL, 'revokeObjectURL')
})

/** The collection at an address, with changes to the settings of a new user. */
function setup(address = '/', change: Partial<ReturnType<typeof parseSettings>> = {}) {
	window.history.replaceState(null, '', address)

	const cookie = formatSettings({ ...parseSettings(undefined), ...change })

	// The browser holds the cookie of the request.
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
	document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(cookie)}; path=/`

	render(
		<AppProviders>
			<CollectionSettingsProvider cookie={cookie}>
				<FolderActionsProvider>
					<ImportProvider>
						<RecordFinderProvider>
							<Collection records={seed(records)} folders={seed(FOLDERS)} />
						</RecordFinderProvider>
					</ImportProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</AppProviders>,
	)
}

// The code of the Grid loads on its first render, so the tests start with it loaded.
beforeAll(async () => {
	setup('/', { view: 'grid' })

	// In `act`, React renders the whole Grid before the hook goes on, with no time limit of its own.
	await act(() => vi.dynamicImportSettled())

	screen.getByRole('grid')

	cleanup()
})

/** The bar of the selection. */
const selectionBar = () => screen.getByRole('group', { name: /selected$/ })

/** Opens the menu "More" in a part of the page, and gives its rows. jsdom gives the menu no size, so the rows go by their text. */
async function openMore(part: HTMLElement = document.body) {
	fireEvent.click(within(part).getByRole('button', { name: 'More' }))

	return waitFor(() => {
		const rows = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]

		expect(rows).not.toHaveLength(0)

		return rows
	})
}

/** Presses the row that starts with `text`. */
async function pick(rows: HTMLElement[], text: string) {
	const row = rows.find(({ textContent }) => textContent.startsWith(text)) as HTMLElement

	await act(async () => fireEvent.click(row))
}

/** The titles of the records in the only file, in order. */
async function exportedTitles() {
	expect(files).toHaveLength(1)

	const [header, ...lines] = (await (files[0] as { blob: Blob }).blob.text()).split('\r\n')

	expect(header).toMatch(/^Title,Artist,Year,/)

	return lines.map((line) => line.split(',')[0])
}

it('exports the records of the page as the view shows them', async () => {
	setup('/', { sort: { by: 'title', direction: 'asc' } })

	const rows = await openMore()

	expect(rows.map(({ textContent }) => textContent)).toEqual([
		'Select',
		'Select all (3)',
		'Import',
		'Restore',
		'Export to CSV (3)',
		'Export to Excel (3)',
	])

	await pick(rows, 'Export to CSV')

	expect(files[0]?.name).toBe('Collection.csv')

	expect(await exportedTitles()).toEqual(['Amnesiac', 'In Rainbows', 'Kid A'])
})

it('exports only the records that match the filter', async () => {
	setup('/?decade=2000&folder=none')

	await pick(await openMore(), 'Export to CSV (2)')

	expect(files[0]?.name).toBe('No folder.csv')

	expect(await exportedTitles()).toEqual(['Kid A', 'Amnesiac'])
})

it('names the file of a folder and of an artist after them', async () => {
	setup('/?folder=office')

	await pick(await openMore(), 'Export to Excel (1)')

	await waitFor(() => expect(files.map(({ name }) => name)).toEqual(['Office.xlsx']))

	act(() => window.history.pushState(null, '', '/?artist=radiohead'))

	await pick(await openMore(), 'Export to CSV (3)')

	expect(files[1]?.name).toBe('Radiohead.csv')
})

it('shows on its button that a workbook is on its way', async () => {
	setup()

	const rows = await openMore()

	const button = screen.getByRole('button', { name: 'More' })

	fireEvent.click(
		rows.find(({ textContent }) => textContent.startsWith('Export to Excel')) as HTMLElement,
	)

	await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'))

	await waitFor(() => expect(files).toHaveLength(1))

	await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'))
})

it('has nothing to select or to export while no record matches', async () => {
	setup('/?decade=1950')

	const rows = await openMore()

	for (const text of ['Select', 'Select all (0)']) {
		expect(rows.find(({ textContent }) => textContent === text)).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	}

	await pick(rows, 'Export to CSV (0)')

	expect(files).toEqual([])
})

it('exports the selected records alone', async () => {
	setup('/', { view: 'grid' })

	for (const title of ['Amnesiac', 'In Rainbows']) {
		fireEvent.click(screen.getByRole('checkbox', { name: `Select ${title}` }))
	}

	const rows = await openMore(selectionBar())

	expect(rows.map(({ textContent }) => textContent)).toEqual([
		'Export to CSV (2)',
		'Export to Excel (2)',
	])

	await pick(rows, 'Export to CSV')

	expect(files[0]?.name).toBe('Selected records.csv')

	expect(await exportedTitles()).toEqual(['In Rainbows', 'Amnesiac'])

	expect(selectionBar()).toHaveAccessibleName('2 records selected')
})
