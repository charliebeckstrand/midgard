// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { startTransition } from 'react'
import { RequestError } from 'shared/auth'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { fetchRelease } from '../../api/catalog-api'
import { fetchFolders } from '../../api/folders-api'
import { fetchRecords, removeRecords, saveRecord } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
// The first record that opens starts the first load of the viewer. A cold load is slow, so the
// file loads the viewer at collection (CONVENTIONS §10.14).
import '../../components/album-viewer'
import { RecordFinderProvider } from '../../components/record-finder'
import { catalogKeys } from '../../queries/catalog-queries'
import { folderKeys } from '../../queries/folders-queries'
import { recordKeys } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { FOLDERS, makeCover, makeRecord, makeRelease } from '../fixtures'
import { openDetails } from '../open-details'
import { openTracks } from '../open-tracks'

vi.mock('../../api/folders-api', () => ({
	fetchFolders: vi.fn(),
}))

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({
	fetchRelease: vi.fn(),
}))

vi.mock('next/navigation', () => import('../next-address'))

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

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchRecords).mockReset()

	vi.mocked(fetchFolders).mockReset()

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

/** Holds each animation that starts from now on. The result lands them, and ends the hold. */
function holdAnimations() {
	const held: Animation[] = []

	const animate = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
		const animation = { effect: null, onfinish: null, cancel() {} } as unknown as Animation

		held.push(animation)

		return animation
	})

	return () =>
		act(() => {
			animate.mockRestore()

			for (const animation of held)
				animation.onfinish?.(new Event('finish') as AnimationPlaybackEvent)
		})
}

it('shows the cover, the title, and the artist of each record', () => {
	setup()

	const [first, second] = screen.getAllByRole('link')

	expect(first).toHaveTextContent('In RainbowsRadiohead')

	expect(first?.querySelector('img')).toHaveAttribute('src', makeCover('united').url)

	expect(second).toHaveTextContent('Pastel BluesNina Simone')

	expect(second?.querySelector('img')).toBeNull()
})

it('keeps the records during a failed refresh and retries only that list', async () => {
	let finish = (_records: VinylRecord[]) => {}

	vi.mocked(fetchRecords)
		.mockRejectedValueOnce(new Error('down'))
		.mockReturnValueOnce(
			new Promise((resolve) => {
				finish = resolve
			}),
		)

	const { client } = setup([rainbows])

	await act(() => client.invalidateQueries({ queryKey: recordKeys.list }))

	const alert = await screen.findByRole('alert')

	expect(alert).toHaveTextContent("Couldn't refresh.")

	const retry = within(alert).getByRole('button', { name: 'Retry' })

	retry.focus()

	fireEvent.click(retry)

	expect(alert.parentElement).toHaveFocus()

	await waitFor(() => expect(retry).toHaveAttribute('aria-busy', 'true'))

	expect(screen.getByRole('link', { name: /In Rainbows/ })).toBeInTheDocument()

	fireEvent.click(retry)

	finish([blues])

	expect(await screen.findByRole('link', { name: /Pastel Blues/ })).toBeInTheDocument()

	expect(screen.queryByRole('alert')).toBeNull()

	expect(fetchRecords).toHaveBeenCalledTimes(2)

	expect(fetchFolders).not.toHaveBeenCalled()
})

it('keeps one warning until both lists recover, also on an automatic refresh', async () => {
	vi.mocked(fetchRecords).mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([blues])

	vi.mocked(fetchFolders)
		.mockRejectedValueOnce(new Error('down'))
		.mockRejectedValueOnce(new Error('down'))
		.mockResolvedValueOnce(FOLDERS)

	const { client } = setup([rainbows])

	await act(() => client.invalidateQueries())

	fireEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Retry' }))

	expect(await screen.findByRole('link', { name: /Pastel Blues/ })).toBeInTheDocument()

	expect(screen.getByRole('alert')).toBeInTheDocument()

	expect(fetchFolders).toHaveBeenCalledTimes(2)

	await act(() => client.invalidateQueries({ queryKey: folderKeys.list }))

	await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())

	expect(fetchRecords).toHaveBeenCalledTimes(2)
})

it('keeps the warning after a local folder edit until the folder list refreshes', async () => {
	let finish = (_folders: typeof FOLDERS) => {}

	vi.mocked(fetchFolders)
		.mockRejectedValueOnce(new Error('down'))
		.mockReturnValueOnce(
			new Promise((resolve) => {
				finish = resolve
			}),
		)

	const { client, update } = setup()

	await act(() => client.invalidateQueries({ queryKey: folderKeys.list }))

	await screen.findByRole('alert')

	// A rename changes one folder in the cache without a read of the others.
	client.setQueryData(folderKeys.list, [{ id: 'office', name: 'Studio' }])

	update()

	const retry = screen.getByRole('button', { name: 'Retry' })

	fireEvent.click(retry)

	await waitFor(() => expect(retry).toHaveAttribute('aria-busy', 'true'))

	expect(fetchRecords).not.toHaveBeenCalled()

	finish(FOLDERS)

	await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
})

it('fades the Lightbox backdrop while the cover rises', async () => {
	const animations = vi.spyOn(Element.prototype, 'animate')

	const { update } = setup()

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	update()

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	const backdrop = viewer.querySelector('[data-slot="lightbox-backdrop"]')

	expect(backdrop).not.toBeNull()

	await waitFor(() => expect(animations.mock.contexts).toContain(backdrop))
})

it('opens a record in the address after the cover lands, and closes it after the return', async () => {
	window.history.replaceState(null, '', '/?artist=radiohead')

	setup()

	const link = screen.getByRole('link', { name: /In Rainbows/ })

	expect(link).toHaveAttribute('href', '/?artist=radiohead&record=r1')

	const land = holdAnimations()

	fireEvent.click(link)

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	expect(window.location.search).toBe('?artist=radiohead')

	land()

	await waitFor(() => expect(window.location.search).toBe('?artist=radiohead&record=r1'))

	openTracks()

	expect(await within(viewer).findByText('15 Step')).toBeInTheDocument()

	expect(fetchRelease).toHaveBeenCalledExactlyOnceWith('united', expect.anything())

	fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))

	expect(window.location.search).toBe('?artist=radiohead&record=r1')

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	await waitFor(() => expect(window.location.search).toBe('?artist=radiohead'))
})

it('takes no step for a record that closes before its cover lands', async () => {
	setup()

	const push = vi.spyOn(window.history, 'pushState')

	const land = holdAnimations()

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))

	land()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	expect(push).not.toHaveBeenCalled()
})

it('closes one record in the history before the next one that opens during its return', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const push = vi.spyOn(window.history, 'pushState')

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	const next = screen.getByRole('link', { name: /Pastel Blues/, hidden: true })

	fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))

	fireEvent.click(next)

	await waitFor(() => expect(window.location.search).toBe('?record=r2'))

	// Back from the second record shows the page, not the first record.
	expect(push.mock.calls.map(([, , href]) => href)).toEqual(['/', '/?record=r2'])

	expect(screen.getByRole('dialog', { name: 'Pastel Blues' })).toBeInTheDocument()
})

it('drops the record that waits for its cover when Back changes the address', async () => {
	window.history.replaceState(null, '', '/?artist=radiohead')

	const { update } = setup()

	const land = holdAnimations()

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	await screen.findByRole('dialog', { name: 'In Rainbows' })

	window.history.replaceState(null, '', '/')

	update()

	land()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	expect(window.location.search).toBe('')
})

it('keeps a record that opens before Next finishes the step that closed another one', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	// The page renders with this step only after the next press.
	vi.spyOn(window.history, 'pushState').mockImplementationOnce((_, __, href) =>
		window.history.replaceState(null, '', href),
	)

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))

	await waitFor(() => expect(window.location.search).toBe(''))

	fireEvent.click(screen.getByRole('link', { name: /Pastel Blues/, hidden: true }))

	expect(await screen.findByRole('dialog', { name: 'Pastel Blues' })).toBeInTheDocument()

	await waitFor(() => expect(window.location.search).toBe('?record=r2'))
})

it('opens the tapped record before Next finishes a step, then follows the new address', async ({
	signal,
}) => {
	const { update } = setup()

	// Hold the transition that Next starts on a history step. The page still reads the old address.
	let finish = () => {}

	const pending = new Promise<void>((resolve) => {
		finish = resolve
	})

	onTestFinished(finish)

	const push = vi.spyOn(window.history, 'pushState').mockImplementationOnce(() => {
		startTransition(() => pending)
	})

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	expect(await screen.findByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()

	await waitFor(() => expect(push).toHaveBeenCalled())

	// A second history step can select a different record before the first one finishes.
	signal.throwIfAborted()

	window.history.replaceState(null, '', '/?record=r2')

	await act(async () => {
		finish()

		await pending
	})

	update()

	expect(await screen.findByRole('dialog', { name: 'Pastel Blues' })).toBeInTheDocument()
})

it('skips the sort when only the open record changes', () => {
	const date = vi.fn(() => blues.createdAt)

	const { update } = setup([
		rainbows,
		{
			...blues,
			get createdAt() {
				return date()
			},
		},
	])

	expect(date).toHaveBeenCalled()

	date.mockClear()

	window.history.pushState(null, '', '/?record=r1')

	update()

	window.history.pushState(null, '', '/')

	update()

	expect(date).not.toHaveBeenCalled()

	window.history.pushState(null, '', '/?genre=Jazz&source=search')

	update()

	expect(screen.getByText('No records match.')).toBeInTheDocument()
})

it('shows all the facts of a record on request', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	await screen.findByRole('dialog', { name: 'In Rainbows' })

	expect(screen.queryByRole('term')).toBeNull()

	const details = await openDetails()

	const values = details
		.getAllByRole('definition')
		.map((value) => within(value).queryByRole('radiogroup')?.ariaLabel ?? value.textContent)

	const terms = details.getAllByRole('term').map(({ textContent }) => textContent)

	expect(terms.map((term, index) => [term, values[index]])).toEqual([
		['Country', 'United States'],
		['Genres', 'Alternative Rock'],
		['Rating', 'Your rating'],
		['Record', 'Very good plus'],
		['Sleeve', 'Near mint'],
		['Number', 'XLLP324'],
		['Format', '12-inch'],
		['Color', 'Transparent red'],
		['Your notes', 'A gift'],
	])
})

it('has a record with no stars under "Record details", and keeps their row there while it is open', async () => {
	const unrated = { ...rainbows, rating: 0 }

	const { update } = setup([unrated, blues])

	const open = async () => {
		fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

		update()

		return within(await screen.findByRole('dialog', { name: 'In Rainbows' }))
	}

	const viewer = await open()

	const terms = () => screen.getAllByRole('term').map(({ textContent }) => textContent)

	const first = ['Country', 'Genres']

	expect(screen.queryByRole('term')).toBeNull()

	const details = await openDetails()

	expect(terms().slice(0, 4)).toEqual([...first, 'Rating', 'Record'])

	const star = details.getByRole('radio', { name: /^4 / })

	fireEvent.click(star)

	await waitFor(() => expect(saveRecord).toHaveBeenCalled())

	// The save gives the record its stars. The row has the same star, so it did not move to the first facts.
	await waitFor(() => expect(star).toBeChecked())

	expect(star).toBeInTheDocument()

	fireEvent.click(details.getByRole('button', { name: 'Close' }))

	await waitFor(() => expect(star).not.toBeInTheDocument())

	fireEvent.click(viewer.getByRole('button', { name: 'Close' }))

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	await open()

	await openDetails()

	expect(terms().slice(0, 3)).toEqual([...first, 'Rating'])
})

it('opens a record with its tracks', async () => {
	const { client, update } = setup()

	client.setQueryData(catalogKeys.release('united'), makeRelease())

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	update()

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	expect(within(viewer).queryByText('15 Step')).toBeNull()

	openTracks()

	// The tracks are there with the press.
	expect(within(viewer).getByText('15 Step')).toBeInTheDocument()

	openTracks()

	expect(within(viewer).queryByText('15 Step')).toBeNull()
})

it('puts the record back on Escape before it closes the viewer', async () => {
	const { client, update } = setup()

	client.setQueryData(catalogKeys.release('united'), makeRelease())

	fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

	update()

	const viewer = within(await screen.findByRole('dialog', { name: 'In Rainbows' }))

	openTracks()

	const tracks = viewer.getByRole('heading', { name: 'Tracks' })

	fireEvent.keyDown(tracks, { key: 'Escape' })

	expect(tracks).not.toBeInTheDocument()

	// The record takes the focus back from its tracks.
	expect(viewer.getByRole('button', { name: 'Tracks' })).toHaveFocus()

	fireEvent.keyDown(viewer.getByRole('button', { name: 'Tracks' }), { key: 'Escape' })

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('shows a loader that is as high as one line while the tracks load', async () => {
	vi.mocked(fetchRelease).mockReturnValue(new Promise(() => {}))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	await screen.findByRole('dialog')

	openTracks()

	const loader = (await screen.findByText('Loading tracks')).closest('[data-slot="loading-grid"]')

	// On the baseline, the grid makes its line higher, and a text in its place is not at the same height.
	expect(loader).toHaveClass('align-middle')

	// An item of the stack has no line, and then the class does nothing.
	expect(loader?.parentElement).not.toHaveAttribute('data-slot', 'stack')
})

it('keeps the same scroll area while the tracks load', async () => {
	let load = () => {}

	vi.mocked(fetchRelease).mockReturnValue(
		new Promise((resolve) => {
			load = () => resolve(makeRelease())
		}),
	)

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	await screen.findByRole('dialog')

	openTracks()

	await screen.findByText('Loading tracks')

	const box = screen.getByRole('heading', { name: 'Tracks' }).parentElement

	expect(box).toHaveClass('overflow-y-auto')

	expect(box).not.toHaveAttribute('tabindex')
	load()

	expect(box).toContainElement(await screen.findByText('15 Step'))

	expect(screen.getByRole('heading', { name: 'Tracks' }).parentElement).toBe(box)
})

it('tells that the tracks did not load', async () => {
	vi.mocked(fetchRelease).mockRejectedValue(new RequestError('No.', 404))

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	await screen.findByRole('dialog')

	openTracks()

	expect(await screen.findByText("Couldn't load the tracks.")).toHaveAttribute('role', 'status')
})

it('reads the tracks again on Retry, and keeps the focus in the record', async () => {
	vi.mocked(fetchRelease)
		.mockRejectedValueOnce(new RequestError('No.', 404))
		.mockResolvedValueOnce(
			makeRelease({ tracks: [{ position: 'A1', title: '15 Step', seconds: 237 }] }),
		)

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	const dialog = await screen.findByRole('dialog')

	openTracks()

	const retry = await within(dialog).findByRole('button', { name: 'Retry' })

	retry.focus()

	fireEvent.click(retry)

	const track = await within(dialog).findByText('15 Step')

	expect(within(dialog).queryByText("Couldn't load the tracks.")).toBeNull()

	expect(document.activeElement).toContainElement(track)

	expect(document.activeElement).not.toBe(dialog)
})

it('has no credit of Discogs in a record, because the foot of the page has it', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	expect(within(await screen.findByRole('dialog')).queryByText(/Data provided by/)).toBeNull()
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

it('does not repeat the title and the artist of the record in its menu', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	fireEvent.click(await screen.findByRole('button', { name: 'Record actions' }))

	const menu = await screen.findByRole('menu', { name: 'Record actions' })

	expect(menu).not.toHaveTextContent('In Rainbows')

	expect(menu).not.toHaveTextContent('Radiohead')
})

it('has the stars in line with the other values, and under their term in a list that is too narrow for the two', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup()

	fireEvent.click(await screen.findByRole('button', { name: 'Record details' }))
	const stars = await screen.findByRole('radiogroup', { name: 'Your rating' })

	expect(stars).toHaveAttribute('data-density', 'sm')

	// The offset of a star of 18 px in its target: 24 px for a mouse, and 44 px for a finger.
	expect(stars).toHaveClass('-ms-0.75', 'pointer-coarse:-ms-3.25', 'align-middle')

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

it('saves a press on a star at once, and gives the old rating back when Discogs did not save it', async () => {
	let refuse = (_: Error) => {}

	vi.mocked(saveRecord).mockReturnValue(new Promise((_, reject) => (refuse = reject)))

	vi.mocked(fetchRecords).mockResolvedValueOnce([rainbows, blues])

	window.history.replaceState(null, '', '/?record=r1')

	setup()

	fireEvent.click(await screen.findByRole('button', { name: 'Record details' }))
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

	expect(await screen.findByRole('dialog', { name: 'Edit In Rainbows' })).toBeInTheDocument()

	window.history.replaceState(null, '', '/')

	update()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	window.history.replaceState(null, '', '/?record=r1')

	update()

	expect(await screen.findByRole('dialog', { name: 'In Rainbows' })).toBeInTheDocument()

	expect(screen.queryByRole('dialog', { name: 'Edit In Rainbows' })).toBeNull()
})

it('keeps the form in the address, so a link and the history open it', async () => {
	window.history.replaceState(null, '', '/?record=r1&edit=true')

	setup()

	const form = await screen.findByRole('dialog', { name: 'Edit In Rainbows' })

	fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))

	await waitFor(() => expect(form).not.toBeInTheDocument())

	expect(window.location.search).toBe('?record=r1')

	await pressMenu('Edit')

	expect(await screen.findByRole('dialog', { name: 'Edit In Rainbows' })).toBeInTheDocument()

	expect(window.location.search).toBe('?record=r1&edit=true')
})

it('leaves the form out of the link of each record', async () => {
	window.history.replaceState(null, '', '/?record=r1&edit=true')

	setup()

	await screen.findByRole('dialog', { name: 'Edit In Rainbows' })

	const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href*="record="]')]

	expect(links.map((link) => link.search)).toEqual(['?record=r1', '?record=r2'])
})

it('keeps an edit from a second device that comes while the form is open', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	const { client } = setup()

	const later = { ...rainbows, notes: 'Signed' }

	await pressMenu('Edit')

	const form = within(await screen.findByRole('dialog', { name: 'Edit In Rainbows' }))

	act(() => client.setQueryData(recordKeys.list, [later, blues]))

	fireEvent.click(form.getByRole('combobox', { name: 'Sleeve condition' }))

	fireEvent.click(await screen.findByText('Mint'))

	fireEvent.click(form.getByRole('button', { name: 'Save changes' }))

	await waitFor(() =>
		expect(saveRecord).toHaveBeenCalledExactlyOnceWith(later, { sleeveCondition: 'M' }),
	)
})

it('removes a record after a question, and closes it', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	const { update } = setup()

	await pressMenu('Remove')

	const dialog = await screen.findByRole('alertdialog', { name: 'Remove "In Rainbows"?' })

	expect(dialog).not.toHaveAccessibleDescription()

	const question = within(dialog)

	expect(removeRecords).not.toHaveBeenCalled()

	fireEvent.click(question.getByRole('button', { name: 'Remove' }))

	await waitFor(() => expect(removeRecords).toHaveBeenCalledExactlyOnceWith([rainbows]))

	await waitFor(() => expect(window.location.search).toBe(''))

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

describe('before the cover lands', () => {
	/** Opens the first record, and holds its cover. The result lands the cover. */
	async function raise() {
		const land = holdAnimations()

		fireEvent.click(screen.getByRole('link', { name: /In Rainbows/ }))

		await screen.findByRole('dialog', { name: 'In Rainbows' })

		return land
	}

	it('puts the record in the address before its form', async () => {
		setup()

		const push = vi.spyOn(window.history, 'pushState')

		await raise()

		await pressMenu('Edit')

		expect(push.mock.calls.map(([, , href]) => href)).toEqual([
			'/?record=r1',
			'/?record=r1&edit=true',
		])
	})

	it('closes the record with a link to the page behind it', async () => {
		window.history.replaceState(null, '', '/?artist=radiohead')

		setup()

		const land = await raise()

		const viewer = screen.getByRole('dialog', { name: 'In Rainbows' })

		fireEvent.click(within(viewer).getByRole('link', { name: 'Radiohead' }))

		land()

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(window.location.search).toBe('?artist=radiohead')
	})
})

it('takes the last record out of the address when the user removes it', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	setup([rainbows])

	await pressMenu('Remove')

	const question = within(await screen.findByRole('alertdialog'))

	fireEvent.click(question.getByRole('button', { name: 'Remove' }))

	await waitFor(() => expect(window.location.search).toBe(''))
})

it('takes no step when the cover returns after Back', async () => {
	window.history.replaceState(null, '', '/?record=r1')

	const { update } = setup()

	await screen.findByRole('dialog', { name: 'In Rainbows' })

	const push = vi.spyOn(window.history, 'pushState')

	const land = holdAnimations()

	window.history.replaceState(null, '', '/')

	update()

	// Forward, which the page does not render yet.
	window.history.replaceState(null, '', '/?record=r1')

	land()

	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

	expect(push).not.toHaveBeenCalled()
})
