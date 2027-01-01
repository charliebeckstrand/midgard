// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { CommandPalette } from 'ui/command-palette'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlbum, fetchRelease } from '../../api/catalog-api'
import { createRecord, fetchRecords, removeRecords } from '../../api/records-api'
import { ReleasePage } from '../../components/release-drawer'
import { catalogKeys } from '../../queries/catalog-queries'
import { folderKeys } from '../../queries/folders-queries'
import { recordKeys } from '../../queries/records-queries'
import type { Album, Release, VinylRecord } from '../../types'
import { FOLDERS, makeAlbum, makeCover, makePressing, makeRecord, makeRelease } from '../fixtures'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../../api/catalog-api', () => ({
	fetchAlbum: vi.fn(),
	fetchRelease: vi.fn(),
}))

vi.mock('../../api/records-api', () => ({
	createRecord: vi.fn(),
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
}))

const british = makePressing({
	id: 'xl',
	country: 'UK',
	releasedOn: '2007',
	label: 'XL',
	note: undefined,
})

beforeEach(() => {
	window.history.replaceState(null, '', '/')

	vi.mocked(fetchRelease)
		.mockReset()
		.mockImplementation(async (id) => makeRelease({ id }))

	vi.mocked(fetchAlbum).mockReset().mockResolvedValue(makeAlbum())

	vi.mocked(createRecord).mockReset().mockResolvedValue('r1')

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	onLeave.mockReset()

	onReturn.mockReset()

	onOpenRecord.mockReset()
})

const onReturn = vi.fn()

const onLeave = vi.fn()

const onOpenRecord = vi.fn()

/** Shows an album. `visit` opens it again after `leave`, with the same cache. */
function setup(album: Album = makeAlbum(), held: VinylRecord[] | null = []) {
	const client = new QueryClient()

	if (held) client.setQueryData(recordKeys.list, held)

	client.setQueryData(folderKeys.list, FOLDERS)

	const page = (
		<QueryClientProvider client={client}>
			<UIProvider>
				<CommandPalette
					open
					page={
						<ReleasePage
							album={album}
							onReturn={onReturn}
							onOpenRecord={onOpenRecord}
							onLeave={onLeave}
						/>
					}
				>
					{null}
				</CommandPalette>
			</UIProvider>
		</QueryClientProvider>
	)

	const { unmount } = render(page)

	return { client, leave: unmount, visit: () => render(page) }
}

/** The button that adds the pressing. */
const getAdd = (name: string) => screen.getByRole('button', { name })

/** Holds the answer about a pressing until the case gives it. */
function holdRelease() {
	let answer: (release: Release) => void = () => {}

	vi.mocked(fetchRelease).mockReturnValue(
		new Promise((resolve) => {
			answer = resolve
		}),
	)

	return () => act(async () => answer(makeRelease()))
}

it('shows the pressing from the country of the reader first', async () => {
	setup(makeAlbum({ pressings: [british, makePressing()] }))

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent('United pressing')
})

it('shows the pressing of the collection before that of the country', () => {
	setup(makeAlbum({ pressings: [makePressing(), british] }), [
		makeRecord({ releaseId: british.id }),
	])

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent(
		'United Kingdom, 2007',
	)
})

it('prefers the earlier pressing when the collection holds two from the same country', () => {
	const later = makePressing({ id: 'later', country: 'UK', releasedOn: '2010' })

	setup(makeAlbum({ pressings: [makePressing(), later, british] }), [
		makeRecord({ id: 'r1', releaseId: later.id }),
		makeRecord({ id: 'other', releaseId: 'other' }),
		makeRecord({ id: 'r2', releaseId: british.id }),
	])

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent(
		'United Kingdom, 2007',
	)
})

it.each([
	['the copy of the pressing', makePressing().id, 'In your collection'],
	['another pressing of the album', 'other', 'You own another'],
])('leads to %s that the collection has', (_, releaseId, name) => {
	setup(makeAlbum(), [
		makeRecord({ id: 'r8', albumId: 'other', releaseId: 'x' }),
		makeRecord({ id: 'r9', albumId: makeAlbum().id, releaseId }),
	])

	const link = screen.getByRole('link', { name })

	expect(link).toHaveAttribute('href', expect.stringContaining('record=r9'))

	fireEvent.click(link)

	expect(onOpenRecord).toHaveBeenCalledExactlyOnceWith('r9')
})

it('tells nothing of an album that the collection does not have', () => {
	setup(makeAlbum(), [makeRecord({ albumId: 'other', releaseId: 'x' })])

	expect(screen.queryByRole('link', { name: /own|collection/ })).toBeNull()
})

it('has the full height of the search on a phone, so tracks that load later do not move it', async () => {
	setup()

	const track = await screen.findByText('Bodysnatchers')

	const body = track.closest('[data-slot="dialog-body"]')

	expect(body).toHaveClass('max-md:basis-[100dvh]')

	// The body is a tab stop only while it scrolls.
	expect(body).toHaveAttribute('tabindex', '-1')
})

/** Each fact that shows, as its term and its value. */
function readFacts() {
	return screen
		.queryAllByRole('term')
		.map((term) => [term.textContent, term.nextElementSibling?.textContent])
}

const FIRST_FACTS = [
	['Pressing', 'United pressing'],
	['Released', 'Jan 1, 2008'],
	['Country', 'United States'],
	['Label', 'TBD Records'],
]

const MORE_FACTS = [
	['Number', 'TBD0001'],
	['Format', '12-inch'],
	['Genres', 'Alternative Rock, Art Rock'],
]

it('aligns the first pair of cells directly only in the list with the pressing', () => {
	setup()

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	const first = screen.getByRole('combobox', { name: 'Pressing' }).closest('dl')
	const more = screen.getByText('Number').closest('dl')

	for (const rule of [
		'max-md:[&>:is(dt,dd):first-of-type]:block',
		'max-md:[&>:is(dt,dd):first-of-type]:self-baseline',
	]) {
		expect(first).toHaveClass(rule)

		expect(more).not.toHaveClass(rule)
	}
})

it('shows the first facts on a phone, and the others on request', async () => {
	setup()

	await screen.findByText('Bodysnatchers')

	expect(readFacts()).toEqual(FIRST_FACTS)

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(readFacts()).toEqual([...FIRST_FACTS, ...MORE_FACTS])

	fireEvent.click(screen.getByRole('button', { name: 'Show less' }))

	await waitFor(() => expect(readFacts()).toEqual(FIRST_FACTS))
})

/** Gives the window the width of a desktop. */
function mockWideScreen() {
	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		Object.assign(new EventTarget(), {
			matches: ['(min-width: 48rem)', '(min-width: 64rem)'].includes(query),
			media: query,
			onchange: null,
			addListener() {},
			removeListener() {},
		}),
	)
}

it('shows each fact on a wide screen', async () => {
	mockWideScreen()

	// jsdom has no layout, and each track fits beside a cover with a width.
	vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400)

	setup()

	// The tracks are beside the facts, so the genres need no row before they load.
	expect(readFacts().map(([term]) => term)).not.toContain('Genres')

	await screen.findByText('Alternative Rock, Art Rock')

	expect(readFacts()).toEqual([...FIRST_FACTS, ...MORE_FACTS])

	expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
})

it.each([
	['each part', {}, ['Pressing', 'Released', 'Country', 'Label'], true],
	[
		'no number and no format',
		{ catalogNumber: undefined, format: undefined },
		['Pressing', 'Released', 'Country', 'Label', 'Genres'],
		false,
	],
	[
		'only a number and a format',
		{ releasedOn: undefined, country: undefined, label: undefined },
		['Pressing'],
		true,
	],
])('adds no row on a phone when the genres load, with %s', async (_, pressing, terms, toggle) => {
	setup(makeAlbum({ pressings: [makePressing({ note: undefined, ...pressing })] }))

	/** The terms that show, and whether the toggle is there. */
	const layout = () => [
		readFacts().map(([term]) => term),
		screen.queryByRole('button', { name: 'Show more' }) !== null,
	]

	expect(layout()).toEqual([terms, toggle])

	await screen.findByText('Bodysnatchers')

	// The foot of the page has the credit of Discogs.
	expect(screen.queryByText(/Data provided by/)).toBeNull()

	expect(layout()).toEqual([terms, toggle])
})

it('tells on a phone that the catalog has no genres', async () => {
	vi.mocked(fetchRelease).mockResolvedValue(makeRelease({ genres: [] }))

	setup(makeAlbum({ pressings: [makePressing({ note: undefined })] }))

	await screen.findByText('Bodysnatchers')

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(readFacts().at(-1)).toEqual(['Genres', 'Unknown'])
})

it('tells that the catalog has no tracks for an album', async () => {
	vi.mocked(fetchRelease).mockResolvedValue(makeRelease({ tracks: [] }))

	setup()

	expect(await screen.findByText('No tracks listed.')).toBeInTheDocument()

	expect(screen.getByRole('heading', { name: 'Tracks' })).toBeInTheDocument()
})

it('draws each pressing in its size', async () => {
	setup(
		makeAlbum({
			pressings: [
				makePressing({ note: 'red', format: '7-inch' }),
				makePressing({ id: 'plain', note: 'reissue' }),
			],
		}),
	)

	const sizes = () =>
		[...document.querySelectorAll<HTMLElement>('[style*="--disc-size"]')].map((disc) =>
			disc.style.getPropertyValue('--disc-size'),
		)

	expect(sizes()).toEqual(['58%'])

	fireEvent.click(screen.getByRole('combobox', { name: 'Pressing' }))

	await screen.findByText('Reissue')

	// The field, then the two options.
	expect(sizes()).toEqual(['58%', '58%', '100%'])
})

it('names the color of the vinyl', () => {
	setup(makeAlbum({ pressings: [makePressing({ note: 'transparent red' })] }))

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(readFacts()).toContainEqual(['Color', 'Transparent red'])
})

it('takes the most likely country for a language that names none', () => {
	vi.spyOn(navigator, 'language', 'get').mockReturnValue('en')

	setup(
		makeAlbum({
			pressings: [makePressing({ id: 'xx', country: undefined, note: 'red' }), makePressing()],
		}),
	)

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent('United pressing')
})

it('keeps a pressing that the full list leaves out', async () => {
	vi.mocked(fetchAlbum).mockResolvedValue(makeAlbum({ pressings: [makePressing()] }))

	setup(makeAlbum({ pressings: [british] }))

	const field = await screen.findByRole('combobox', { name: 'Pressing' })

	fireEvent.click(field)

	expect(await screen.findByText('United States, 2008')).toBeInTheDocument()

	expect(field).toHaveTextContent('United Kingdom, 2007')
})

it('keeps the choice for an album with one pressing', async () => {
	setup()

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	await waitFor(() => expect(fetchAlbum).toHaveBeenCalledOnce())

	await screen.findByText('Bodysnatchers')

	expect(field).toBeInTheDocument()

	expect(field).toHaveTextContent('United pressing')
})

it('reads only the release and shows no loader for other pressings when it has no master', async () => {
	setup(makeAlbum({ id: 'r42', pressings: [makePressing({ id: '42' })] }))

	await screen.findByText('Bodysnatchers')

	expect(fetchRelease).toHaveBeenCalledExactlyOnceWith('42', expect.anything())

	expect(fetchAlbum).not.toHaveBeenCalled()

	fireEvent.click(screen.getByRole('combobox', { name: 'Pressing' }))

	expect(await screen.findByText('United States, 2008')).toBeInTheDocument()

	expect(screen.queryByText('Loading pressings')).toBeNull()
})

it('has a loader at the end of the list until the other pressings load', async () => {
	let resolve = (_album: Album) => {}

	vi.mocked(fetchAlbum).mockReturnValue(
		new Promise((settle) => {
			resolve = settle
		}),
	)

	setup()

	fireEvent.click(screen.getByRole('combobox', { name: 'Pressing' }))

	expect(await screen.findByText('Loading pressings')).toBeInTheDocument()

	resolve(makeAlbum({ pressings: [british, makePressing()] }))

	expect(await screen.findByText('United Kingdom, 2007')).toBeInTheDocument()

	expect(screen.queryByText('Loading pressings')).toBeNull()
})

it('keeps the pressing chosen during a retry and adds the other pressings when it succeeds', async () => {
	let resolve = (_album: Album) => {}

	vi.mocked(fetchAlbum)
		.mockRejectedValueOnce(new RequestError('Album unavailable.', 404))
		.mockReturnValueOnce(
			new Promise((settle) => {
				resolve = settle
			}),
		)

	setup(makeAlbum({ pressings: [makePressing(), british] }))

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))

	expect(await screen.findByText('Loading more pressings…')).toBeInTheDocument()

	expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()

	expect(field).toHaveFocus()

	expect(fetchRelease).toHaveBeenCalledOnce()

	fireEvent.click(field)

	expect(await screen.findByText('Loading pressings')).toBeInTheDocument()

	fireEvent.click(screen.getByText('United Kingdom, 2007'))

	expect(field).toHaveTextContent('United Kingdom, 2007')

	resolve(makeAlbum({ pressings: [makePressing({ id: 'red', note: 'red vinyl' })] }))

	await waitFor(() => expect(screen.queryByText('Loading more pressings…')).toBeNull())

	expect(field).toHaveTextContent('United Kingdom, 2007')

	expect(fetchAlbum).toHaveBeenCalledTimes(2)

	fireEvent.click(field)

	expect(await screen.findByText('Red vinyl')).toBeInTheDocument()

	expect(screen.queryByText('Loading pressings')).toBeNull()
})

it('offers another retry after a second failure and keeps the matched pressing available', async () => {
	vi.mocked(fetchAlbum).mockRejectedValue(new RequestError('Album unavailable.', 404))

	setup()

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	const retry = await screen.findByRole('button', { name: 'Retry' })

	expect(field).toHaveAccessibleDescription(/List may be incomplete/)

	fireEvent.click(retry)

	await waitFor(() => expect(fetchAlbum).toHaveBeenCalledTimes(2))

	expect(await screen.findByRole('button', { name: 'Retry' })).toBeEnabled()

	expect(getAdd('Add to collection')).toBeEnabled()

	fireEvent.click(field)

	expect(await screen.findByText('United States, 2008')).toBeInTheDocument()

	expect(screen.queryByText('Loading pressings')).toBeNull()
})

it('keeps a cached pressing if the next list leaves it out after a failed refresh', async () => {
	const album = makeAlbum()

	vi.mocked(fetchAlbum)
		.mockResolvedValueOnce(makeAlbum({ pressings: [british] }))
		.mockRejectedValueOnce(new RequestError('Album unavailable.', 404))
		.mockResolvedValueOnce(album)

	const { client } = setup(album)

	const key = catalogKeys.album(album.id)

	await waitFor(() => expect(client.getQueryData(key)).toBeDefined())

	await act(() => client.invalidateQueries({ queryKey: key }))

	const retry = await screen.findByRole('button', { name: 'Retry' })

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	fireEvent.click(field)

	fireEvent.click(await screen.findByText('United Kingdom, 2007'))

	expect(field).toHaveTextContent('United Kingdom, 2007')

	fireEvent.click(retry)

	await waitFor(() => expect(field).not.toHaveAccessibleDescription())

	expect(screen.getByRole('combobox', { name: 'Pressing' })).toHaveTextContent(
		'United Kingdom, 2007',
	)

	expect(getAdd('Add to collection')).toBeEnabled()
})

it('loads the other pressings of a master with one match while the pressing still loads', async () => {
	const answer = holdRelease()

	vi.mocked(fetchAlbum).mockResolvedValue(makeAlbum({ pressings: [british, makePressing()] }))

	setup(makeAlbum({ id: '42' }))

	fireEvent.click(screen.getByRole('combobox', { name: 'Pressing' }))

	expect(await screen.findByText('United Kingdom, 2007')).toBeInTheDocument()

	await answer()
})

it('has the loader also after the pressing fails, while the others load', async () => {
	vi.mocked(fetchRelease).mockRejectedValue(new RequestError('No such record.', 404))

	vi.mocked(fetchAlbum).mockReturnValue(new Promise(() => {}))

	setup()

	await screen.findByText("Couldn't load the tracks.")

	fireEvent.click(screen.getByRole('combobox', { name: 'Pressing' }))

	expect(await screen.findByText('Loading pressings')).toBeInTheDocument()
})

it('reads the tracks of the pressing again on Retry', async () => {
	vi.mocked(fetchRelease)
		.mockRejectedValueOnce(new RequestError('No such record.', 404))
		.mockResolvedValueOnce(makeRelease())

	setup()

	fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))

	expect(await screen.findByText('15 Step')).toBeInTheDocument()

	expect(screen.queryByText("Couldn't load the tracks.")).toBeNull()
})

it('has no loader in the list after the pressing fails', async () => {
	vi.mocked(fetchRelease).mockRejectedValue(new RequestError('No such record.', 404))

	setup()

	await screen.findByText("Couldn't load the tracks.")

	fireEvent.click(screen.getByRole('combobox', { name: 'Pressing' }))

	expect(await screen.findByText('United States, 2008')).toBeInTheDocument()

	expect(screen.queryByText('Loading pressings')).toBeNull()
})

it.each([
	['a phone', false],
	['a wide screen', true],
])('keeps the choice open on %s when the genres load', async (_, isWide) => {
	if (isWide) mockWideScreen()

	const answer = holdRelease()

	setup(makeAlbum({ pressings: [makePressing({ catalogNumber: undefined })] }))

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	fireEvent.click(field)

	await answer()

	await screen.findByText('Bodysnatchers')

	expect(field).toBeInTheDocument()

	expect(field).toHaveAttribute('aria-expanded', 'true')
})

it('keeps the field when a phone has no more facts to hide', async () => {
	vi.mocked(fetchAlbum).mockResolvedValue(
		makeAlbum({
			pressings: [
				makePressing(),
				makePressing({ id: 'bare', note: 'bare', catalogNumber: undefined, format: undefined }),
			],
		}),
	)

	setup()

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	fireEvent.click(field)

	fireEvent.click(await screen.findByText('Bare'))

	expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()

	expect(field).toBeInTheDocument()
})

it('keeps the pressing that the search matched, and lists the others after it loads', async () => {
	vi.mocked(fetchAlbum).mockResolvedValue(makeAlbum({ pressings: [british, makePressing()] }))

	setup(makeAlbum({ pressings: [british] }))

	const field = screen.getByRole('combobox', { name: 'Pressing' })

	fireEvent.click(field)

	// In jsdom, an open list hides itself with the drawer, so an option has no
	// name and its text finds it.
	fireEvent.click(await screen.findByText('United States, 2008'))

	expect(field).toHaveTextContent('United pressing')

	await waitFor(() => expect(fetchRelease).toHaveBeenLastCalledWith('united', expect.anything()))
})

it('shows the cover of the release, and that of the album until it loads', async () => {
	vi.mocked(fetchRelease).mockResolvedValue(makeRelease({ cover: makeCover('united') }))

	setup(makeAlbum({ cover: makeCover('album') }))

	const src = () => screen.getByAltText('Cover of In Rainbows').getAttribute('src')

	expect(src()).toContain('/album-')

	await waitFor(() => expect(src()).toContain('/united-'))
})

it('opens the cover in the viewer, with no link to share', async () => {
	setup(makeAlbum({ cover: makeCover('album') }))

	fireEvent.click(screen.getByRole('button', { name: 'Cover of In Rainbows' }))

	const viewer = await screen.findByRole('dialog', { name: 'Cover' })

	expect(within(viewer).getByRole('button', { name: 'Close' })).toBeInTheDocument()

	expect(within(viewer).queryByRole('link')).toBeNull()
})

it('tells that the catalog is busy', async () => {
	vi.mocked(fetchRelease).mockRejectedValue(new Error('busy'))

	setup()

	expect(await screen.findByText('Discogs is busy. Trying again.')).toBeInTheDocument()
})

it('adds the pressing with one press, and takes it back', async () => {
	setup()

	const button = getAdd('Add to collection')

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveTextContent('Undo'))

	expect(screen.getByText('Added')).toBeInTheDocument()

	expect(createRecord).toHaveBeenCalledExactlyOnceWith({ releaseId: 'united' })

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveTextContent('Add to collection'))

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ id: 'r1' })])

	expect(screen.queryByText('Added')).toBeNull()
})

it.each([
	['the open folder', '/?folder=office', 'office'],
	['no folder, for the page of one that is gone', '/?folder=gone', undefined],
	['no folder, for the page of those in none', '/?folder=none', undefined],
])('adds into %s', async (_, address, folderId) => {
	window.history.replaceState(null, '', address)

	setup()

	fireEvent.click(getAdd('Add to collection'))

	await waitFor(() => expect(createRecord).toHaveBeenCalledOnce())

	expect(vi.mocked(createRecord).mock.lastCall?.[0].folderId).toBe(folderId)
})

it('adds a pressing that still loads', async () => {
	const answer = holdRelease()

	setup()

	const button = getAdd('Add to collection')

	expect(button).toBeEnabled()

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))

	expect(createRecord).not.toHaveBeenCalled()

	await answer()

	await waitFor(() => expect(button).toHaveTextContent('Undo'))

	expect(button).not.toHaveAttribute('aria-busy')

	expect(fetchRelease).toHaveBeenCalledOnce()

	expect(createRecord).toHaveBeenCalledExactlyOnceWith({ releaseId: 'united' })
})

it('adds a pressing that still loads when the reader leaves, and takes no second press', async () => {
	const answer = holdRelease()

	const { leave, visit } = setup()

	const button = getAdd('Add to collection')

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))

	leave()

	const { unmount } = visit()

	// The loader is a part of the name.
	expect(screen.getByRole('button', { name: /Add to collection/ })).toHaveAttribute(
		'aria-busy',
		'true',
	)

	unmount()

	await answer()

	await waitFor(() => expect(createRecord).toHaveBeenCalledOnce())
})

it('tells that the collection holds the pressing, and adds another copy', async () => {
	setup(makeAlbum(), [makeRecord({ id: 'r0' })])

	const button = getAdd('Add another')

	expect(screen.getByText('In your collection')).toBeInTheDocument()

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveTextContent('Undo'))

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveTextContent('Add another'))

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ id: 'r1' })])
})

it('reads the list before an add when the page does not have it yet', async () => {
	let answer: (records: VinylRecord[]) => void = () => {}

	vi.mocked(fetchRecords).mockReturnValue(
		new Promise((resolve) => {
			answer = resolve
		}),
	)

	setup(makeAlbum(), null)

	await screen.findByText('Bodysnatchers')

	const button = getAdd('Add to collection')

	fireEvent.click(button)

	await waitFor(() => expect(fetchRecords).toHaveBeenCalledOnce())

	expect(createRecord).not.toHaveBeenCalled()

	await act(async () => answer([]))

	await waitFor(() => expect(button).toHaveTextContent('Undo'))
})

it('links to the records of an artist that the collection holds', async () => {
	vi.mocked(fetchRelease).mockResolvedValue(
		makeRelease({
			artists: [
				{ id: 'radiohead', name: 'Radiohead' },
				{ id: 'nigel', name: 'Nigel Godrich' },
			],
		}),
	)

	setup(makeAlbum({ artist: 'Radiohead & Nigel Godrich' }), [makeRecord()])

	const link = await screen.findByRole('link', { name: 'Radiohead' })

	expect(screen.queryByRole('link', { name: 'Nigel Godrich' })).toBeNull()

	expect(link.parentElement).toHaveTextContent('Radiohead & Nigel Godrich')

	fireEvent.click(link)

	expect(window.location.search).toBe('?artist=radiohead')

	expect(onLeave).toHaveBeenCalledOnce()
})
