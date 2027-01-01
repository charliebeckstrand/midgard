// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { RequestError } from 'shared/auth'
import { seed } from 'shared/queries'
import { writeCookie } from 'ui/core'
import { AppearanceProvider } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchRelease } from '../../api/catalog-api'
import { fetchSharedFolders, fetchSharedRecords, fetchSharedTracks } from '../../api/shared-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
// A press or a render starts the first load of the drawer, of the Grid, and of the search. A cold
// load is slow, so the file loads them at collection (CONVENTIONS §10.14).
import '../../components/album-viewer'
import { RecordFinderProvider } from '../../components/record-finder'
import '../../components/record-finder/shared-panels'
import '../../components/record-grid'
import { VinylHeader } from '../../components/vinyl-header'
import { SharedCollectionProvider } from '../../hooks/use-shared-id'
import { recordKeys } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { SETTINGS_COOKIE } from '../../utilities/collection-settings'
import { FOLDERS, makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({
	fetchRelease: vi.fn(),
}))

vi.mock('../../api/shared-api', () => ({
	fetchSharedFolders: vi.fn(),
	fetchSharedRecords: vi.fn(),
	fetchSharedTracks: vi.fn(),
}))

vi.mock('next/navigation', () => import('../next-address'))

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

const rainbows = makeRecord({ folderId: 'living', rating: 4 })

const blues = makeRecord({ id: 'r2', title: 'Pastel Blues', artist: 'Nina Simone', artists: [] })

const writeText = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
	writeCookie(SETTINGS_COOKIE, '')

	vi.mocked(fetchSharedTracks).mockReset().mockResolvedValue(makeRelease().tracks)

	vi.mocked(fetchRelease).mockReset()

	Object.defineProperty(navigator, 'clipboard', {
		configurable: true,
		value: { writeText: writeText.mockReset().mockResolvedValue() },
	})

	return () => writeCookie(SETTINGS_COOKIE, '')
})

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

function makeClient() {
	return new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: false } } })
}

describe('the page of the user', () => {
	function setup() {
		window.history.replaceState(null, '', '/')

		render(
			<QueryClientProvider client={makeClient()}>
				<UIProvider>
					<AppearanceProvider>
						<FolderActionsProvider>
							<RecordFinderProvider>
								<VinylHeader user={user} />
								<Collection
									records={seed<VinylRecord[]>([rainbows, blues])}
									folders={seed(FOLDERS)}
									shareId="c1"
								/>
							</RecordFinderProvider>
						</FolderActionsProvider>
					</AppearanceProvider>
				</UIProvider>
			</QueryClientProvider>,
		)
	}

	/** Opens the menu of the page, and gives its row that shares the collection. */
	async function openShare() {
		press('More')

		// In jsdom, the open menu hides itself, so a row has no name and its text finds it.
		const first = await screen.findByText('Select')

		return within(first.closest('[role="menu"]') as HTMLElement).queryByText('Share')
	}

	it('has Share as the last row of the menu, and not in the bar', async () => {
		setup()

		expect(screen.queryByRole('button', { name: 'Share' })).toBeNull()

		const row = (await openShare())?.closest('[role="menuitem"]')

		const rows = row?.closest('[role="menu"]')?.querySelectorAll('[role="menuitem"]') ?? []

		expect([...rows].at(-1)).toBe(row)
	})

	it('copies the link of the collection where the device has no share sheet', async () => {
		setup()

		fireEvent.click((await openShare()) as HTMLElement)

		expect(await screen.findByText('Link copied')).toBeInTheDocument()

		expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/collection/c1`)
	})

	it('tells that the link was not copied', async () => {
		writeText.mockRejectedValue(new Error('refused'))

		setup()

		fireEvent.click((await openShare()) as HTMLElement)

		expect(await screen.findByText("Couldn't copy the link.")).toBeInTheDocument()
	})
})

describe('a shared page', () => {
	function setup({
		records = [rainbows, blues],
		search = '',
		signedIn = false,
	}: {
		records?: VinylRecord[]
		search?: string
		signedIn?: boolean
	} = {}) {
		window.history.replaceState(null, '', `/collection/c1${search}`)

		const client = makeClient()

		render(
			<QueryClientProvider client={client}>
				<UIProvider>
					<AppearanceProvider>
						<SharedCollectionProvider id="c1">
							<RecordFinderProvider>
								<VinylHeader user={signedIn ? user : undefined} />
								<Collection records={seed(records)} folders={seed(FOLDERS)} />
							</RecordFinderProvider>
						</SharedCollectionProvider>
					</AppearanceProvider>
				</UIProvider>
			</QueryClientProvider>,
		)

		return client
	}

	it('retries a failed refresh of an empty shared collection as a visitor', async () => {
		vi.mocked(fetchSharedRecords)
			.mockRejectedValueOnce(new Error('down'))
			.mockResolvedValueOnce([rainbows])

		const client = setup({ records: [] })

		await act(() => client.invalidateQueries({ queryKey: recordKeys.shared('c1') }))

		const alert = await screen.findByRole('alert')

		expect(screen.getByText('No records yet.')).toBeInTheDocument()

		fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))

		expect(await screen.findByRole('link', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(screen.queryByRole('alert')).toBeNull()

		expect(fetchSharedRecords).toHaveBeenLastCalledWith('c1', expect.anything())

		expect(fetchSharedFolders).not.toHaveBeenCalled()
	})

	it('shows the records with no action, and a way to sign in', () => {
		setup()

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			'/collection/c1?record=r1',
		)

		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')

		for (const name of ['Scan', 'More', /^Select/]) {
			expect(screen.queryByRole('button', { name })).toBeNull()
		}

		expect(screen.queryByRole('checkbox')).toBeNull()
	})

	it('gives a visitor on a phone the settings and the sign-in in the menu', async () => {
		setup()

		press('Account')

		const [settings, signIn] = await screen.findAllByRole('menuitem')

		expect(signIn).toHaveTextContent('Sign in')

		expect(signIn).toHaveAttribute('href', '/login')

		fireEvent.click(settings as HTMLElement)

		expect(await screen.findByRole('dialog', { name: 'Settings' })).toBeInTheDocument()
	})

	it('leaves the long press of a cover to the browser', () => {
		vi.useFakeTimers()

		setup()

		const cover = screen.getByRole('link', { name: /In Rainbows/ })

		const finger = { pointerType: 'touch', isPrimary: true }

		fireEvent.pointerDown(cover, finger)

		act(() => vi.advanceTimersByTime(1000))

		// The menu of the link opens, because nothing prevents it.
		expect(fireEvent.contextMenu(cover)).toBe(true)

		fireEvent.pointerUp(cover, finger)

		fireEvent.click(cover)

		expect(window.location.search).toBe('?record=r1')

		expect(screen.queryByRole('button', { name: 'Done' })).toBeNull()
	})

	it('has no condition and no checkbox in the Grid', async () => {
		writeCookie(SETTINGS_COOKIE, '{"view":"list","hidden":[]}')

		setup()

		// Wait for the Grid only. The idle loads of the page can still be in progress.
		await act(async () => {
			await import('../../components/record-grid')
		})

		const grid = screen.getByRole('grid', { name: 'Records' })

		expect(within(grid).getByRole('columnheader', { name: 'Format' })).toBeInTheDocument()

		expect(within(grid).queryByRole('columnheader', { name: 'Record condition' })).toBeNull()

		expect(within(grid).queryByRole('checkbox')).toBeNull()
	})

	it('opens a record with the rating of the owner, and with no menu', async () => {
		setup({ search: '?record=r1' })

		const drawer = await screen.findByRole('dialog')

		expect(await screen.findByText('15 Step')).toBeInTheDocument()

		expect(vi.mocked(fetchSharedTracks).mock.calls.map(([, id]) => id)).toEqual(['r1'])

		// The catalog answers only the owner.
		expect(fetchRelease).not.toHaveBeenCalled()

		expect(drawer).not.toHaveTextContent('Your notes')

		fireEvent.click(screen.getByRole('button', { name: 'Record details' }))
		const stars = screen.getByRole('img', { name: /Rating/ })

		expect(stars.closest('dd')?.previousElementSibling).toHaveTextContent('Rating')

		expect(stars).toHaveAttribute('data-density', 'sm')

		expect(stars).toHaveClass('align-middle')

		expect(screen.queryByRole('radio')).toBeNull()

		expect(screen.queryByRole('button', { name: /More|Edit/ })).toBeNull()

		expect(screen.getByRole('link', { name: 'Living room' })).toHaveAttribute(
			'href',
			'/collection/c1?folder=living',
		)
	})

	it('reads the tracks again through the shared collection on Retry', async () => {
		vi.mocked(fetchSharedTracks).mockRejectedValueOnce(new RequestError('No.', 404))

		setup({ search: '?record=r1' })

		fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))

		expect(await screen.findByText('15 Step')).toBeInTheDocument()

		expect(fetchRelease).not.toHaveBeenCalled()
	})

	it('has no row for the rating of a record that has none', async () => {
		setup({ search: '?record=r2' })

		expect(await screen.findByRole('dialog', { name: blues.title })).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Record details' }))
		const terms = screen.getAllByRole('term').map(({ textContent }) => textContent)

		expect(terms).toContain('Genres')

		expect(terms).not.toContain('Rating')
	})

	it('shows the records of a folder, and stays in the shared collection', () => {
		setup({ search: '?folder=living' })

		expect(screen.queryByRole('link', { name: /Pastel Blues/ })).toBeNull()

		const all = screen.getByRole('link', { name: 'Collection' })

		expect(all).toHaveAttribute('href', '/collection/c1')

		fireEvent.click(all)

		expect(window.location.pathname + window.location.search).toBe('/collection/c1')

		expect(screen.getByRole('link', { name: /Pastel Blues/ })).toBeInTheDocument()
	})

	it('lists the folders with no way to change them', async () => {
		setup()

		// The button has the count too, and jsdom gives its name no space before it.
		fireEvent.click(screen.getByRole('button', { name: /^Collection ?\(2\)$/ }))

		const items = await screen.findAllByRole('menuitemcheckbox')

		expect(items.map((item) => item.textContent)).toEqual([
			'Collection (2)',
			'Living room (1)',
			'Office (0)',
			'No folder (1)',
		])

		expect(screen.queryByRole('menuitem')).toBeNull()
	})

	it('does not sort by the condition, which it does not tell', async () => {
		writeCookie(SETTINGS_COOKIE, '{"sort":["condition","desc"]}')

		setup()

		press('Sort: Date added, Newest first')

		await screen.findByRole('menuitemcheckbox', { name: 'Title' })

		expect(screen.queryByRole('menuitemcheckbox', { name: 'Record condition' })).toBeNull()
	})

	it('has only the pictures of the views in its settings', async () => {
		setup({ signedIn: true })

		press('Settings')

		fireEvent.click(await screen.findByRole('tab', { name: 'Collection' }))

		expect(await screen.findByRole('combobox', { name: 'Show as' })).toBeInTheDocument()

		expect(screen.getByRole('combobox', { name: 'List cover size' })).toBeInTheDocument()

		expect(screen.queryByRole('combobox', { name: 'Visibility' })).toBeNull()
	})

	it('searches only the collection', async () => {
		setup()

		press('Search')

		const field = await screen.findByRole('combobox', { name: 'Search' })

		fireEvent.change(field, { target: { value: 'nothing like it' } })

		expect(await screen.findByRole('option', { name: 'No records found.' })).toBeInTheDocument()

		expect(
			await screen.findByText('No records found.', { selector: '[aria-live="polite"]' }),
		).toBeInTheDocument()

		// The row that leads to the catalog is not there.
		expect(screen.queryByRole('option', { name: 'Search all records' })).toBeNull()

		fireEvent.change(field, { target: { value: 'pastel' } })

		const options = await screen.findAllByRole('option')

		expect(options.map((option) => option.textContent)).toEqual([
			expect.stringContaining('Pastel Blues'),
		])

		expect(screen.queryByRole('radio')).toBeNull()

		fireEvent.click(options[0] as HTMLElement)

		expect(await screen.findByRole('dialog', { name: 'Pastel Blues' })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Record actions' })).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(screen.getByRole('combobox', { name: 'Search' })).toHaveValue('pastel')
	})

	it('closes the search for the records of a folder', async () => {
		setup()

		press('Search')

		fireEvent.change(await screen.findByRole('combobox', { name: 'Search' }), {
			target: { value: 'rainbows' },
		})

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Record details' }))
		fireEvent.click(await screen.findByRole('link', { name: 'Living room' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('tells that a collection has no records, with no way to add one', () => {
		setup({ records: [] })

		expect(screen.getByText('No records yet.')).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: /Scan|Search all/ })).toBeNull()
	})
})
