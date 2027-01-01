// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { renderToString } from 'react-dom/server'
import { seed } from 'shared/queries'
import { readCookie, writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { beforeAll, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { Collection } from '../../components/collection'
import { PhoneList } from '../../components/collection/phone-list'
import {
	CollectionSettingsProvider,
	CoverSizeField,
	PictureField,
} from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
// The first render of the List starts the first load of the Grid. A cold load can take longer than
// the limit of a hook, so the file loads the Grid at collection (CONVENTIONS §10.14).
import '../../components/record-grid'
import { CoversInViewProvider } from '../../hooks/use-covers-in-view'
import type { CollectionSettings } from '../../utilities/collection-settings'
import {
	COLUMN_IDS,
	SETTINGS_COOKIE,
	formatSettings,
	parseSettings,
} from '../../utilities/collection-settings'
import { COVERS_COOKIE } from '../../utilities/covers-cookie'
import { FOLDERS, makeCover, makeRecord } from '../fixtures'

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
	createdAt: '2026-12-02T00:00:00.000Z',
	title: 'Pastel Blues',
	artist: 'Nina Simone',
	cover: undefined,
	releasedOn: '1965',
})

beforeEach(() => {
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

// `lazy` holds back the first render of the Grid also when its code is there, so the tests start after it.
beforeAll(async () => {
	setup({ view: 'list' })

	// Wait for the Grid only. The idle loads of the page can still be in progress.
	await act(async () => {
		await import('../../components/record-grid')
	})

	screen.getByRole('grid')

	cleanup()
})

/** The titles of the rows, from the first to the last. */
const rowTitles = () =>
	screen
		.getAllByRole('gridcell', { name: /^(In Rainbows|Pastel Blues)$/ })
		.map((cell) => cell.textContent)

/** The headers after that of the checkboxes, which is first at all times. */
function headers() {
	const [first, ...rest] = screen.getAllByRole('columnheader').map((header) => header.textContent)

	expect(first).toBe('Select all rows')

	return rest
}

/** The title and the artist of each cover, from the first to the last. */
const tiles = () => screen.getAllByRole('link').map((link) => link.textContent)

it('changes from the covers to the list, and keeps the choice', () => {
	setup()

	expect(tiles()).toHaveLength(2)

	// A cover with the focus is clear of the foot of the page.
	expect(screen.getAllByRole('link')[0]?.closest('[data-row-index]')).toHaveClass('*:scroll-mb-14')

	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	// The foot of the page has the space under the rows.
	expect(
		screen.getByRole('grid', { name: 'Records' }).closest('[data-view="list"]'),
	).not.toHaveClass('pb-6')

	// The title of the page has the count, so no view has one.
	expect(screen.queryByText('2 records')).toBeNull()

	expect(rowTitles()).toEqual(['Pastel Blues', 'In Rainbows'])

	expect(document.cookie).toContain(encodeURIComponent('"view":"list"'))
})

it('shows the records in the place of the covers from the setting', async () => {
	setup()

	expect(document.querySelectorAll('a img')).toHaveLength(1)

	fireEvent.click(screen.getByRole('combobox', { name: 'Show as' }))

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

	const sizes = (title: string) => {
		const row = screen.getAllByRole('row').find(({ textContent }) => textContent?.includes(title))

		return [...(row?.querySelectorAll<HTMLElement>('[style*="--disc-size"]') ?? [])].map((disc) =>
			disc.style.getPropertyValue('--disc-size'),
		)
	}

	expect(sizes('Pastel Blues')).toEqual(['58%'])

	expect(sizes('In Rainbows')).toEqual(['100%'])

	expect(screen.getByRole('grid', { name: 'Records' }).querySelector('img')).toBeNull()

	expect(screen.queryByRole('button', { name: /cover/i })).toBeNull()
})

it.each([
	['a record under the bar', 1],
	['the start', 0],
])('keeps the place of the page at %s when the view changes', (_, first) => {
	setup()

	// The records before the first one in view are over the bottom of the bar, which is at 0.
	const readRect = Element.prototype.getBoundingClientRect

	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const index = this.getAttribute('data-row-index')

		// The list scrolls in a box of its own, which starts over the first record in view.
		if (this.getAttribute('data-slot') === 'grid-scroll') return new DOMRect(0, -50, 100, 100)

		return index === null
			? readRect.call(this)
			: new DOMRect(0, (Number(index) - first) * 100, 100, 100)
	})

	const scrolled: Element[] = []

	// jsdom has no scroll.
	Element.prototype.scrollIntoView = function () {
		scrolled.push(this)
	}

	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	expect(document.querySelector('[data-slot="grid-scroll"]')?.scrollTop).toBe(first ? 50 : 0)

	expect(scrolled).toEqual([])

	fireEvent.click(screen.getByRole('tab', { name: 'Grid' }))

	expect(scrolled.map((card) => card.getAttribute('data-row-index'))).toEqual(first ? ['1'] : [])

	if (first) {
		expect(scrolled[0]).toHaveTextContent(tiles()[1] ?? '')

		// The bar covers the top of the page.
		expect(scrolled[0]).toHaveClass('scroll-mt-24')
	}
})

it('hides the optional columns until the user turns them on', async () => {
	setup({ view: 'list' })

	expect(headers()).toEqual(['Cover', 'Title', 'Artist', 'Year', 'Rating', 'Date added'])

	fireEvent.click(screen.getByRole('button', { name: 'Columns' }))

	const manager = within(await screen.findByRole('dialog', { name: 'Manage columns' }))

	for (const name of ['Folder', 'Number', 'Format', 'Record condition']) {
		expect(manager.getByRole('checkbox', { name: `Show ${name}` })).not.toBeChecked()
	}

	fireEvent.click(manager.getByRole('checkbox', { name: 'Show Label' }))

	expect(screen.getByText('TBD Records')).toBeInTheDocument()

	expect(document.cookie).toContain(
		encodeURIComponent('"hidden":["folder","number","format","condition"]'),
	)
})

it('shows the value of each optional column', () => {
	setup({ view: 'list', hidden: [] })

	const row = screen.getByText('In Rainbows').closest('tr') as HTMLElement

	for (const text of ['TBD Records', 'Office', 'TBD0001', '2 × 12-inch', 'Near mint']) {
		expect(within(row).getByText(text)).toBeInTheDocument()
	}
})

it('sorts by a header, and gives the newest first when the sort clears', () => {
	setup({ view: 'list' })

	const header = within(screen.getByRole('columnheader', { name: 'Artist' }))

	const press = () => fireEvent.click(header.getByRole('button'))

	press()

	expect(rowTitles()).toEqual(['Pastel Blues', 'In Rainbows'])

	press()

	expect(rowTitles()).toEqual(['In Rainbows', 'Pastel Blues'])

	press()

	expect(document.cookie).toContain(encodeURIComponent('"sort":["added","desc"]'))
})

it('starts with the newest first, which the header of the date turns', () => {
	setup({ view: 'list' })

	const header = screen.getByRole('columnheader', { name: 'Date added' })

	const press = () => fireEvent.click(within(header).getByRole('button'))

	expect(header).toHaveAttribute('aria-sort', 'descending')

	press()

	expect(header).toHaveAttribute('aria-sort', 'ascending')

	expect(rowTitles()).toEqual(['In Rainbows', 'Pastel Blues'])

	press()

	expect(header).toHaveAttribute('aria-sort', 'descending')

	expect(rowTitles()).toEqual(['Pastel Blues', 'In Rainbows'])
})

it('sorts by the header of a press with Shift, because the setting has one key', () => {
	setup({ view: 'list', sort: { by: 'artist', direction: 'desc' } })

	expect(rowTitles()).toEqual(['In Rainbows', 'Pastel Blues'])

	const header = within(screen.getByRole('columnheader', { name: 'Year' }))

	fireEvent.click(header.getByRole('button'), { shiftKey: true })

	expect(rowTitles()).toEqual(['Pastel Blues', 'In Rainbows'])

	expect(document.cookie).toContain(encodeURIComponent('"sort":["year","asc"]'))
})

it('has the columns in the order and at the edges that the user gave them', () => {
	setup({ view: 'list', order: COLUMN_IDS.toReversed(), pins: { title: 'left' } })

	expect(headers()).toEqual(['Title', 'Date added', 'Rating', 'Year', 'Artist', 'Cover'])
})

it('keeps the pin of a column, and has no export in the menu of a header', async () => {
	setup({ view: 'list' })

	fireEvent.contextMenu(screen.getByRole('columnheader', { name: 'Rating' }))

	const pin = await screen.findByRole('menuitem', { name: 'Pin' })

	// jsdom gives each box no size, so the menu counts as out of view.
	const items = screen.getAllByRole('menuitem', { hidden: true })

	expect(items.map((item) => item.textContent)).not.toContain('Export')

	fireEvent.click(pin)

	fireEvent.click(await screen.findByRole('menuitem', { name: 'Pin left' }))

	expect(headers()[0]).toBe('Rating')

	expect(document.cookie).toContain(encodeURIComponent('"pins":{"rating":"left"}'))
})

it('does not sort by the cover', () => {
	setup({ view: 'list' })

	const header = within(screen.getByRole('columnheader', { name: 'Cover' }))

	expect(header.queryByRole('button')).toBeNull()
})

it('shows one cover in the wide row when the column is visible or pinned', () => {
	setup({ view: 'list' })

	const row = screen.getByText('In Rainbows').closest('tr') as HTMLElement

	expect(row.querySelectorAll('img')).toHaveLength(1)

	expect(screen.getByRole('columnheader', { name: 'Year' })).toBeInTheDocument()

	cleanup()

	setup({ view: 'list', hidden: ['Cover'] })

	expect(document.querySelectorAll('td img')).toHaveLength(0)

	cleanup()

	// The Grid shows a pinned column, also when it is hidden.
	setup({ view: 'list', hidden: ['Cover'], pins: { Cover: 'left' } })

	expect(document.querySelectorAll('td img')).toHaveLength(1)
})

it('shows the title and artist on a phone, with stars only for a rated record', () => {
	onPhone()
	setup({ view: 'list' })

	const rated = screen.getByRole('button', { name: 'In Rainbows, Radiohead, 4 out of 5 stars' })
	const unrated = screen.getByRole('button', { name: 'Pastel Blues, Nina Simone' })

	expect(rated).toHaveTextContent('In RainbowsRadiohead')

	expect(within(rated).getByRole('img')).toBeInTheDocument()

	expect(unrated).toHaveTextContent('Pastel BluesNina Simone')

	expect(within(unrated).queryByRole('img')).toBeNull()
})

it('has one control for the sort on a phone', () => {
	onPhone()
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

	const rows = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent)

	expect(rows).toEqual([
		'1960s',
		expect.stringContaining('Pastel Blues'),
		'2000s',
		expect.stringContaining('In Rainbows'),
	])
})

it('raises the selected cover when Enter opens a record from the Grid', async () => {
	setup({ view: 'list' }, [rainbows, { ...blues, cover: makeCover('blues') }])

	const grid = screen.getByRole('grid')
	// jsdom has no scroller to reveal the active cell.
	for (const cell of grid.querySelectorAll('td')) cell.scrollIntoView = vi.fn()

	const first = screen.getByText('Pastel Blues')
	const second = screen.getByText('In Rainbows')

	fireEvent.mouseDown(first)
	fireEvent.keyDown(grid, { key: 'ArrowDown' })
	fireEvent.keyDown(grid, { key: 'Enter' })

	await screen.findByRole('dialog', { name: 'In Rainbows' })

	expect(first.closest('tr')?.querySelector('img')?.style.visibility).toBe('')

	expect(second.closest('tr')?.querySelector('img')?.style.visibility).toBe('hidden')
})

it.each(['cover', 'row'])('opens one record from its %s', async (part) => {
	setup({ view: 'list' })
	const title = screen.getByText('In Rainbows')
	const cover = title.closest('tr')?.querySelector('img')
	if (!cover) throw new Error('Missing row cover')
	const push = vi.spyOn(window.history, 'pushState')
	fireEvent.click(part === 'cover' ? cover : title)
	expect(window.location.search).toBe('?record=r1')

	expect(push).toHaveBeenCalledOnce()
	const viewer = await screen.findByRole('dialog', { name: 'In Rainbows' })
	expect(viewer).toHaveAttribute('data-slot', 'lightbox')

	expect(within(viewer).getByRole('img', { name: 'Cover of In Rainbows' })).toBeInTheDocument()

	expect(cover.style.visibility).toBe('hidden')
})

it('sizes the covers of the list from the setting', async () => {
	setup({ view: 'list' })

	const cover = () =>
		screen.getByText('In Rainbows').closest('tr')?.querySelector('picture')?.parentElement

	expect(cover()).toHaveClass('size-15')

	fireEvent.click(screen.getByRole('combobox', { name: 'List cover size' }))

	fireEvent.click(await screen.findByRole('option', { name: 'Large' }))

	await waitFor(() => expect(cover()).toHaveClass('size-20'))

	expect(document.cookie).toContain(encodeURIComponent('"coverSize":"lg"'))
})

/** jsdom has no scroll. Each group can cross the edge of the screen on demand. */
const visits = new Map<Element, (near: boolean) => void>()

function onPhone() {
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			private readonly report: (entries: Partial<IntersectionObserverEntry>[]) => void

			constructor(report: (entries: Partial<IntersectionObserverEntry>[]) => void) {
				this.report = report
			}

			observe(target: Element) {
				visits.set(target, (isIntersecting) => this.report([{ target, isIntersecting }]))
			}

			unobserve(target: Element) {
				visits.delete(target)
			}
		},
	)

	const match = window.matchMedia.bind(window)

	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		query === '(width < 40rem)'
			? Object.assign(new EventTarget(), {
					matches: true,
					media: query,
					onchange: null,
					addListener() {},
					removeListener() {},
				})
			: match(query),
	)

	return (row: HTMLElement, near: boolean) => {
		for (const [group, visit] of visits) {
			if (group.contains(row)) act(() => visit(near))
		}
	}
}

it('keeps the server row and its cover when the list hydrates on a phone', async () => {
	onPhone()

	const tree = collection({ view: 'list' }, [rainbows])

	const container = document.body.appendChild(document.createElement('div'))
	onTestFinished(() => container.remove())

	container.innerHTML = renderToString(tree)

	const markup = within(container)

	const list = within(markup.getByRole('region', { name: 'Records' }))

	const row = list.getByRole('button', { name: /In Rainbows/ })

	const cover = row.querySelector('img')

	expect(cover).toHaveAttribute('loading', 'eager')

	expect(markup.getByRole('grid')).toBeInTheDocument()

	// Testing Library calls hydrateRoot and unmounts it after the test.
	render(tree, { container, hydrate: true })

	await waitFor(() => expect(markup.queryByRole('grid')).toBeNull())

	expect(markup.getByRole('button', { name: /In Rainbows/ })).toBe(row)

	expect(row.querySelector('img')).toBe(cover)
})

it('restores the text and covers across two phone groups before the observer runs', async () => {
	const visit = onPhone()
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
	const rows = within(list).getAllByRole('button')
	const last = rows[106] as HTMLElement
	const cover = last.querySelector('img')
	const writes = [...list.querySelectorAll('img')].map((image) => vi.spyOn(image, 'src', 'set'))

	expect(last).toHaveTextContent('Radiohead')

	expect(cover).toHaveAttribute('loading', 'eager')

	expect(rows[94]?.querySelector('img')).toHaveAttribute('fetchpriority', 'high')

	expect(rows[93]?.querySelector('img')).toHaveAttribute('loading', 'lazy')

	expect(rows[50]?.querySelector('img')).toBeNull()

	render(tree, { container, hydrate: true })

	await waitFor(() => expect(markup.queryByRole('grid')).toBeNull())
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
])('loads only $count phone covers early with a range of $cookie', ({ cookie, count }) => {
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

it('skips row measurements when CSS hides the phone list', () => {
	onPhone()
	setup({ view: 'list' }, [rainbows])
	const list = screen.getByRole('region', { name: 'Records' })
	const row = within(list).getByRole('button')
	const measure = vi.spyOn(row, 'getBoundingClientRect')

	// A hidden list has no height. Every row would otherwise report the same zero bounds.
	list.hidden = true
	fireEvent(document, new Event('scrollend'))

	expect(measure).not.toHaveBeenCalled()
})

it('keeps the same space above the first section when the phone view changes', () => {
	onPhone()
	setup()
	const padding = () =>
		Array.from(document.querySelector('[data-view="bar"]')?.classList ?? []).filter((name) =>
			name.includes('pb-'),
		)

	expect(padding()).toEqual(['pb-4'])

	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	expect(padding()).toEqual(['pb-4'])
})

it('divides phone rows only within a section, even across a batch of rows', () => {
	onPhone()
	setup({ view: 'list', sort: { by: 'year', direction: 'desc' } }, [
		...Array.from({ length: 17 }, (_, index) => ({ ...rainbows, id: String(index) })),
		blues,
	])

	const list = within(screen.getByRole('region', { name: 'Records' }))
	const rows = list.getAllByRole('button')

	expect(list.getByRole('heading', { name: '2000s' })).toHaveClass('py-2')

	expect(list.getByRole('heading', { name: '1960s' })).toHaveClass('py-2')

	expect(rows[0]).not.toHaveClass('border-t')

	expect(rows[16]).toHaveClass('border-t')

	expect(rows[16]).not.toHaveClass('border-b')

	expect(rows[17]).not.toHaveClass('border-t')

	expect(rows[17]).not.toHaveClass('border-b')
})

it('saves the phone rows in view across a group boundary at the end of a scroll', () => {
	onPhone()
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

it('scrolls the page in both phone views and keeps the first visible record', () => {
	onPhone()
	setup()

	const read = Element.prototype.getBoundingClientRect
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return this.getAttribute('data-row-index') === '1'
			? new DOMRect(0, 10, 100, 100)
			: read.call(this)
	})

	const scroll = vi.fn()
	Element.prototype.scrollIntoView = scroll
	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	expect(document.querySelector('[data-slot="grid-scroll"], [data-view="list"]')).toBeNull()
	const list = within(screen.getByRole('region', { name: 'Records' }))

	expect(list.getAllByRole('button')).toHaveLength(2)

	expect(list.getByRole('heading', { name: '2026' })).toBeInTheDocument()
	const row = list.getByRole('button', { name: /In Rainbows/ })

	expect(row).toHaveTextContent('Radiohead')

	expect(row.querySelector('img')).toHaveAttribute('src', rainbows.cover?.thumbnail)

	expect(scroll.mock.contexts).toEqual([row])

	fireEvent.click(screen.getByRole('tab', { name: 'Grid' }))

	expect(scroll.mock.contexts[1]).toBe(screen.getByText('In Rainbows').closest('[data-row-index]'))
})

it('respects hidden and pinned columns on the phone and opens the tapped record', () => {
	onPhone()
	setup({ view: 'list', hidden: ['Cover', 'artist', 'rating'], pins: { Cover: 'left' } })
	const row = screen.getByRole('button', { name: 'In Rainbows' })

	expect(row.querySelector('img')).toBeInTheDocument()

	expect(row).not.toHaveTextContent('Radiohead')
	fireEvent.click(row)

	expect(new URLSearchParams(window.location.search).get('record')).toBe(rainbows.id)
})

it('keeps a distant phone record reachable and draws its cover only near the screen', () => {
	const visit = onPhone()
	setup(
		{ view: 'list' },
		Array.from({ length: 80 }, (_, index) => ({
			...rainbows,
			id: String(index),
			title: `Album ${index}`,
		})),
	)
	const rows = within(screen.getByRole('region', { name: 'Records' })).getAllByRole('button')
	const last = rows.at(-1) as HTMLElement

	expect(last).toHaveAccessibleName(/Radiohead, 4 out of 5 stars/)

	expect(last.querySelector('img')).toBeNull()
	visit(last, true)

	expect(last.querySelector('img')).toHaveAttribute('src', rainbows.cover?.thumbnail)
	last.focus()
	visit(last, false)

	expect(last.querySelector('img')).toBeNull()

	expect(last).toHaveFocus()
})

it('keeps the phone rows in view and their covers when a record before them goes', () => {
	const visit = onPhone()
	const records = Array.from({ length: 48 }, (_, index) => ({
		...rainbows,
		id: String(index),
		title: `Album ${index}`,
	}))
	const list = (shown: typeof records) => (
		<CollectionSettingsProvider cookie={undefined}>
			<PhoneList records={shown} onOpen={vi.fn()} />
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

it.each([true, false])(
	'marks a held phone row and toggles the next one with covers shown: %s',
	(covers) => {
		vi.useFakeTimers()
		onPhone()
		setup({ view: 'list', hidden: covers ? [] : ['Cover'] })
		const first = screen.getByRole('button', { name: /In Rainbows/ })
		const next = screen.getByRole('button', { name: /Pastel Blues/ })
		const finger = { pointerType: 'touch', isPrimary: true }
		fireEvent.pointerDown(first, finger)
		act(() => vi.advanceTimersByTime(600))
		fireEvent.pointerUp(first, finger)
		fireEvent.click(first)

		expect(first).toHaveAttribute('aria-pressed', 'true')

		expect(first.querySelector('.bg-blue-600.rounded-full')).toBeInTheDocument()

		expect(next.querySelector('.bg-blue-600.rounded-full')).toBeNull()
		fireEvent.click(next)

		expect(next).toHaveAttribute('aria-pressed', 'true')
		fireEvent.click(screen.getByRole('button', { name: 'Done' }))
		expect(first.querySelector('.bg-blue-600.rounded-full')).toBeNull()

		expect(window.location.search).toBe('')
	},
)

it('returns to the start if a partly covered first card becomes a shorter phone row', () => {
	onPhone()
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
	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
})

it('measures only a few rows when changing views deep in the collection', () => {
	onPhone()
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
	let buttons = 0

	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const value = this.getAttribute('data-row-index')

		if (value === null) return read.call(this)

		const index = Number(value)

		// In the list, row 65 is exactly half covered.
		if (this.tagName === 'BUTTON') {
			buttons++

			return new DOMRect(0, (index - 65) * 80 - 40, 100, 80)
		}

		cards++

		// Wall cards 64 and 65 share a top. Only the taller first card qualifies.
		const top = (Math.floor(index / 2) - 32) * 160 - 60

		return new DOMRect(0, top, 100, index % 2 === 0 ? 140 : 100)
	})

	const scroll = vi.fn()
	Element.prototype.scrollIntoView = scroll
	fireEvent.click(screen.getByRole('tab', { name: 'List' }))

	expect(scroll.mock.contexts[0]).toHaveAttribute('data-row-index', '64')

	expect(cards).toBeLessThan(16)

	// The wall can measure its covers again on mount. Count only the outgoing rows.
	fireEvent.click(screen.getByRole('tab', { name: 'Grid' }))

	expect(scroll.mock.contexts[1]).toHaveAttribute('data-row-index', '66')

	expect(buttons).toBeLessThan(16)
})
