// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchMatches } from '../../api/catalog-api'
import { fetchFolders } from '../../api/folders-api'
import { fetchRecords, importRecords, removeRecords } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import type { CatalogMatch, VinylRecord } from '../../types'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	importRecords: vi.fn(),
	removeRecords: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({ createFolder: vi.fn(), fetchFolders: vi.fn() }))

vi.mock('../../api/catalog-api', () => ({ fetchMatches: vi.fn() }))

vi.mock('next/navigation', () => import('../next-address'))

const rainbows = makeRecord()

/** What the catalog gives for each record of a file, when it answers. */
let answer: (matches: (title: string) => CatalogMatch | null) => void

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue([rainbows])

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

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
async function chooseFile(dialog: HTMLElement, text: string, name = 'collection.csv') {
	const input = dialog.querySelector('input[type="file"]') as HTMLInputElement

	await act(async () => {
		fireEvent.change(input, { target: { files: [new File([text], name, { type: 'text/csv' })] } })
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
		const [first] = document.querySelectorAll('[role="menuitem"]')

		expect(first).toHaveTextContent('Import')

		return first as HTMLElement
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

it('adds nothing for a file with no new record', async () => {
	setup()

	const dialog = await openFromMenu()

	await chooseFile(dialog, `${writeFile()}\nRadiohead,In Rainbows,LP,,`)

	expect(within(dialog).getByText('Nothing new to add.')).toBeInTheDocument()

	expect(within(dialog).getByRole('button', { name: 'Import 0 records' })).toBeDisabled()

	expect(fetchMatches).not.toHaveBeenCalled()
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

	expect(
		within(dialog)
			.getAllByRole('listitem')
			.map(({ textContent }) => textContent),
	).toEqual(['AjaSomeone', 'BlueSomeone', 'DummySomeone', 'HomeworkSomeone'])

	expect(within(dialog).getByText('And 2 more')).toBeInTheDocument()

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
