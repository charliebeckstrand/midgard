// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { fetchMatches } from '../../api/catalog-api'
import { createFolder, fetchFolders } from '../../api/folders-api'
import { fetchRecords, importRecords, removeRecords } from '../../api/records-api'
import { fetchSnapshots, takeSnapshot } from '../../api/snapshots-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import type { CatalogMatch, VinylRecord } from '../../types'
import { FOLDERS, makeRecord, makeSnapshot } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	fetchTracks: vi.fn(() => new Promise(() => {})),
	importRecords: vi.fn(),
	removeRecords: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({ createFolder: vi.fn(), fetchFolders: vi.fn() }))

vi.mock('../../api/catalog-api', () => ({ fetchMatches: vi.fn() }))

vi.mock('../../api/snapshots-api', () => ({ fetchSnapshots: vi.fn(), takeSnapshot: vi.fn() }))

vi.mock('next/navigation', () => import('../next-address'))

const rainbows = makeRecord()

/** What the catalog gives for each record of a file, when it answers. */
let answer: (matches: (title: string) => CatalogMatch | null) => void

// The code of the dialog is slow to load the first time, so no test waits for it.
beforeAll(() => import('../../components/import-dialog/import-dialog'))

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue([rainbows])

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchSnapshots).mockReset().mockResolvedValue([])

	vi.mocked(takeSnapshot).mockReset().mockResolvedValue(makeSnapshot())

	vi.mocked(importRecords)
		.mockReset()
		.mockImplementation(async (records) => records.map(({ title }) => title))

	vi.mocked(fetchMatches)
		.mockReset()
		.mockImplementation(
			(queries) =>
				new Promise((resolve) => {
					answer = (matches) => resolve(queries.map(({ title }) => matches(title)))
				}),
		)
})

function setup(records: VinylRecord[] = [rainbows]) {
	render(
		<AppProviders>
			<FolderActionsProvider>
				<ImportProvider>
					<RecordFinderProvider>
						<Collection records={seed(records)} folders={seed(FOLDERS)} />
					</RecordFinderProvider>
				</ImportProvider>
			</FolderActionsProvider>
		</AppProviders>,
	)
}

/** Opens the import from an empty collection. */
async function openImport() {
	fireEvent.click(screen.getByRole('button', { name: 'Import' }))

	return screen.findByRole('dialog', { name: 'Import' })
}

/** Gives the dialog a file. */
async function chooseFile(dialog: HTMLElement, content: string | File, name = 'collection.csv') {
	const file = content instanceof File ? content : new File([content], name, { type: 'text/csv' })

	const input = dialog.querySelector('input[type="file"]') as HTMLInputElement

	await act(async () => {
		fireEvent.change(input, { target: { files: [file] } })
	})
}

/** A Discogs collection with one vinyl record of each title. */
const writeFile = (...titles: string[]) =>
	[
		'Artist,Title,Format,release_id,CollectionFolder',
		...titles.map((title) => `Someone,${title},LP,,`),
	].join('\n')

/** Opens the import from the menu of the collection. */
async function openFromMenu() {
	fireEvent.click(screen.getByRole('button', { name: 'More' }))

	const row = await waitFor(() => {
		const found = [...document.querySelectorAll('[role="menuitem"]')].find(
			({ textContent }) => textContent === 'Import',
		)

		expect(found).toBeDefined()

		return found as HTMLElement
	})

	fireEvent.click(row)

	return screen.findByRole('dialog', { name: 'Import' })
}

it('leaves out the records that the collection has, and those that are not on vinyl', async () => {
	setup()

	const dialog = await openFromMenu()

	await chooseFile(
		dialog,
		`${writeFile('Aja')}\nRadiohead,In Rainbows,LP,,\nBeck,Odelay,"CD, Album",,`,
	)

	expect(within(dialog).getByText('3 records')).toBeInTheDocument()

	expect(within(dialog).getByText('1 already in your collection')).toBeInTheDocument()

	expect(within(dialog).getByText('1 not on vinyl')).toBeInTheDocument()

	expect(within(dialog).getByRole('button', { name: 'Import 1 record' })).toBeInTheDocument()
})

it('counts a second copy as new, and a record that the catalog finds under another name as not new', async () => {
	const held = [rainbows, makeRecord({ id: 'r2', title: 'Kid A', releaseId: 'kid-a' })]

	vi.mocked(fetchRecords).mockResolvedValue(held)

	setup(held)

	const dialog = await openFromMenu()

	await chooseFile(
		dialog,
		`${writeFile('Kid A (Reissue)')}\nRadiohead,In Rainbows,LP,,\nRadiohead,In Rainbows,LP,,`,
	)

	expect(within(dialog).getByText('1 already in your collection')).toBeInTheDocument()

	expect(vi.mocked(fetchMatches).mock.calls[0]?.[0].map(({ title }) => title)).toEqual([
		'Kid A (Reissue)',
		'In Rainbows',
		'In Rainbows',
	])

	await act(async () =>
		answer((title) => (title === 'Kid A (Reissue)' ? { releaseId: 'kid-a' } : null)),
	)

	const submit = await within(dialog).findByRole('button', { name: 'Import 1 record' })

	expect(submit).toBeEnabled()

	expect(within(dialog).getByText('2 already in your collection')).toBeInTheDocument()

	fireEvent.click(submit)

	expect(await screen.findByText('1 record added')).toBeInTheDocument()

	expect(vi.mocked(importRecords).mock.calls[0]?.[0]).toMatchObject([{ title: 'In Rainbows' }])
})

it('leaves the dialog open when an earlier import ends', async () => {
	let finish = (_ids: string[]) => {}

	vi.mocked(importRecords).mockImplementation(() => new Promise((resolve) => (finish = resolve)))

	setup()

	const first = await openFromMenu()

	await chooseFile(first, writeFile('Aja'))

	await act(async () => answer(() => null))

	fireEvent.click(await within(first).findByRole('button', { name: 'Import 1 record' }))

	await waitFor(() => expect(importRecords).toHaveBeenCalled())

	fireEvent.click(within(first).getByRole('button', { name: 'Cancel' }))

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	const second = await openFromMenu()

	await chooseFile(second, writeFile('Blue'))

	await act(async () => finish(['Aja']))

	expect(await screen.findByText('1 record added')).toBeInTheDocument()

	// A dialog that closes is inert at once, and goes when its exit ends.
	expect(second).not.toHaveAttribute('inert')

	expect(within(second).getByText('1 new')).toBeInTheDocument()
})

it('adds nothing for a file with no new record', async () => {
	setup([makeRecord({ discogsId: 7 }), makeRecord({ id: 'r2', title: 'Kid A' })])

	const dialog = await openFromMenu()

	await chooseFile(dialog, `${writeFile()}\nRadiohead,In Rainbows,LP,7,`)

	expect(within(dialog).getByText('Nothing new to add.')).toBeInTheDocument()

	expect(within(dialog).queryByText('0 new')).toBeNull()

	expect(within(dialog).getByRole('button', { name: 'Import 0 records' })).toBeDisabled()

	expect(fetchMatches).not.toHaveBeenCalled()

	await chooseFile(dialog, `${writeFile()}\nRadiohead,Kid A,LP,8,`)

	// The number can be that of another pressing, which only the catalog tells.
	expect(within(dialog).queryByText('Nothing new to add.')).toBeNull()

	await act(async () => answer(() => null))

	expect(await within(dialog).findByText('Nothing new to add.')).toBeInTheDocument()
})

it('adds the records of a file once their covers are known, and takes them back', async () => {
	setup([])

	const dialog = await openImport()

	await chooseFile(
		dialog,
		writeFile('Aja', 'Blue', 'Dummy', 'Homework', 'Moon Safari', 'Pink Moon'),
	)

	const submit = within(dialog).getByRole('button', { name: 'Import 6 records' })

	expect(submit).toBeDisabled()

	expect(within(dialog).getByText('6 new')).toBeInTheDocument()

	expect(within(dialog).getByRole('progressbar')).toHaveAttribute('aria-valuemax', '6')

	await act(async () =>
		answer((title) =>
			title === 'Blue' ? null : { label: 'Reprise', cover: { kind: 'release', id: title } },
		),
	)

	await waitFor(() => expect(submit).toBeEnabled())

	expect(within(dialog).queryByRole('progressbar')).toBeNull()

	expect(within(dialog).getByText('1 without a cover')).toBeInTheDocument()

	fireEvent.click(submit)

	const undo = await screen.findByRole('button', { name: 'Undo' })

	expect(screen.getByText('6 records added')).toBeInTheDocument()

	expect(vi.mocked(importRecords).mock.calls[0]?.[0][0]).toMatchObject({
		title: 'Aja',
		artist: 'Someone',
		label: 'Reprise',
		cover: { kind: 'release', id: 'Aja' },
	})

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	fireEvent.click(undo)

	await waitFor(() =>
		expect(removeRecords).toHaveBeenCalledExactlyOnceWith([
			'Aja',
			'Blue',
			'Dummy',
			'Homework',
			'Moon Safari',
			'Pink Moon',
		]),
	)
})

it('refuses a file that is not a collection, and takes the next one', async () => {
	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, 'Name,Phone\nSam,1')

	expect(await within(dialog).findByText("This isn't a collection file.")).toBeInTheDocument()

	await chooseFile(dialog, writeFile('Aja'))

	expect(within(dialog).queryByText("This isn't a collection file.")).toBeNull()

	expect(within(dialog).getByText('collection.csv')).toBeInTheDocument()

	await chooseFile(dialog, 'Name,Phone\nSam,1')

	expect(within(dialog).getByText("This isn't a collection file.")).toBeInTheDocument()

	expect(within(dialog).getByText('collection.csv')).toBeInTheDocument()
})

it('finds the records again after a change of the file', async () => {
	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, writeFile('Aja', 'Pink Moon'))

	await act(async () => answer(() => null))

	await waitFor(() =>
		expect(within(dialog).getByRole('button', { name: 'Import 2 records' })).toBeEnabled(),
	)

	await chooseFile(dialog, writeFile('Blue', 'Dummy'), 'other.csv')

	expect(within(dialog).getByText('other.csv')).toBeInTheDocument()

	expect(within(dialog).getByRole('button', { name: 'Import 2 records' })).toBeDisabled()

	expect(vi.mocked(fetchMatches).mock.lastCall?.[0].map(({ title }) => title)).toEqual([
		'Blue',
		'Dummy',
	])
})

it('asks again when MusicBrainz stays busy', async () => {
	vi.mocked(fetchMatches).mockRejectedValueOnce(new RequestError('No.', 401))

	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, writeFile('Aja'))

	fireEvent.click(await within(dialog).findByRole('button', { name: 'Try again' }))

	await waitFor(() => expect(fetchMatches).toHaveBeenCalledTimes(2))

	await act(async () => answer(() => null))

	await waitFor(() =>
		expect(within(dialog).getByRole('button', { name: 'Import 1 record' })).toBeEnabled(),
	)
})

it.each([
	[
		'a file of another type',
		() => new File(['%PDF'], 'collection.pdf', { type: 'application/pdf' }),
	],
	[
		'a file that the browser cannot read',
		() =>
			Object.assign(new File([], 'collection.csv', { type: 'text/csv' }), {
				text: () => Promise.reject(new Error('Gone.')),
			}),
	],
])('refuses %s', async (_, makeFile) => {
	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, makeFile())

	expect(await within(dialog).findByText("This isn't a collection file.")).toBeInTheDocument()
})

it('tells that MusicBrainz is busy while it tries again', async () => {
	vi.mocked(fetchMatches).mockRejectedValue(new RequestError('No.', 503))

	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, writeFile('Aja'))

	expect(await within(dialog).findByText('MusicBrainz is busy. Trying again.')).toBeInTheDocument()
})

it('takes back the part of an import that failed after the dialog closed', async () => {
	let fail = (_error: Error) => {}

	vi.mocked(importRecords)
		.mockImplementationOnce(async (records) => records.map(({ title }) => title))
		.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))

	setup([])

	const dialog = await openImport()

	// Notes of this length do not fit in one request.
	const rows = Array.from(
		{ length: 40 },
		(_, row) => `Someone,Record ${row},LP,,,${'盤'.repeat(1900)}`,
	)

	await chooseFile(
		dialog,
		`Artist,Title,Format,release_id,CollectionFolder,Collection Notes\n${rows.join('\n')}`,
	)

	await act(async () => answer(() => null))

	fireEvent.click(await within(dialog).findByRole('button', { name: 'Import 40 records' }))

	await waitFor(() => expect(importRecords).toHaveBeenCalledTimes(2))

	fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

	await act(async () => fail(new RequestError('No.', 500)))

	const added = vi.mocked(importRecords).mock.calls[0]?.[0].map(({ title }) => title) ?? []

	expect(await screen.findByText(`${added.length} records added`)).toBeInTheDocument()

	fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

	await waitFor(() => expect(removeRecords).toHaveBeenCalledExactlyOnceWith(added))
})

it('takes back the folders of an import that added no record', async () => {
	vi.mocked(createFolder).mockResolvedValue({ id: 'attic', name: 'Attic' })

	vi.mocked(importRecords).mockRejectedValue(new RequestError('No.', 500))

	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, `${writeFile()}\nSomeone,Aja,LP,,Attic`)

	await act(async () => answer(() => null))

	fireEvent.click(await within(dialog).findByRole('button', { name: 'Import 1 record' }))

	expect(await screen.findByText('1 folder added')).toBeInTheDocument()

	expect(within(dialog).getByRole('button', { name: 'Import 1 record' })).toBeInTheDocument()
})

it('adds nothing when the snapshot fails, and keeps the file for a second try', async () => {
	vi.mocked(takeSnapshot).mockRejectedValueOnce(new RequestError('No snapshot.', 500))

	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, writeFile('Aja'))

	await act(async () => answer(() => null))

	const submit = await within(dialog).findByRole('button', { name: 'Import 1 record' })

	fireEvent.click(submit)

	expect(await screen.findByText('No snapshot.')).toBeInTheDocument()

	expect(importRecords).not.toHaveBeenCalled()

	await waitFor(() => expect(submit).toBeEnabled())

	fireEvent.click(submit)

	expect(await screen.findByText('1 record added')).toBeInTheDocument()
})

it.each([
	['leaves after a time, because a snapshot is another way back', [rainbows], false],
	['stays when the collection had no record, because it is the one way back', [], true],
])('shows a toast that %s', async (_name, held, stays) => {
	vi.useFakeTimers({ shouldAdvanceTime: true })

	vi.mocked(fetchRecords).mockResolvedValue(held)

	setup([])

	const dialog = await openImport()

	await chooseFile(dialog, writeFile('Aja'))

	await act(async () => answer(() => null))

	fireEvent.click(await within(dialog).findByRole('button', { name: 'Import 1 record' }))

	expect(await screen.findByText('1 record added')).toBeInTheDocument()

	await act(() => vi.advanceTimersByTimeAsync(9000))

	expect(screen.queryAllByText('1 record added')).toHaveLength(stays ? 1 : 0)
})
