// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { seed } from 'shared/queries'
import { writeCookie } from 'ui/core'
import { AppearanceProvider } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCatalogTracks, fetchSharedCatalogTracks } from '../../api/catalog-api'
import { fetchSharedTracks } from '../../api/shared-api'
import { saveSharing } from '../../api/sharing-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
import { ImportProvider } from '../../components/import-dialog'
import { RecordFinderProvider } from '../../components/record-finder'
import { VinylHeader } from '../../components/vinyl-header'
import { SharedCollectionProvider } from '../../hooks/use-shared-id'
import type { VinylRecord } from '../../types'
import { SETTINGS_COOKIE } from '../../utilities/collection-settings'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({
	fetchCatalogTracks: vi.fn(),
	fetchSharedCatalogTracks: vi.fn(),
}))

vi.mock('../../api/shared-api', () => ({
	fetchSharedFolders: vi.fn(),
	fetchSharedRecords: vi.fn(),
	fetchSharedTracks: vi.fn(),
}))

vi.mock('../../api/sharing-api', () => ({ fetchSharing: vi.fn(), saveSharing: vi.fn() }))

vi.mock('../../api/snapshots-api', () => ({ fetchSnapshots: vi.fn(async () => []) }))

vi.mock('next/navigation', () => import('../next-address'))

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

const rainbows = makeRecord({ folderId: 'living', rating: 4 })

const blues = makeRecord({ id: 'r2', title: 'Pastel Blues', artist: 'Nina Simone', artists: [] })

const writeText = vi.fn<(text: string) => Promise<void>>()

// The code of the drawer and of the search is slow to load the first time, so no test waits for it.
beforeAll(async () => {
	await import('../../components/record-drawer')

	await import('../../components/record-finder/shared-panels')
})

beforeEach(() => {
	writeCookie(SETTINGS_COOKIE, '')

	vi.mocked(fetchSharedTracks)
		.mockReset()
		.mockResolvedValue([{ id: 'r1', tracks: rainbows.tracks }])

	vi.mocked(fetchCatalogTracks).mockReset()

	vi.mocked(fetchSharedCatalogTracks).mockReset()

	vi.mocked(saveSharing).mockReset()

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
	function setup(isPublic = true) {
		window.history.replaceState(null, '', '/')

		render(
			<QueryClientProvider client={makeClient()}>
				<UIProvider>
					<AppearanceProvider>
						<FolderActionsProvider>
							<RecordFinderProvider>
								<ImportProvider>
									<VinylHeader user={user} />
									<Collection
										records={seed<VinylRecord[]>([rainbows, blues])}
										folders={seed(FOLDERS)}
										sharing={seed({ id: 'c1', isPublic })}
									/>
								</ImportProvider>
							</RecordFinderProvider>
						</FolderActionsProvider>
					</AppearanceProvider>
				</UIProvider>
			</QueryClientProvider>,
		)
	}

	/** Opens the tab of the app in the settings, and gives the field of who sees the collection. */
	async function openSharing() {
		press('Settings')

		fireEvent.click(await screen.findByRole('tab', { name: 'Collection' }))

		return screen.findByRole('combobox', { name: 'Visibility' })
	}

	/** Opens the menu of the page, and gives its row that shares the collection. */
	async function openShare() {
		press('More')

		// In jsdom, the open menu hides itself, so a row has no name and its text finds it.
		const importRow = await screen.findByText('Import')

		return within(importRow.closest('[role="menu"]') as HTMLElement).queryByText('Share')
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

	it('makes the collection private in the settings, and then has no row that shares it', async () => {
		vi.mocked(saveSharing).mockResolvedValue({ id: 'c1', isPublic: false })

		setup()

		const field = await openSharing()

		expect(field).toHaveTextContent('Public')

		fireEvent.click(field)

		fireEvent.click(await screen.findByRole('option', { name: 'Private' }))

		await waitFor(() => expect(field).toHaveTextContent('Private'))

		expect(vi.mocked(saveSharing).mock.calls[0]?.[0]).toBe(false)

		press('Close')

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(await openShare()).toBeNull()
	})

	it('keeps the collection public when the save fails', async () => {
		vi.mocked(saveSharing).mockRejectedValue(new Error('offline'))

		setup()

		const field = await openSharing()

		fireEvent.click(field)

		fireEvent.click(await screen.findByRole('option', { name: 'Private' }))

		await waitFor(() => expect(saveSharing).toHaveBeenCalled())

		await waitFor(() => expect(field).toHaveTextContent('Public'))
	})

	it('has no row that shares a private collection', async () => {
		setup(false)

		expect(await openShare()).toBeNull()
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

		render(
			<QueryClientProvider client={makeClient()}>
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
	}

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

	it('has no price and no checkbox in the Grid', async () => {
		writeCookie(SETTINGS_COOKIE, '{"view":"grid","hidden":[]}')

		setup()

		const grid = await screen.findByRole('grid', { name: 'Records' })

		expect(within(grid).getByRole('columnheader', { name: 'Record condition' })).toBeInTheDocument()

		expect(within(grid).queryByRole('columnheader', { name: 'Price' })).toBeNull()

		expect(within(grid).queryByRole('checkbox')).toBeNull()
	})

	it('leads the signed-in reader to their own collection', async () => {
		setup({ signedIn: true })

		press('Account')

		expect(await screen.findByRole('menuitem', { name: 'Your collection' })).toHaveAttribute(
			'href',
			'/',
		)
	})

	it('opens a record with the rating of the owner, and with no menu', async () => {
		setup({ search: '?record=r1' })

		const drawer = await screen.findByRole('dialog')

		expect(await screen.findByText('15 Step')).toBeInTheDocument()

		expect(vi.mocked(fetchSharedTracks).mock.calls[0]?.[0]).toBe('c1')

		expect(drawer).not.toHaveTextContent('Price')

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

	it('has no row for the rating of a record that has none', async () => {
		setup({ search: '?record=r2' })

		expect(await screen.findByRole('dialog', { name: blues.title })).toBeInTheDocument()

		const terms = screen.getAllByRole('term').map(({ textContent }) => textContent)

		expect(terms).toContain('Genres')

		expect(terms).not.toContain('Rating')
	})

	it('reads the tracks of the catalog for a record that stores none', async () => {
		vi.mocked(fetchSharedTracks).mockResolvedValue([])

		vi.mocked(fetchSharedCatalogTracks).mockResolvedValue([
			{ position: 'A2', title: 'Bodysnatchers' },
		])

		setup({ search: '?record=r1' })

		expect(await screen.findByText('Bodysnatchers')).toBeInTheDocument()

		// The visitor reads the open record, and fills in no other one.
		expect(vi.mocked(fetchSharedCatalogTracks).mock.calls.map(([, id]) => id)).toEqual(['r1'])

		expect(fetchCatalogTracks).not.toHaveBeenCalled()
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

	it('does not sort by the price, which it does not tell', async () => {
		writeCookie(SETTINGS_COOKIE, '{"sort":["paid","desc"]}')

		setup()

		press('Sort: Date added, Newest first')

		await screen.findByRole('menuitemcheckbox', { name: 'Title' })

		expect(screen.queryByRole('menuitemcheckbox', { name: 'Price' })).toBeNull()
	})

	it('has only the size of the covers in its settings', async () => {
		setup({ signedIn: true })

		press('Settings')

		fireEvent.click(await screen.findByRole('tab', { name: 'Collection' }))

		expect(await screen.findByRole('combobox', { name: 'Grid cover size' })).toBeInTheDocument()

		expect(screen.queryByRole('combobox', { name: 'Visibility' })).toBeNull()
	})

	it('searches only the collection', async () => {
		setup()

		press('Search')

		const field = await screen.findByRole('combobox', { name: 'Search' })

		fireEvent.change(field, { target: { value: 'nothing like it' } })

		expect(await screen.findByText('No records found.')).toBeInTheDocument()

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

		fireEvent.click(screen.getByRole('link', { name: 'Search' }))

		expect(screen.getByRole('combobox', { name: 'Search' })).toHaveValue('pastel')
	})

	it('closes the search for the records of a folder', async () => {
		setup()

		press('Search')

		fireEvent.change(await screen.findByRole('combobox', { name: 'Search' }), {
			target: { value: 'rainbows' },
		})

		fireEvent.click(await screen.findByRole('option', { name: /In Rainbows/ }))

		fireEvent.click(await screen.findByRole('link', { name: 'Living room' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('tells that a collection has no records, with no way to add one', () => {
		setup({ records: [] })

		expect(screen.getByText('No records yet.')).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: /Scan|Import/ })).toBeNull()
	})
})
