// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { fetchRelease } from '../../api/catalog-api'
import { removeRecords, saveRecord } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
import { catalogKeys } from '../../queries/catalog-queries'
import { recordKeys } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { FOLDERS, makeCover, makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({
	fetchRelease: vi.fn(),
}))

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const rainbows = makeRecord({
	country: 'US',
	catalogNumber: 'XLLP324',
	format: '12-inch',
	color: 'Transparent red',
	mediaCondition: 'VG+',
	sleeveCondition: 'NM',
	rating: 4,
	notes: 'A gift',
	cover: makeCover('united'),
})

const blues = makeRecord({
	id: 'r2',
	createdAt: '2026-12-26T20:00:00.000Z',
	title: 'Pastel Blues',
	artist: 'Nina Simone',
	artists: [{ id: 'nina', name: 'Nina Simone' }],
	releaseId: 'blues',
	cover: undefined,
})

// The code of the drawer is slow to load the first time, so no test waits for it.
beforeAll(() => import('../../components/record-drawer'))

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchRelease).mockReset().mockResolvedValue(makeRelease())

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(saveRecord).mockReset().mockResolvedValue()
})

function setup(records: VinylRecord[] = [rainbows, blues]) {
	const initial = seed(records)

	const folders = seed(FOLDERS)

	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: 60_000, retry: false } },
	})

	// Next renders the reader of the params again when the address changes.
	const page = () => (
		<QueryClientProvider client={client}>
			<UIProvider>
				<FolderActionsProvider>
					<RecordFinderProvider>
						<Collection records={initial} folders={folders} />
					</RecordFinderProvider>
				</FolderActionsProvider>
			</UIProvider>
		</QueryClientProvider>
	)

	const { rerender } = render(page())

	return { client, update: () => rerender(page()) }
}

it('shows the cover, the title, and the artist of each record', () => {
	setup()

	const [first, second] = screen.getAllByRole('link')

	expect(first).toHaveTextContent('In RainbowsRadiohead')

	expect(first?.querySelector('img')).toHaveAttribute('src', makeCover('united').url)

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

	expect(fetchRelease).toHaveBeenCalledExactlyOnceWith('united', expect.anything())

	fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }))

	expect(window.location.search).toBe('?artist=radiohead')

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('shows the facts up to the stars on a phone, and the copy, the number, the format, and the notes on request', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const drawer = within(await screen.findByRole('dialog'))

	/** Each fact that shows, as its term and its value. */
	const facts = () => {
		const values = drawer
			.getAllByRole('definition')
			.map((value) => within(value).queryByRole('radiogroup')?.ariaLabel ?? value.textContent)

		return drawer.getAllByRole('term').map(({ textContent }, index) => [textContent, values[index]])
	}

	const first = [
		['Color', 'Transparent red'],
		['Country', 'United States'],
		['Genres', 'Alternative Rock'],
		['Rating', 'Your rating'],
	]

	expect(facts()).toEqual(first)

	fireEvent.click(drawer.getByRole('button', { name: 'Show more' }))

	expect(facts()).toEqual([
		...first,
		['Record', 'Very good plus'],
		['Sleeve', 'Near mint'],
		['Number', 'XLLP324'],
		['Format', '12-inch'],
		['Your notes', 'A gift'],
	])
})

it('has a record with no stars under "Show more", and keeps their row there while it is open', async () => {
	const unrated = { ...rainbows, rating: 0 }

	const { update } = setup([unrated, blues])

	const open = async () => {
		fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

		update()

		return within(await screen.findByRole('dialog', { name: 'In Rainbows' }))
	}

	const drawer = await open()

	const terms = () => screen.getAllByRole('term').map(({ textContent }) => textContent)

	const first = ['Color', 'Country', 'Genres']

	expect(terms()).toEqual(first)

	fireEvent.click(drawer.getByRole('button', { name: 'Show more' }))

	expect(terms().slice(0, 5)).toEqual([...first, 'Rating', 'Record'])

	const star = drawer.getByRole('radio', { name: /^4 / })

	fireEvent.click(star)

	await waitFor(() => expect(saveRecord).toHaveBeenCalled())

	// The save gives the record its stars. The row has the same star, so it did not move to the first facts.
	await waitFor(() => expect(star).toBeChecked())

	expect(star).toBeInTheDocument()

	fireEvent.click(drawer.getByRole('button', { name: 'Close' }))

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	await open()

	expect(terms()).toEqual([...first, 'Rating'])
})

it('opens a record with its tracks, in a box that has their height', async () => {
	const { client, update } = setup()

	client.setQueryData(catalogKeys.release('united'), makeRelease())

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	update()

	const drawer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	// The tracks are there in the first render of the drawer.
	expect(within(drawer).getByText('15 Step')).toBeInTheDocument()

	const box = within(drawer).getByRole('heading', { name: 'Tracks' }).parentElement

	expect(box).not.toHaveClass('max-md:contain-size')

	expect(box).not.toHaveClass('max-md:h-22')

	// The cover stays at the top beside a list that is longer.
	expect(box?.parentElement).toHaveClass('items-start')

	// The body sees that these tracks make it scroll, so it is a tab stop only then.
	expect(drawer.querySelector('[data-slot="drawer-body"]')).not.toHaveAttribute('tabindex')
})

it('shows a loader that is as high as one line while the tracks load', async () => {
	vi.mocked(fetchRelease).mockReturnValue(new Promise(() => {}))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const loader = (await screen.findByText('Loading tracks')).closest('[data-slot="loading-grid"]')

	// On the baseline, the grid makes its line higher, and a text in its place is not at the same height.
	expect(loader).toHaveClass('align-middle')

	// An item of the stack has no line, and then the class does nothing.
	expect(loader?.parentElement).not.toHaveAttribute('data-slot', 'stack')
})

it('shows tracks that load later in the box of their loader, which has a height of its own on a phone, so the drawer does not move', async () => {
	let load = () => {}

	vi.mocked(fetchRelease).mockReturnValue(
		new Promise((resolve) => {
			load = () => resolve(makeRelease())
		}),
	)

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	await screen.findByText('Loading tracks')

	const box = screen.getByRole('heading', { name: 'Tracks' }).parentElement

	// On a phone, the height is that of the heading, one line, and a part of the next one. On a wide
	// screen, the list takes its height from the width of the box, which is that of the cover.
	const steady = ['max-md:contain-size', 'max-md:h-22', 'lg:@container']

	expect(box).toHaveClass(...steady)

	load()

	expect(box).toContainElement(await screen.findByText('15 Step'))

	expect(box).toHaveClass(...steady)
})

it('lets the keyboard scroll the drawer to the tracks, also before they load', async () => {
	vi.mocked(fetchRelease).mockReturnValue(new Promise(() => {}))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const loader = await screen.findByText('Loading tracks')

	expect(loader.closest('[data-slot="drawer-body"]')).toHaveAttribute('tabindex', '0')
})

it('tells that the tracks did not load', async () => {
	vi.mocked(fetchRelease).mockRejectedValue(new RequestError('No.', 404))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	expect(await screen.findByText("Couldn't load the tracks.")).toHaveAttribute('role', 'status')
})

it('links the credit of a record to the page of its release', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const credit = within(await screen.findByRole('dialog')).getByRole('link', {
		name: 'Data provided by Discogs.',
	})

	expect(credit).toHaveAttribute('href', 'https://www.discogs.com/release/united')

	// The terms of Discogs refuse a link that tells a search engine not to follow it.
	expect(credit.getAttribute('rel') ?? '').not.toContain('nofollow')
})

it('starts with the search and the scanner when the collection has no record', () => {
	setup([])

	expect(screen.getByRole('heading', { name: 'Start your collection' })).toBeInTheDocument()

	expect(screen.queryByRole('link')).toBeNull()
})

it('shows the records of one artist from the link in a record, with no filter', async () => {
	window.history.replaceState(null, '', '/?genre=Alternative+Rock&record=r2')

	const { update } = setup()

	const artist = within(await screen.findByRole('dialog')).getByRole('link', {
		name: 'Nina Simone',
	})

	expect(artist).toHaveAttribute('href', '/?artist=nina')

	fireEvent.click(artist)

	expect(window.location.search).toBe('?artist=nina')

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	expect(screen.getByRole('link')).toHaveTextContent('Pastel Blues')
})

it('goes back to each record from an artist with none', () => {
	window.history.replaceState(null, '', '/?artist=gone')

	const { update } = setup()

	expect(screen.getByText('No records by this artist.')).toBeInTheDocument()

	fireEvent.click(screen.getByRole('button', { name: 'Show all' }))

	expect(window.location.search).toBe('')

	update()

	expect(screen.getAllByRole('link')).toHaveLength(2)
})

/** Opens the menu of the open record, and presses `item`. */
async function pressMenu(item: string) {
	fireEvent.click(await screen.findByRole('button', { name: 'Record actions' }))

	fireEvent.click(await screen.findByRole('menuitem', { name: item }))
}

it('has the title and the artist of the record over its menu', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	fireEvent.click(await screen.findByRole('button', { name: 'Record actions' }))

	const menu = await screen.findByRole('menu', { name: 'In Rainbows' })

	expect(menu).toHaveAccessibleDescription('Radiohead')
})

it('has the stars in line with their term, and under it in a list that is too narrow for the two', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const stars = await screen.findByRole('radiogroup', { name: 'Your rating' })

	expect(stars).toHaveAttribute('data-density', 'sm')

	// The offset of a star of 18 px in its target of 48 px.
	expect(stars).toHaveClass('-ms-3.75', 'align-middle')

	const list = stars.closest('dl')

	expect(list?.parentElement).toHaveClass('@container')

	expect(list).toHaveClass(
		'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:col-span-full',
		'@max-[21.25rem]:[&>dt:has(+dd_[role=radiogroup])]:pb-0',
		'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:col-span-full',
		'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:border-t-0',
		'@max-[21.25rem]:[&>dd:has([role=radiogroup])]:pt-1',
	)
})

it('saves a press on a star at once, and gives the old rating back when the save fails', async () => {
	let refuse = (_: Error) => {}

	vi.mocked(saveRecord).mockReturnValue(new Promise((_, reject) => (refuse = reject)))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const stars = within(await screen.findByRole('radiogroup', { name: 'Your rating' }))

	expect(stars.getByRole('radio', { checked: true })).toHaveAccessibleName(/^4 /)

	fireEvent.click(stars.getByRole('radio', { name: /^2 / }))

	await waitFor(() => expect(saveRecord).toHaveBeenCalledExactlyOnceWith(rainbows, { rating: 2 }))

	expect(stars.getByRole('radio', { checked: true })).toHaveAccessibleName(/^2 /)

	await act(async () => refuse(new Error('down')))

	await waitFor(() =>
		expect(stars.getByRole('radio', { checked: true })).toHaveAccessibleName(/^4 /),
	)
})

it('edits the open record, and does not open the form again with the record', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	const { update } = setup()

	await pressMenu('Edit')

	expect(await screen.findByRole('dialog', { name: 'Edit record' })).toBeInTheDocument()

	window.history.replaceState(null, '', '/')

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	window.history.replaceState(null, '', '/?record=r1')

	update()

	expect(await screen.findByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()

	expect(screen.queryByRole('dialog', { name: 'Edit record' })).toBeNull()
})

it('keeps an edit from a second device that comes while the form is open', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	const { client } = setup()

	const later = { ...rainbows, notes: 'Signed' }

	await pressMenu('Edit')

	const form = within(await screen.findByRole('dialog', { name: 'Edit record' }))

	act(() => client.setQueryData(recordKeys.list, [later, blues]))

	fireEvent.click(form.getByRole('combobox', { name: 'Sleeve condition' }))

	fireEvent.click(await screen.findByText('Mint'))

	fireEvent.click(form.getByRole('button', { name: 'Save changes' }))

	await waitFor(() =>
		expect(saveRecord).toHaveBeenCalledExactlyOnceWith(rainbows, { sleeveCondition: 'M' }),
	)
})

it('removes a record after a question, and closes it', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	const { update } = setup()

	await pressMenu('Remove')

	const question = within(await screen.findByRole('alertdialog', { name: 'Remove "In Rainbows"?' }))

	expect(removeRecords).not.toHaveBeenCalled()

	fireEvent.click(question.getByRole('button', { name: 'Remove' }))

	await waitFor(() => expect(removeRecords).toHaveBeenCalledExactlyOnceWith([rainbows]))

	expect(window.location.search).toBe('')

	update()

	await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(1))
})

it('opens the record of the address before the browser is idle', async () => {
	vi.stubGlobal('requestIdleCallback', vi.fn())

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	expect(await screen.findByRole('dialog')).toHaveTextContent('In Rainbows')
})

it('loads the first covers before the others', () => {
	const covers = Array.from({ length: 8 }, (_, index) => ({
		...rainbows,
		id: `r${index}`,
		cover: makeCover(`c${index}`),
	}))

	setup(covers)

	const pictures = [...document.querySelectorAll('a img')]

	const early = pictures.map((picture) => [
		picture.getAttribute('loading'),
		picture.getAttribute('fetchpriority'),
	])

	expect(early).toEqual([
		...Array.from({ length: 6 }, () => ['eager', 'high']),
		['lazy', null],
		['lazy', null],
	])
})
