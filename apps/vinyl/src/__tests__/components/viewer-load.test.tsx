// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { expect, it, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
import { FOLDERS, makeRecord } from '../fixtures'

/** The connection of the user, which is down until a test brings it back. */
const connection = vi.hoisted(() => ({ up: false, asked: vi.fn() }))

vi.mock('../../components/album-viewer', async (importActual) => {
	connection.asked()

	if (!connection.up) throw new Error('No connection.')

	return importActual()
})

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(() => new Promise(() => {})),
}))

vi.mock('next/navigation', () => import('../next-address'))

// The code of the viewer is slow to load the first time, so the file loads it at collection
// (CONVENTIONS §10.14).
await vi.importActual('../../components/album-viewer')

it('loads the viewer on touch, reports a failure only on click, and retries', async () => {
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

	const link = screen.getByRole('link', { name: /In Rainbows/ })

	expect(connection.asked).not.toHaveBeenCalled()

	fireEvent.pointerDown(link, { pointerType: 'touch', isPrimary: true })

	fireEvent.pointerCancel(link)

	await waitFor(() => expect(connection.asked).toHaveBeenCalledOnce())

	expect(window.location.search).toBe('')

	expect(screen.queryByRole('dialog')).toBeNull()

	expect(screen.queryByText("Couldn't open the record.")).toBeNull()

	fireEvent.click(link)

	expect(await screen.findByText("Couldn't open the record.")).toBeInTheDocument()

	expect(window.location.search).toBe('')

	// A record that the address opens leaves the address too.
	act(() => window.history.pushState(null, '', '/?record=r1'))

	await waitFor(() => expect(window.location.search).toBe(''))

	connection.up = true

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	expect(await screen.findByRole('dialog')).toHaveTextContent('In Rainbows')
})
