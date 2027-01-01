// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider, ViewField } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
// The first row that the List shows starts the first load of the Grid. A cold load is slow, so the
// file loads the Grid at collection (CONVENTIONS §10.14).
import '../../components/record-grid'
import { SETTINGS_COOKIE } from '../../utilities/collection-settings'
import { FOLDERS, makeRecord } from '../fixtures'
import { showView } from '../show-view'

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({ fetchRelease: vi.fn(() => new Promise(() => {})) }))

vi.mock('next/navigation', () => import('../next-address'))

const records = [
	makeRecord({ id: 'r1', title: 'In Rainbows', releasedOn: '2007', genres: ['alternative rock'] }),
	makeRecord({
		id: 'r2',
		title: 'Pastel Blues',
		artist: 'Nina Simone',
		artists: [{ id: 'nina', name: 'Nina Simone' }],
		releasedOn: '1965',
		genres: ['jazz'],
	}),
	makeRecord({
		id: 'r3',
		title: 'Rumours',
		artist: 'Fleetwood Mac',
		releasedOn: '1977',
		genres: ['rock'],
	}),
]

beforeEach(() => {
	// The end of the life of the cookie, so that no test starts with the view of another.
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
	document.cookie = `${SETTINGS_COOKIE}=; path=/; max-age=0`
})

function setup(address = '/') {
	window.history.replaceState(null, '', address)

	render(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })}
		>
			<UIProvider>
				<CollectionSettingsProvider cookie={undefined}>
					<FolderActionsProvider>
						<RecordFinderProvider>
							<ViewField />
							<Collection records={seed(records)} folders={seed(FOLDERS)} />
						</RecordFinderProvider>
					</FolderActionsProvider>
				</CollectionSettingsProvider>
			</UIProvider>
		</QueryClientProvider>,
	)
}

/** The title and the artist of each cover. */
const tiles = () => screen.queryAllByRole('link').map((link) => link.textContent)

/** Opens the filter, and gives its dialog. */
async function openFilter() {
	fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))

	const dialog = await screen.findByRole('dialog', { name: 'Filter' })

	return {
		...within(dialog),
		async waitForClose() {
			// Check the node while the dialog moves out. A failed DOM assertion copies the whole dialog.
			await waitFor(() => expect(dialog.isConnected).toBe(false))

			expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
		},
	}
}

/** Picks an option of a field of the dialog, and closes the list. */
async function pick(dialog: ReturnType<typeof within>, field: string, option: string) {
	const button = dialog.getByRole('combobox', { name: field })

	fireEvent.click(button)

	fireEvent.click(await screen.findByRole('option', { name: option }))

	fireEvent.click(button)
}

it('filters the records on the press of the button, and not before', async () => {
	setup()

	const dialog = await openFilter()

	await pick(dialog, 'Decade', '1970s')

	expect(window.location.search).toBe('')

	fireEvent.click(dialog.getByRole('button', { name: 'Show 1 record' }))

	expect(window.location.search).toBe('?decade=1970')

	expect(tiles()).toEqual(['RumoursFleetwood Mac'])

	expect(screen.getByRole('button', { name: 'Filter, on' })).toBeInTheDocument()
})

it('has the present filter in its fields, and a close changes nothing', async () => {
	setup('/?decade=1970')

	const dialog = await openFilter()

	expect(dialog.getByRole('combobox', { name: 'Decade' })).toHaveTextContent('1970s')

	await pick(dialog, 'Genre', 'Rock')

	fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

	await dialog.waitForClose()

	expect(window.location.search).toBe('?decade=1970')

	const again = await openFilter()

	expect(again.getByRole('combobox', { name: 'Genre' })).toHaveTextContent('Any')
})

it('does not show a filter that no record matches', async () => {
	setup('/?decade=1970')

	const dialog = await openFilter()

	await pick(dialog, 'Genre', 'Jazz')

	expect(dialog.getByRole('button', { name: 'Show 0 records' })).toBeDisabled()

	fireEvent.click(dialog.getByRole('button', { name: 'Clear filters' }))

	fireEvent.click(dialog.getByRole('button', { name: 'Show 3 records' }))

	expect(window.location.search).toBe('')

	expect(tiles()).toHaveLength(3)
})

it('offers to clear the filters only while a field has a pick', async () => {
	setup()

	const dialog = await openFilter()

	expect(dialog.queryByText('Clear filters')).not.toBeInTheDocument()

	fireEvent.click(dialog.getByRole('combobox', { name: 'Decade' }))

	const seventies = await screen.findByRole('option', { name: '1970s' })

	fireEvent.click(seventies)

	expect(dialog.getByText('Clear filters')).toBeInTheDocument()

	fireEvent.click(seventies)

	expect(dialog.queryByText('Clear filters')).not.toBeInTheDocument()
})

it('keeps a pick of the address in its list after the user removes it', async () => {
	setup('/?condition=M')

	const dialog = await openFilter()

	const condition = dialog.getByRole('combobox', { name: 'Record condition' })

	fireEvent.click(condition)

	const mint = await screen.findByRole('option', { name: 'Mint' })

	fireEvent.click(mint)

	expect(condition).toHaveTextContent('Any')

	expect(mint).toBeInTheDocument()

	fireEvent.click(mint)

	expect(condition).toHaveTextContent('Mint')
})

it('disables a field that no record has a value for', async () => {
	setup()

	const dialog = await openFilter()

	expect(dialog.getByRole('combobox', { name: 'Record condition' })).toBeDisabled()

	expect(dialog.getByRole('combobox', { name: 'Rating' })).toBeEnabled()
})

it('removes one pick with its chip, and keeps the focus near it', async () => {
	setup('/?decade=1960&decade=1970&rating=0')

	expect(screen.getAllByRole('listitem').map((chip) => chip.textContent)).toEqual([
		'1960s',
		'1970s',
		'Not rated',
	])

	fireEvent.click(screen.getByRole('button', { name: 'Remove 1970s' }))

	expect(window.location.search).toBe('?decade=1960&rating=0')

	expect(screen.getByRole('button', { name: 'Remove Not rated' })).toHaveFocus()

	// The live region tells the new result.
	expect(await screen.findByText('1 of 3 records')).toHaveAttribute('aria-live')

	fireEvent.click(screen.getByRole('button', { name: 'Remove Not rated' }))

	expect(screen.getByRole('button', { name: 'Remove 1960s' })).toHaveFocus()

	fireEvent.click(screen.getByRole('button', { name: 'Remove 1960s' }))

	expect(window.location.search).toBe('')

	expect(screen.getByRole('button', { name: 'Filter' })).toHaveFocus()
})

it('tells that no record matches the address, and clears the filter', () => {
	setup('/?decade=1950')

	expect(screen.getByText('No records match.')).toBeInTheDocument()

	expect(screen.getByRole('listitem')).toHaveTextContent('1950s')

	fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

	expect(tiles()).toHaveLength(3)

	expect(screen.getByRole('button', { name: 'Filter' })).toHaveFocus()
})

it('has no columns to manage while no row shows', async () => {
	setup('/?decade=1950')

	await showView('List')

	expect(screen.queryByRole('button', { name: 'Columns' })).not.toBeInTheDocument()

	fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

	// Wait for the Grid only. The idle loads of the page can still be in progress.
	await act(async () => {
		await import('../../components/record-grid')
	})

	expect(screen.getByRole('button', { name: 'Columns' })).toBeInTheDocument()
})

it('filters the records of an artist', () => {
	setup('/?artist=nina&decade=1960')

	expect(tiles()).toEqual(['Pastel BluesNina Simone'])
})

it('makes no step in the history for the filter that is on', async () => {
	setup('/?genre=jazz&decade=1960')

	const steps = window.history.length

	const dialog = await openFilter()

	fireEvent.click(dialog.getByRole('button', { name: 'Show 1 record' }))

	await dialog.waitForClose()

	expect(window.history.length).toBe(steps)
})

it('has the sort and the filter as icons at the end of the foot', () => {
	setup()

	const foot = document.querySelector<HTMLElement>('[data-slot="collection-foot"]') as HTMLElement

	const buttons = within(foot).getAllByRole('button')

	expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
		null,
		'Sort: Date added, Newest first',
		'Filter',
	])

	for (const button of buttons.slice(1)) expect(button).toHaveTextContent('')
})
