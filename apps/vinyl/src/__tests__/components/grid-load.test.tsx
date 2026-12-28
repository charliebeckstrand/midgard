// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeAll, expect, it, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import { FOLDERS, makeRecord } from '../fixtures'

/** Holds the code of the Grid back until a test lets it load. */
const code = vi.hoisted(() => {
	let release = () => {}

	const loaded = new Promise<void>((resolve) => {
		release = resolve
	})

	return { asked: vi.fn(), loaded, release }
})

vi.mock('../../components/record-grid', async (importActual) => {
	code.asked()

	await code.loaded

	return importActual()
})

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(() => new Promise(() => {})),
	fetchTracks: vi.fn(() => new Promise(() => {})),
}))

vi.mock('../../api/snapshots-api', () => ({ fetchSnapshots: vi.fn(async () => []) }))

vi.mock('next/navigation', () => import('../next-address'))

// The code of the Grid is slow to load the first time, so the test does not wait for it.
beforeAll(() => vi.importActual('../../components/record-grid'))

it('loads the code of the Grid in idle time, and keeps the covers until it is there', async () => {
	// The idle load runs at once here.
	vi.stubGlobal('requestIdleCallback', (call: () => void) => {
		call()

		return 0
	})

	render(
		<AppProviders>
			<CollectionSettingsProvider cookie={undefined}>
				<FolderActionsProvider>
					<ImportProvider>
						<RecordFinderProvider>
							<Collection records={seed([makeRecord()])} folders={seed(FOLDERS)} />
						</RecordFinderProvider>
					</ImportProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</AppProviders>,
	)

	await waitFor(() => expect(code.asked).toHaveBeenCalledOnce())

	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	// The switch answers the press at once.
	expect(screen.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true')

	expect(screen.getByRole('link', { name: /In Rainbows/ })).toBeVisible()

	// The stub also starts the other idle loads of the page, so the wait is for only the code of the
	// Grid. In `act`, React then renders the whole Grid before the check, with no time limit of its own.
	await act(async () => {
		code.release()

		await import('../../components/record-grid')
	})

	expect(screen.getByRole('grid', { name: 'Records' })).toBeInTheDocument()

	expect(screen.queryByRole('link', { name: /In Rainbows/ })).toBeNull()
})
