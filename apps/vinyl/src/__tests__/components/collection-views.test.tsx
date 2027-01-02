// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { renderToString } from 'react-dom/server'
import { seed } from 'shared/queries'
import { readCookie, writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { RecordList } from '../../components/collection/record-list'
import {
	CollectionSettingsProvider,
	CoverSizeField,
	PictureField,
	ViewField,
} from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
import { CoversInViewProvider } from '../../hooks/use-covers-in-view'
import type { CollectionSettings } from '../../utilities/collection-settings'
import { SETTINGS_COOKIE, formatSettings, parseSettings } from '../../utilities/collection-settings'
import { COVERS_COOKIE } from '../../utilities/covers-cookie'
import { FOLDERS, makeCover, makeRecord } from '../fixtures'
import { showView } from '../show-view'
import { watchRows } from '../watch-rows'

// jsdom has no animation engine for the selection card.
MotionGlobalConfig.skipAnimations = true

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({ fetchRelease: vi.fn(() => new Promise(() => {})) }))

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const rainbows = makeRecord({
	createdAt: '2026-12-01T00:00:00.000Z',
	releasedOn: '2007',
	label: 'TBD Records',
	folderId: 'office',
	catalogNumber: 'TBD0001',
	format: '12-inch',
	discs: 2,
	mediaCondition: 'NM',
	rating: 4,
	cover: makeCover('united'),
})

const blues = makeRecord({
	color: 'Red',
	format: '7-inch',
	id: 'r2',
	albumId: 'pastel-blues',
	createdAt: '2026-12-02T00:00:00.000Z',
	title: 'Pastel Blues',
	artist: 'Nina Simone',
	cover: undefined,
	releasedOn: '1965',
})

beforeEach(() => {
	watchRows()

	window.history.replaceState(null, '', '/')

	// The end of the life of the cookie, so that no test starts with the settings of another.
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
	document.cookie = `${SETTINGS_COOKIE}=; path=/; max-age=0`
})

/** The collection with the settings of the request, which the browser holds too. */
function collection(change?: Partial<CollectionSettings>, records = [rainbows, blues]) {
	const cookie = change && formatSettings({ ...parseSettings(undefined), ...change })

	if (cookie) {
		// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
		document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(cookie)}; path=/`
	}

	const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })

	return (
		<QueryClientProvider client={client}>
			<UIProvider>
				<CollectionSettingsProvider cookie={cookie}>
					<FolderActionsProvider>
						<RecordFinderProvider>
							<ViewField />
							<PictureField />
							<CoverSizeField />
							<Collection records={seed(records)} folders={seed(FOLDERS)} />
						</RecordFinderProvider>
					</FolderActionsProvider>
				</CollectionSettingsProvider>
			</UIProvider>
		</QueryClientProvider>
	)
}

function setup(...args: Parameters<typeof collection>) {
	render(collection(...args))
}

/** The rows of the list, from the first to the last. */
const rows = (list: HTMLElement = document.body) =>
	within(within(list).getByRole('region', { name: 'Records' })).getAllByRole('button')

/** The box of the record that holds an element. */
const box = (element?: Element) => element?.closest('[data-row-index]')

/** The title and the artist of each cover, from the first to the last. */
const tiles = () => screen.getAllByRole('link').map((link) => link.textContent)

it('changes from the covers to the list, and keeps the choice', async () => {
	setup()

	expect(tiles()).toHaveLength(2)

	// A cover with the focus is clear of the foot of the page.
	expect(screen.getAllByRole('link')[0]?.closest('[data-row-index]')).toHaveClass('*:scroll-mb-14')

	await showView('List')

	// The title of the page has the count, so no view has one.
	expect(screen.queryByText('2 records')).toBeNull()

	expect(rows().map((row) => row.textContent)).toEqual([
		'Pastel BluesNina SimoneRed1965',
		'In RainbowsRadiohead2007',
	])

	expect(document.cookie).toContain(encodeURIComponent('"view":"list"'))
})

it('shows the records in the place of the covers from the setting', async () => {
	setup()

	expect(document.querySelectorAll('a img')).toHaveLength(1)

	fireEvent.click(screen.getByRole('combobox', { name: 'Thumbnail' }))

	fireEvent.click(await screen.findByRole('option', { name: 'Record' }))

	await waitFor(() => expect(document.querySelectorAll('a img')).toHaveLength(0))

	const [small, large] = screen
		.getAllByRole('link')
		.map((link) => link.querySelector('[style*="--disc-size"]'))

	expect(small).toHaveStyle('--disc-size: 58%')

	expect(large).toHaveStyle('--disc-size: 100%')

	expect(document.cookie).toContain(encodeURIComponent('"picture":"record"'))
})

it('shows the records in the list too, with no viewer', () => {
	setup({ view: 'list', picture: 'record' })

	expect(
		rows().map((row) =>
			row
				.querySelector<HTMLElement>('[style*="--disc-size"]')
				?.style.getPropertyValue('--disc-size'),
		),
	).toEqual(['58%', '100%'])

	expect(screen.getByRole('region', { name: 'Records' }).querySelector('img')).toBeNull()

	expect(screen.queryByRole('button', { name: /cover/i })).toBeNull()
})

it.each([
	['a record under the bar', 1],
	['the start', 0],
])('keeps the place of the page at %s when the view changes', async (_, first) => {
	setup()

	// The records before the first one in view are over the bottom of the bar, which is at 0.
	const readRect = Element.prototype.getBoundingClientRect

	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const index = this.getAttribute('data-row-index')

		return index === null
			? readRect.call(this)
			: new DOMRect(0, (Number(index) - first) * 100, 100, 100)
	})

	const scrolled: Element[] = []

	// jsdom has no scroll.
	Element.prototype.scrollIntoView = function () {
		scrolled.push(this)
	}

	await showView('List')

	const places = () => scrolled.map((card) => card.getAttribute('data-row-index'))

	expect(places()).toEqual(first ? ['1'] : [])

	await showView('Grid')

	expect(places()).toEqual(first ? ['1', '1'] : [])

	// The bar covers the top of the page.
	for (const card of scrolled) expect(card).toHaveClass('scroll-mt-4')
})

it('shows the title and artist in a row, with stars only for a rated record', () => {
	setup({ view: 'list' })

	const rated = screen.getByRole('button', {
		name: 'In Rainbows, Radiohead, 2007, 4 out of 5 stars',
	})
	const unrated = screen.getByRole('button', { name: 'Pastel Blues, Nina Simone, Red, 1965' })

	expect(rated).toHaveTextContent('In RainbowsRadiohead')

	expect(within(rated).getByRole('img')).toBeInTheDocument()

	expect(unrated).toHaveTextContent('Pastel BluesNina Simone')

	expect(within(unrated).queryByRole('img')).toBeNull()
})

it('shows the color under the artist only for an album in two colors', async () => {
	const clear = { ...blues, id: 'r3', color: 'Clear', rating: 4 }

	setup({ sort: { by: 'title', direction: 'desc' } }, [rainbows, blues, clear])

	expect(tiles()).toEqual([
		'Pastel BluesNina SimoneRed',
		'Pastel BluesNina SimoneClear',
		'In RainbowsRadiohead',
	])

	await showView('List')

	const [red, rated, other] = rows()

	// The color at the end of a wide row takes the place of the one under the artist.
	expect(within(red as HTMLElement).getAllByText('Red')).toEqual([
		expect.objectContaining({ className: expect.stringContaining('md:hidden') }),
		expect.objectContaining({ className: expect.stringContaining('max-md:hidden') }),
	])

	expect(within(red as HTMLElement).getByText('1965')).toHaveClass('max-md:hidden')

	expect(red).toHaveClass('h-21', 'md:h-16')

	expect(rated).toHaveClass('h-[6.4375rem]', 'md:h-[5.1875rem]')

	expect(other).toHaveClass('h-[5.1875rem]')
})

it.each(['format=7-inch', 'folder=none'])(
	'keeps the color of a copy when ?%s hides the other one',
	(query) => {
		window.history.replaceState(null, '', `/?${query}`)

		setup(undefined, [
			blues,
			{ ...blues, id: 'r3', color: 'Clear', format: '12-inch', folderId: 'office' },
		])

		expect(tiles()).toEqual(['Pastel BluesNina SimoneRed'])
	},
)

it('has the sort menu in the list too', () => {
	setup({ view: 'list', sort: { by: 'artist', direction: 'asc' } })

	expect(screen.getAllByRole('button', { name: /^Sort/ })).toEqual([
		screen.getByRole('button', { name: 'Sort: Artist, A to Z' }),
	])
})

it('sorts the covers from the menu, first in the usual direction of the key', async () => {
	setup()

	expect(tiles()).toEqual(['Pastel BluesNina Simone', 'In RainbowsRadiohead'])

	fireEvent.click(screen.getByRole('button', { name: 'Sort: Date added, Newest first' }))

	fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Rating' }))

	expect(tiles()).toEqual(['In RainbowsRadiohead', 'Pastel BluesNina Simone'])

	expect(screen.getByRole('button', { name: 'Sort: Rating, Highest first' })).toBeInTheDocument()
})

it('turns the order from the menu', async () => {
	setup({ sort: { by: 'year', direction: 'asc' } })

	expect(tiles()).toEqual(['Pastel BluesNina Simone', 'In RainbowsRadiohead'])

	fireEvent.click(screen.getByRole('button', { name: 'Sort: Year, Oldest first' }))

	fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Newest first' }))

	expect(tiles()).toEqual(['In RainbowsRadiohead', 'Pastel BluesNina Simone'])
})

it('puts the covers and the rows under the subtitles of the sort', () => {
	const sort = { by: 'year', direction: 'asc' } as const

	setup({ sort })

	const subtitles = screen.getAllByRole('heading', { name: /^\d+s$/ })

	expect(subtitles.map((subtitle) => subtitle.textContent)).toEqual(['1960s', '2000s'])

	cleanup()

	setup({ view: 'list', sort })

	const list = screen.getByRole('region', { name: 'Records' })

	const lines = [...list.querySelectorAll('h2, [data-row-index]')].map((line) => line.textContent)

	expect(lines).toEqual([
		'1960s',
		expect.stringContaining('Pastel Blues'),
		'2000s',
		expect.stringContaining('In Rainbows'),
	])
})

it('raises the cover of a row that the user opens, and then gives the focus to the row', async () => {
	const { rerender } = render(collection({ view: 'list' }))
	const row = screen.getByRole('button', { name: /^In Rainbows/ })
	const cover = row.querySelector('img')
	const push = vi.spyOn(window.history, 'pushState')

	fireEvent.click(row)

	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })

	await waitFor(() => expect(window.location.search).toBe('?record=r1'))

	expect(push).toHaveBeenCalledOnce()

	expect(within(viewer).getByRole('img', { name: 'Cover of In Rainbows' })).toBeInTheDocument()

	expect(cover?.style.visibility).toBe('hidden')

	fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))

	// Next renders the page again when the address changes.
	rerender(collection({ view: 'list' }))

	// The click gave the row no focus, as in Safari.
	await waitFor(() => expect(row).toHaveFocus())
})

it.each([
	['list', () => rows().at(-1)?.querySelector('img')?.parentElement, 'size-15', 'size-20'],
	// A larger picture puts fewer in a row.
	['wall', () => box(screen.getAllByRole('link')[0])?.parentElement, 'grid-cols-2', 'grid-cols-1'],
] as const)('sizes the pictures of the %s from the setting', async (view, sized, medium, large) => {
	setup({ view })

	expect(sized()).toHaveClass(medium)

	fireEvent.click(screen.getByRole('combobox', { name: 'Thumbnail size' }))

	fireEvent.click(await screen.findByRole('option', { name: 'Large' }))

	await waitFor(() => expect(sized()).toHaveClass(large))

	expect(document.cookie).toContain(encodeURIComponent('"coverSize":"lg"'))
})

it('gives the ring of the first records a space that the header does not cover', () => {
	setup()

	expect(box(screen.getAllByRole('link')[0])?.closest('[tabindex="-1"]')).toHaveClass('pt-1')
})

it('keeps the server row and its cover when the list hydrates', async () => {
	const tree = collection({ view: 'list' }, [rainbows])

	const container = document.body.appendChild(document.createElement('div'))
	onTestFinished(() => container.remove())

	container.innerHTML = renderToString(tree)

	const markup = within(container)

	const list = within(markup.getByRole('region', { name: 'Records' }))

	const row = list.getByRole('button', { name: /^In Rainbows/ })

	const cover = row.querySelector('img')

	expect(cover).toHaveAttribute('loading', 'eager')

	// Testing Library calls hydrateRoot and unmounts it after the test.
	render(tree, { container, hydrate: true })

	expect(markup.getByRole('button', { name: /^In Rainbows/ })).toBe(row)

	expect(row.querySelector('img')).toBe(cover)
})

it('restores the text and covers across two groups before the observer runs', async () => {
	const visit = watchRows()
	const records = Array.from({ length: 107 }, (_, index) => ({
		...rainbows,
		id: String(index),
		title: `Album ${index}`,
	}))
	const tree = (
		<CoversInViewProvider cookie="94-106">
			{collection({ view: 'list' }, records)}
		</CoversInViewProvider>
	)
	const container = document.body.appendChild(document.createElement('div'))
	onTestFinished(() => container.remove())
	container.innerHTML = renderToString(tree)
	const markup = within(container)
	const list = markup.getByRole('region', { name: 'Records' })
	const drawn = rows(container)
	const last = drawn[106] as HTMLElement
	const cover = last.querySelector('img')
	const writes = [...list.querySelectorAll('img')].map((image) => vi.spyOn(image, 'src', 'set'))

	expect(last).toHaveTextContent('Radiohead')

	expect(cover).toHaveAttribute('loading', 'eager')

	expect(drawn[94]?.querySelector('img')).toHaveAttribute('fetchpriority', 'high')

	expect(drawn[93]?.querySelector('img')).toHaveAttribute('loading', 'lazy')

	expect(drawn[50]?.querySelector('img')).toBeNull()

	render(tree, { container, hydrate: true })

	visit(last, true)

	expect(last).toBeInTheDocument()

	expect(last.querySelector('img')).toBe(cover)

	for (const write of writes) expect(write).not.toHaveBeenCalled()
	visit(last, false)

	expect(last.querySelector('img')).toBeNull()
})

it.each([
	{ cookie: undefined, count: 16 },
	{ cookie: '0-106', count: 32 },
])('loads only $count covers of the list early with a range of $cookie', ({ cookie, count }) => {
	const records = Array.from({ length: 50 }, (_, index) => ({ ...rainbows, id: String(index) }))
	const container = document.createElement('div')
	container.innerHTML = renderToString(
		<CoversInViewProvider cookie={cookie}>
			{collection({ view: 'list' }, records)}
		</CoversInViewProvider>,
	)
	const list = within(container).getByRole('region', { name: 'Records' })

	expect(list.querySelectorAll('img[loading="eager"]')).toHaveLength(count)

	expect(list.querySelector(`[data-row-index="${count}"] img`)).toBeNull()
})

it('divides the rows only within a section, even across a batch of rows', () => {
	setup({ view: 'list', sort: { by: 'year', direction: 'desc' } }, [
		...Array.from({ length: 17 }, (_, index) => ({ ...rainbows, id: String(index) })),
		blues,
	])

	const list = within(screen.getByRole('region', { name: 'Records' }))
	const lines = rows().map(box)

	expect(list.getByRole('heading', { name: '2000s' })).toHaveClass('py-2')

	expect(list.getByRole('heading', { name: '1960s' })).toHaveClass('py-2')

	expect(lines[0]).not.toHaveClass('border-t')

	expect(lines[16]).toHaveClass('border-t')

	expect(lines[16]).not.toHaveClass('border-b')

	expect(lines[17]).not.toHaveClass('border-t')

	expect(lines[17]).not.toHaveClass('border-b')
})

it('saves the rows in view across a group boundary at the end of a scroll', () => {
	setup(
		{ view: 'list' },
		Array.from({ length: 40 }, (_, index) => ({ ...rainbows, id: String(index) })),
	)
	vi.stubGlobal('innerHeight', 300)
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return new DOMRect(0, (Number(this.getAttribute('data-row-index')) - 30) * 60, 100, 60)
	})
	try {
		fireEvent(document, new Event('scrollend'))

		expect(readCookie(COVERS_COOKIE)).toBe('30-34')
	} finally {
		writeCookie(COVERS_COOKIE, '', 0)
	}
})

it('scrolls the page in both views and keeps the first visible record', async () => {
	setup()

	const read = Element.prototype.getBoundingClientRect
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return this.getAttribute('data-row-index') === '1'
			? new DOMRect(0, 10, 100, 100)
			: read.call(this)
	})

	const scroll = vi.fn()
	Element.prototype.scrollIntoView = scroll
	await showView('List')

	const list = within(screen.getByRole('region', { name: 'Records' }))

	expect(rows()).toHaveLength(2)

	// The sort by the date added has no subtitles.
	expect(list.queryByRole('heading')).toBeNull()

	const row = list.getByRole('button', { name: /^In Rainbows/ })

	expect(row).toHaveTextContent('Radiohead')

	expect(row.querySelector('img')).toHaveAttribute('src', rainbows.cover?.thumbnail)

	expect(scroll.mock.contexts).toEqual([box(row)])

	await showView('Grid')

	expect(scroll.mock.contexts[1]).toBe(screen.getByText('In Rainbows').closest('[data-row-index]'))
})

it('keeps a distant record reachable and draws its cover only near the screen', () => {
	const visit = watchRows()
	setup(
		{ view: 'list' },
		Array.from({ length: 80 }, (_, index) => ({
			...rainbows,
			id: String(index),
			title: `Album ${index}`,
		})),
	)
	const last = rows().at(-1) as HTMLElement

	expect(last).toHaveAccessibleName(/Radiohead, 2007, 4 out of 5 stars/)

	expect(last.querySelector('img')).toBeNull()
	visit(last, true)

	expect(last.querySelector('img')).toHaveAttribute('src', rainbows.cover?.thumbnail)
	last.focus()
	visit(last, false)

	expect(last.querySelector('img')).toBeNull()

	expect(last).toHaveFocus()
})

it('keeps the rows in view and their covers when a record before them goes', () => {
	const visit = watchRows()
	const records = Array.from({ length: 48 }, (_, index) => ({
		...rainbows,
		id: String(index),
		title: `Album ${index}`,
	}))
	const list = (shown: typeof records) => (
		<CollectionSettingsProvider cookie={undefined}>
			<RecordList records={shown} colors={new Map()} onOpen={vi.fn()} />
		</CollectionSettingsProvider>
	)
	const { rerender } = render(list(records))
	const row = screen.getByRole('button', { name: /Album 20,/ })
	visit(row, true)
	const cover = row.querySelector('img')

	expect(cover).not.toBeNull()
	rerender(list(records.slice(1)))

	expect(screen.getByRole('button', { name: /Album 20,/ })).toBe(row)

	expect(row.querySelector('img')).toBe(cover)
})

it('marks a held row, and selects the next one with a press', () => {
	vi.useFakeTimers()
	setup({ view: 'list' })

	const first = screen.getByRole('button', { name: /^In Rainbows/ })
	const next = screen.getByRole('button', { name: /^Pastel Blues/ })
	const finger = { pointerType: 'touch', isPrimary: true }

	fireEvent.pointerDown(first, finger)
	act(() => vi.advanceTimersByTime(600))
	fireEvent.pointerUp(first, finger)
	fireEvent.click(first)

	expect(first).toBeChecked()

	expect(first.querySelector('.bg-blue-600')).toBeInTheDocument()

	expect(next).not.toBeChecked()

	expect(next.querySelector('.bg-blue-600')).toBeNull()

	fireEvent.click(next)

	expect(next).toBeChecked()

	fireEvent.click(screen.getByRole('button', { name: 'Done' }))

	expect(first.querySelector('.bg-blue-600')).toBeNull()

	expect(window.location.search).toBe('')
})

it('returns to the start if a partly covered first card becomes a shorter row', async () => {
	setup()
	const read = Element.prototype.getBoundingClientRect
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return this.getAttribute('data-row-index') === '0'
			? new DOMRect(0, -90, 150, 200)
			: read.call(this)
	})
	vi.stubGlobal('scrollY', 90)
	const scroll = vi.fn()
	vi.stubGlobal('scrollTo', scroll)
	await showView('List')

	expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
})

it('measures only a few rows when changing views deep in the collection', async () => {
	setup(
		undefined,
		Array.from({ length: 80 }, (_, index) => ({
			...blues,
			id: String(index),
			title: `Album ${index}`,
		})),
	)

	const read = Element.prototype.getBoundingClientRect
	let cards = 0
	let lines = 0

	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const value = this.getAttribute('data-row-index')

		if (value === null) return read.call(this)

		const index = Number(value)

		// In the list, row 65 is exactly half covered.
		if (this.closest('section')) {
			lines++

			return new DOMRect(0, (index - 65) * 80 - 40, 100, 80)
		}

		cards++

		// Wall cards 64 and 65 share a top. Only the taller first card qualifies.
		const top = (Math.floor(index / 2) - 32) * 160 - 60

		return new DOMRect(0, top, 100, index % 2 === 0 ? 140 : 100)
	})

	const scroll = vi.fn()
	Element.prototype.scrollIntoView = scroll
	await showView('List')

	expect(scroll.mock.contexts[0]).toHaveAttribute('data-row-index', '64')

	expect(cards).toBeLessThan(16)

	// The list measures its rows on mount too. Count only the outgoing ones.
	lines = 0

	await showView('Grid')

	expect(scroll.mock.contexts[1]).toHaveAttribute('data-row-index', '66')

	expect(lines).toBeLessThan(16)
})
