// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { expect, it, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
import { FOLDERS, makeRecord } from '../fixtures'

/** The connection of the user, which is down until a test brings it back. */
const connection = vi.hoisted(() => ({ up: false }))

vi.mock('../../components/record-drawer', async (importActual) => {
	if (!connection.up) throw new Error('No connection.')

	return importActual()
})

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(() => new Promise(() => {})),
}))

vi.mock('next/navigation', () => import('../next-address'))

// The code of the drawer is slow to load the first time, so the file loads it at collection
// (CONVENTIONS §10.14).
await vi.importActual('../../components/record-drawer')

it('tells that the code of the drawer did not load, and loads it with the next press', async () => {
	vi.stubGlobal('requestIdleCallback', vi.fn())

	render(
		<AppProviders>
			<CollectionSettingsProvider cookie={undefined}>
				<FolderActionsProvider>
					<RecordFinderProvider>
						<Collection records={seed([makeRecord()])} folders={seed(FOLDERS)} />
					</RecordFinderProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</AppProviders>,
	)

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	expect(await screen.findByText("Couldn't open the record.")).toBeInTheDocument()

	expect(window.location.search).toBe('')

	connection.up = true

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	expect(await screen.findByRole('dialog')).toHaveTextContent('In Rainbows')
})
