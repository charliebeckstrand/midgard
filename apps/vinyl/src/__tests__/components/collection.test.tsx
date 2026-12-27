// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchRecord } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { RecordFinderProvider } from '../../components/record-finder'
import type { VinylRecord } from '../../types'
import { makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({ fetchRecord: vi.fn(), fetchRecords: vi.fn() }))

vi.mock('next/navigation', () => ({
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const rainbows = makeRecord({
	country: 'US',
	color: 'Transparent red',
	notes: 'A gift',
	cover: { kind: 'release', id: 'united' },
})

const blues = makeRecord({ id: 'r2', title: 'Pastel Blues', artist: 'Nina Simone' })

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchRecord).mockReset().mockResolvedValue(rainbows)
})

function setup(records: VinylRecord[] = [rainbows, blues]) {
	const initial = seed(records)

	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: 60_000, retry: false } },
	})

	// Next renders the reader of the params again when the address changes.
	const page = () => (
		<QueryClientProvider client={client}>
			<UIProvider>
				<RecordFinderProvider>
					<Collection initial={initial} />
				</RecordFinderProvider>
			</UIProvider>
		</QueryClientProvider>
	)

	const { rerender } = render(page())

	return { update: () => rerender(page()) }
}

it('shows the cover, the title, and the artist of each record', () => {
	setup()

	const [first, second] = screen.getAllByRole('link')

	expect(first).toHaveTextContent('In RainbowsRadiohead')

	expect(first?.querySelector('img')).toHaveAttribute(
		'src',
		'https://coverartarchive.org/release/united/front-500',
	)

	expect(second).toHaveTextContent('Pastel BluesNina Simone')

	expect(second?.querySelector('img')).toBeNull()
})

it('opens a record in the address, and closes it', async () => {
	window.history.replaceState(null, '', '/?artist=radiohead')

	const { update } = setup()

	const link = screen.getByRole('link', { name: /In Rainbows/ })

	expect(link).toHaveAttribute('href', '/?artist=radiohead&record=r1')

	fireEvent.click(link)

	expect(window.location.search).toBe('?artist=radiohead&record=r1')

	update()

	const drawer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	expect(await within(drawer).findByText('15 Step')).toBeInTheDocument()

	expect(fetchRecord).toHaveBeenCalledExactlyOnceWith('r1', expect.anything())

	fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }))

	expect(window.location.search).toBe('?artist=radiohead')

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('shows the color first and the notes of the user last', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const terms = within(await screen.findByRole('dialog')).getAllByRole('term')

	expect(terms.map((term) => term.textContent)).toEqual([
		'Color',
		'Country',
		'Genres',
		'Your notes',
	])
})

it('tells that the tracks did not load', async () => {
	vi.mocked(fetchRecord).mockRejectedValue(new Error('down'))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	expect(await screen.findByText("Couldn't load the tracks.")).toBeInTheDocument()
})

it('shows no tracks for a record that has none', async () => {
	vi.mocked(fetchRecord).mockResolvedValue(makeRecord({ tracks: [] }))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	await waitFor(() => expect(screen.queryByRole('status')).toBeNull())

	expect(screen.queryByRole('heading', { name: 'Tracks' })).toBeNull()
})

it('starts with the search and the scanner when the collection has no record', () => {
	setup([])

	expect(screen.getByRole('heading', { name: 'Start your collection' })).toBeInTheDocument()

	expect(screen.queryByRole('link')).toBeNull()
})
