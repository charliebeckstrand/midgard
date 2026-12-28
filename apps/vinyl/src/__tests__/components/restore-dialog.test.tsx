// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchFolders } from '../../api/folders-api'
import { fetchRecords, fetchTracks } from '../../api/records-api'
import { fetchSnapshots, restoreSnapshot } from '../../api/snapshots-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import type { VinylRecord } from '../../types'
import { FOLDERS, makeRecord, makeSnapshot } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	fetchTracks: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({ fetchFolders: vi.fn() }))

vi.mock('../../api/snapshots-api', () => ({ fetchSnapshots: vi.fn(), restoreSnapshot: vi.fn() }))

vi.mock('next/navigation', () => import('../next-address'))

const rainbows = makeRecord()

const kidA = makeRecord({ id: 'r2', title: 'Kid A' })

/** The collection of now, and that of yesterday. */
const snapshots = [
	makeSnapshot(),
	makeSnapshot({ id: 's0', createdAt: '2026-12-26T20:00:00.000Z', recordCount: 1 }),
]

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue([rainbows])

	vi.mocked(fetchTracks).mockReset().mockResolvedValue([])

	vi.mocked(fetchSnapshots).mockReset().mockResolvedValue(snapshots)

	vi.mocked(restoreSnapshot).mockReset()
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

/** Opens the snapshots from the menu of the collection. */
async function openFromMenu() {
	fireEvent.click(screen.getByRole('button', { name: 'More' }))

	const row = await waitFor(() => {
		const found = [...document.querySelectorAll('[role="menuitem"]')].find(
			({ textContent }) => textContent === 'Restore',
		)

		expect(found).toBeDefined()

		return found as HTMLElement
	})

	fireEvent.click(row)

	return screen.findByRole('dialog', { name: 'Restore' })
}

it('shows the loader until the snapshots come', async () => {
	vi.mocked(fetchSnapshots).mockReturnValue(new Promise(() => {}))

	setup()

	const dialog = within(await openFromMenu())

	expect(dialog.getByText('Loading snapshots').closest('[data-slot="loading-grid"]')).not.toBeNull()
})

it('restores a snapshot, and takes the restore back', async () => {
	setup()

	const dialog = await openFromMenu()

	const rows = await within(dialog).findAllByRole('listitem')

	expect(rows.map((row) => within(row).getByText(/record/).textContent)).toEqual([
		'3 records',
		'1 record',
	])

	expect(within(dialog).getByText('Saved before an import or a restore.')).toBeInTheDocument()

	const button = within(rows[1] as HTMLElement).getByRole('button', {
		name: /^Restore Dec 26, 2026/,
	})

	const before = makeSnapshot({ id: 'before', recordCount: 7 })

	vi.mocked(restoreSnapshot).mockResolvedValue(before)

	vi.mocked(fetchSnapshots).mockResolvedValue([before, ...snapshots])

	vi.mocked(fetchRecords).mockResolvedValue([kidA])

	fireEvent.click(button)

	const undo = await screen.findByRole('button', { name: 'Undo' })

	expect(screen.getByText('Collection restored')).toBeInTheDocument()

	expect(restoreSnapshot).toHaveBeenCalledExactlyOnceWith('s0')

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	expect(screen.getByText('Kid A')).toBeInTheDocument()

	expect(screen.queryByText('In Rainbows')).toBeNull()

	// The records of the snapshot can keep other tracks than those of before.
	expect(fetchTracks).toHaveBeenCalledTimes(2)

	expect(within(await openFromMenu()).getByText('7 records')).toBeInTheDocument()

	vi.mocked(fetchRecords).mockResolvedValue([rainbows])

	fireEvent.click(undo)

	expect(await screen.findByText('In Rainbows')).toBeInTheDocument()

	expect(restoreSnapshot).toHaveBeenLastCalledWith('before')
})

it('restores one snapshot at a time, and keeps them after a failure', async () => {
	let fail = (_error: Error) => {}

	vi.mocked(restoreSnapshot).mockImplementation(() => new Promise((_, reject) => (fail = reject)))

	setup()

	const dialog = await openFromMenu()

	const buttons = await within(dialog).findAllByRole('button', { name: /^Restore/ })

	fireEvent.click(buttons[0] as HTMLElement)

	await waitFor(() => expect(buttons[1]).toBeDisabled())

	await waitFor(() => expect(restoreSnapshot).toHaveBeenCalled())

	await act(async () => fail(new RequestError('Not restored.', 500)))

	expect(await screen.findByText('Not restored.')).toBeInTheDocument()

	await waitFor(() => expect(buttons[1]).toBeEnabled())

	expect(dialog).not.toHaveAttribute('inert')
})

it('tells that there is no snapshot', async () => {
	vi.mocked(fetchSnapshots).mockResolvedValue([])

	setup()

	const dialog = await openFromMenu()

	expect(
		await within(dialog).findByText('No snapshots yet. The next import saves one.'),
	).toBeInTheDocument()
})

it('tells that the snapshots did not load', async () => {
	vi.mocked(fetchSnapshots).mockRejectedValue(new RequestError('No.', 401))

	setup()

	const dialog = await openFromMenu()

	expect(await within(dialog).findByText("Couldn't load the snapshots.")).toBeInTheDocument()
})

it('restores from an empty collection', async () => {
	vi.mocked(restoreSnapshot).mockResolvedValue(makeSnapshot({ id: 'before', recordCount: 0 }))

	setup([])

	fireEvent.click(await screen.findByRole('button', { name: 'Restore' }))

	const dialog = await screen.findByRole('dialog', { name: 'Restore' })

	const [first] = await within(dialog).findAllByRole('button', { name: /^Restore/ })

	fireEvent.click(first as HTMLElement)

	expect(await screen.findByText('In Rainbows')).toBeInTheDocument()

	expect(restoreSnapshot).toHaveBeenCalledExactlyOnceWith('s1')
})

it('shows no restore in an empty collection while no snapshot has a record', async () => {
	vi.mocked(fetchSnapshots).mockResolvedValue([makeSnapshot({ recordCount: 0 })])

	setup([])

	const button = screen.getByText('Restore').closest('button') as HTMLElement

	// The dialog and the button read the same list, so the button knows what the dialog shows.
	fireEvent.click(button)

	expect(await screen.findByText('0 records')).toBeInTheDocument()

	expect(button).toHaveClass('invisible')
})

it('takes the toast of a restore away after a time, because its snapshot stays in the list', async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true })

	vi.mocked(restoreSnapshot).mockResolvedValue(makeSnapshot({ id: 'before' }))

	setup()

	const dialog = await openFromMenu()

	const [first] = await within(dialog).findAllByRole('button', { name: /^Restore/ })

	fireEvent.click(first as HTMLElement)

	expect(await screen.findByText('Collection restored')).toBeInTheDocument()

	await act(() => vi.advanceTimersByTimeAsync(9000))

	expect(screen.queryByText('Collection restored')).toBeNull()
})
