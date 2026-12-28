// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders, moveRecords } from '../../api/folders-api'
import { fetchRecords, removeRecords } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import { SETTINGS_COOKIE, formatSettings, parseSettings } from '../../utilities/collection-settings'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecord: vi.fn(() => new Promise(() => {})),
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({
	createFolder: vi.fn(),
	fetchFolders: vi.fn(),
	moveRecords: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({ fetchCoveredPressings: vi.fn(async () => []) }))

vi.mock('../../api/snapshots-api', () => ({ fetchSnapshots: vi.fn(async () => []) }))

vi.mock('next/navigation', () => import('../next-address'))

const records = [
	makeRecord({ id: 'r1', title: 'In Rainbows', year: 2007, folderId: 'office' }),
	makeRecord({ id: 'r2', title: 'Kid A', year: 2000, createdAt: '2026-12-26T20:00:00.000Z' }),
	makeRecord({ id: 'r3', title: 'Amnesiac', year: 2001, createdAt: '2026-12-25T20:00:00.000Z' }),
]

/** The settings of a user who looks at the Grid. */
const cookie = formatSettings({ ...parseSettings(undefined), view: 'grid' })

beforeEach(() => {
	// The browser holds the cookie of the request.
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
	document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(cookie)}; path=/`

	vi.mocked(createFolder).mockReset().mockResolvedValue({ id: 'attic', name: 'Attic' })

	vi.mocked(moveRecords).mockReset().mockResolvedValue()

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue(records)
})

/** The Grid of the page, at an address. */
function setup(address = '/') {
	window.history.replaceState(null, '', address)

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

/** The bar of the selection, or `null` with none. */
const bar = () => screen.queryByRole('group', { name: 'Selected records' })

const press = (name: string) =>
	fireEvent.click(within(bar() as HTMLElement).getByRole('button', { name }))

const checkbox = (name: string) => screen.getByRole('checkbox', { name })

/** Selects rows by the titles of their records. */
function select(...titles: string[]) {
	for (const title of titles) fireEvent.click(checkbox(`Select ${title}`))
}

/**
 * Presses a row of the open menu. jsdom gives the menu no size, so the menu
 * hides, and a hidden row has no name. The rows go by their text.
 */
async function pick(text: string) {
	const row = await waitFor(() => {
		const found = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find(
			({ textContent }) => textContent.startsWith(text),
		)

		expect(found).toBeDefined()

		return found as HTMLElement
	})

	fireEvent.click(row)
}

it('has the checkboxes in the first column', () => {
	setup()

	const [first] = screen.getAllByRole('columnheader')

	expect(first).toContainElement(checkbox('Select all rows'))
})

it('counts the selected records, and lets go of them', () => {
	setup()

	expect(bar()).toBeNull()

	const filter = screen.getByRole('button', { name: 'Filter' })

	expect(filter.closest('.invisible')).toBeNull()

	select('In Rainbows', 'Kid A')

	expect(bar()).toHaveTextContent('2 selected')

	// The bar takes the place of the other one, which keeps its space.
	expect(filter.closest('.invisible')).not.toBeNull()

	// A checkbox does not open its record.
	expect(window.location.search).toBe('')

	press('Clear selection')

	expect(bar()).toBeNull()

	expect(checkbox('Select Kid A')).not.toBeChecked()

	// The button went with the bar.
	expect(document.body).not.toHaveFocus()
})

it('selects each record on view, and lets go of them on another page', async () => {
	setup('/?decade=2000&folder=none')

	fireEvent.click(checkbox('Select all rows'))

	expect(bar()).toHaveTextContent('2 selected')

	fireEvent.click(screen.getByRole('button', { name: 'Remove 2000s' }))

	expect(window.location.search).toBe('?folder=none')

	expect(bar()).toBeNull()

	expect(checkbox('Select Kid A')).not.toBeChecked()

	// The other bar does not show yet when the chip goes, so its button cannot take the focus.
	expect(screen.getByRole('button', { name: 'Filter' })).not.toHaveFocus()

	expect(document.body).not.toHaveFocus()

	act(() => window.history.back())

	expect(await screen.findByRole('button', { name: 'Remove 2000s' })).toBeInTheDocument()

	expect(bar()).toBeNull()
})

it('has the checkboxes on a phone while a record is selected', () => {
	setup()

	const cell = checkbox('Select Kid A').closest('td')

	expect(cell).toHaveClass('max-sm:hidden')

	// A phone on its side has the width for the checkboxes at all times.
	select('Kid A')

	expect(cell).not.toHaveClass('max-sm:hidden')

	press('Clear selection')

	expect(cell).toHaveClass('max-sm:hidden')
})

it('shows each action as its icon alone on a phone, with its name', () => {
	setup()

	select('Kid A')

	for (const name of ['Move', 'Remove']) {
		expect(within(bar() as HTMLElement).getByRole('button', { name })).toHaveAttribute('aria-label')

		expect(within(bar() as HTMLElement).getByText(name)).toHaveClass('max-sm:hidden')
	}
})

it('gives the Move icon the color of the text, and not a muted one', () => {
	setup()

	select('Kid A')

	expect(within(bar() as HTMLElement).getByRole('button', { name: 'Move' })).toHaveClass(
		'text-inherit',
	)
})

it('selects with a press on a row after the button of a phone', async () => {
	setup()

	fireEvent.click(screen.getByRole('button', { name: 'Select' }))

	expect(bar()).toHaveTextContent('0 selected')

	expect(within(bar() as HTMLElement).getByRole('button', { name: 'Move' })).toBeDisabled()

	expect(within(bar() as HTMLElement).getByRole('button', { name: 'Remove' })).toBeDisabled()

	const row = screen.getByRole('gridcell', { name: 'Kid A' })

	fireEvent.click(row)

	expect(bar()).toHaveTextContent('1 selected')

	expect(checkbox('Select Kid A')).toBeChecked()

	fireEvent.click(row)

	// The bar stays with none, until the user closes it.
	expect(bar()).toHaveTextContent('0 selected')

	press('More')

	await pick('Select all (3)')

	expect(bar()).toHaveTextContent('3 selected')

	expect(window.location.search).toBe('')

	press('Clear selection')

	fireEvent.click(row)

	expect(window.location.search).toBe('?record=r2')
})

it('moves the selected records, and puts each one back in its folder', async () => {
	setup()

	select('In Rainbows', 'Kid A', 'Amnesiac')

	press('Move')

	await pick('Living room')

	expect(await screen.findByText('3 records moved to Living room')).toBeInTheDocument()

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith(['r1', 'r2', 'r3'], 'living')

	expect(bar()).toBeNull()

	vi.mocked(moveRecords).mockClear()

	fireEvent.click(screen.getByRole('button', { name: 'Undo', hidden: true }))

	await waitFor(() => expect(moveRecords).toHaveBeenCalledTimes(2))

	expect(moveRecords).toHaveBeenCalledWith(['r1'], 'office')

	expect(moveRecords).toHaveBeenCalledWith(['r2', 'r3'], null)

	// The records are where they were, so the toast goes.
	await waitFor(() =>
		expect(screen.queryByText('3 records moved to Living room')).not.toBeInTheDocument(),
	)
})

it('marks the folder of the selected records only when they share it', async () => {
	setup()

	select('Kid A', 'Amnesiac')

	press('Move')

	await pick('No folder')

	// They are in no folder already.
	expect(moveRecords).not.toHaveBeenCalled()

	select('In Rainbows')

	await waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull())

	press('Move')

	await pick('No folder')

	expect(await screen.findByText('3 records now in no folder')).toBeInTheDocument()

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith(['r1', 'r2', 'r3'], null)
})

it('moves the selected records into a new folder', async () => {
	setup()

	select('In Rainbows', 'Kid A')

	press('Move')

	await pick('New folder')

	const form = within(await screen.findByRole('dialog', { name: 'New folder' }))

	fireEvent.change(form.getByRole('textbox', { name: 'Name' }), { target: { value: 'Attic' } })

	fireEvent.click(form.getByRole('button', { name: 'Create' }))

	expect(await screen.findByText('2 records moved to Attic')).toBeInTheDocument()

	expect(createFolder).toHaveBeenCalledExactlyOnceWith({ name: 'Attic', recordIds: ['r1', 'r2'] })

	expect(bar()).toBeNull()
})

it('removes the selected records after a yes', async () => {
	setup()

	select('In Rainbows', 'Kid A')

	press('Remove')

	const ask = () => screen.findByRole('alertdialog', { name: 'Remove 2 records?' })

	fireEvent.click(within(await ask()).getByRole('button', { name: 'Cancel' }))

	await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

	expect(bar()).toHaveTextContent('2 selected')

	press('Remove')

	fireEvent.click(within(await ask()).getByRole('button', { name: 'Remove' }))

	await waitFor(() => expect(bar()).toBeNull())

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith(['r1', 'r2'])

	expect(screen.queryByRole('gridcell', { name: 'Kid A' })).not.toBeInTheDocument()

	expect(screen.getByRole('gridcell', { name: 'Amnesiac' })).toBeInTheDocument()
})

it('keeps the selection when Mimir refuses', async () => {
	vi.mocked(moveRecords).mockRejectedValue(new Error('Not moved.'))

	vi.mocked(removeRecords).mockRejectedValue(new Error('Not removed.'))

	setup()

	select('In Rainbows', 'Kid A')

	press('Move')

	await pick('Living room')

	expect(await screen.findByText('Not moved.')).toBeInTheDocument()

	expect(bar()).toHaveTextContent('2 selected')

	press('Remove')

	const question = within(await screen.findByRole('alertdialog', { name: 'Remove 2 records?' }))

	fireEvent.click(question.getByRole('button', { name: 'Remove' }))

	expect(await screen.findByText('Not removed.')).toBeInTheDocument()

	expect(bar()).toHaveTextContent('2 selected')
})
