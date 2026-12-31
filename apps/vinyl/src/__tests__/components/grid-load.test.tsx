// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Suspense } from 'react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { expect, it, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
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
}))

vi.mock('next/navigation', () => import('../next-address'))

// The code of the Grid is slow to load the first time, so the file loads it at collection
// (CONVENTIONS §10.14).
await vi.importActual('../../components/record-grid')

it('starts the Grid load only on a wide screen and keeps the wall or phone list until it is ready', async () => {
	const phone = Object.assign(new EventTarget(), {
		matches: true,
		media: '(width < 40rem)',
		onchange: null,
		addListener() {},
		removeListener() {},
	})
	const resize = (narrow: boolean) => {
		act(() => {
			phone.matches = narrow
			phone.dispatchEvent(new Event('change'))
		})
	}
	const match = window.matchMedia.bind(window)
	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		query === phone.media ? phone : match(query),
	)

	// Run only the work scheduled when the screen widens. A Grid already
	// scheduled on the phone would never start in this test.
	const idle: Array<() => void> = []
	vi.stubGlobal('requestIdleCallback', (call: () => void) => idle.push(call))
	vi.stubGlobal('cancelIdleCallback', vi.fn())

	render(
		<AppProviders>
			<CollectionSettingsProvider cookie={undefined}>
				<FolderActionsProvider>
					<RecordFinderProvider>
						<Suspense fallback={<p>Loading records</p>}>
							<Collection records={seed([makeRecord()])} folders={seed(FOLDERS)} />
						</Suspense>
					</RecordFinderProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</AppProviders>,
	)

	const waiting = idle.length

	expect(code.asked).not.toHaveBeenCalled()

	resize(false)

	const wide = idle.slice(waiting)

	expect(wide.length).toBeGreaterThan(0)

	for (const load of wide) load()

	await waitFor(() => expect(code.asked).toHaveBeenCalledOnce())

	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	// The switch answers the press at once.
	expect(screen.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true')

	expect(screen.getByRole('link', { name: /In Rainbows/ })).toBeVisible()

	fireEvent.click(screen.getByRole('tab', { name: 'Grid' }))

	// The phone can show List while the Grid is still loading. Rotating
	// back to landscape must keep that same row visible until the code arrives.
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			observe() {}
			unobserve() {}
		},
	)
	resize(true)

	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	const row = screen.getByRole('button', { name: /In Rainbows/ })

	resize(false)

	expect(row).toBeVisible()

	expect(screen.queryByText('Loading records')).toBeNull()

	// Wait for React to render the Grid after its code arrives.
	await act(async () => {
		code.release()

		await import('../../components/record-grid')
	})

	expect(screen.getByRole('grid', { name: 'Records' })).toBeInTheDocument()

	expect(row).not.toBeInTheDocument()

	expect(screen.queryByRole('link', { name: /In Rainbows/ })).toBeNull()
})
