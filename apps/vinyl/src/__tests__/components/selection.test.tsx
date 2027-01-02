// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders } from '../../api/folders-api'
import { fetchRecords, moveRecords, removeRecords } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider, ViewField } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
import { SETTINGS_COOKIE, formatSettings, parseSettings } from '../../utilities/collection-settings'
import { FOLDERS, makeCover, makeRecord } from '../fixtures'
import { showView } from '../show-view'
import { watchRows } from '../watch-rows'

// jsdom has no animation engine for Motion, so the slide of the card ends at once.
MotionGlobalConfig.skipAnimations = true

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	moveRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({
	createFolder: vi.fn(),
	fetchFolders: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({ fetchRelease: vi.fn(() => new Promise(() => {})) }))

vi.mock('next/navigation', () => import('../next-address'))

const records = [
	makeRecord({
		id: 'r1',
		title: 'In Rainbows',
		releasedOn: '2007',
		folderId: 'office',
		cover: makeCover('album-1'),
	}),
	makeRecord({
		id: 'r2',
		title: 'Kid A',
		releasedOn: '2000',
		createdAt: '2026-12-26T20:00:00.000Z',
		cover: makeCover('album-2'),
	}),
	makeRecord({
		id: 'r3',
		title: 'Amnesiac',
		releasedOn: '2001',
		createdAt: '2026-12-25T20:00:00.000Z',
		cover: makeCover('album-3'),
	}),
]

/** The settings of a user who looks at the list. */
const listCookie = formatSettings({ ...parseSettings(undefined), view: 'list' })

/** Gives the browser the cookie of the request. */
function keepCookie(cookie: string) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
	document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(cookie)}; path=/`
}

beforeEach(() => {
	watchRows()

	vi.mocked(createFolder).mockReset().mockResolvedValue({ id: 'attic', name: 'Attic' })

	vi.mocked(moveRecords).mockReset().mockResolvedValue()

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue(records)
})

/** The records of the page, at an address, in the list or as covers. */
function setup(address = '/', cookie = listCookie, shown = records) {
	keepCookie(cookie)

	window.history.replaceState(null, '', address)

	render(
		<AppProviders>
			<CollectionSettingsProvider cookie={cookie}>
				<FolderActionsProvider>
					<RecordFinderProvider>
						<ViewField />
						<Collection records={seed(shown)} folders={seed(FOLDERS)} />
					</RecordFinderProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</AppProviders>,
	)
}

/** The card of the selection, or `null` with none. A card that slides out is inert, and it does not count. */
const bar = () =>
	screen
		.queryAllByRole('group', { name: /selected$/ })
		.find((card) => card.closest('[inert]') === null) ?? null

const press = (name: string) =>
	fireEvent.click(within(bar() as HTMLElement).getByRole('button', { name }))

/** The button in the foot that starts the selection and ends it. */
const toggle = () => screen.getByRole('button', { name: 'Select' })

/** A record in the view: a link or a button that opens it, or a checkbox while the user selects. */
function item(title: string) {
	const name = new RegExp(`^${title}`)

	return (
		screen.queryByRole('checkbox', { name }) ??
		screen.queryByRole('link', { name }) ??
		screen.getByRole('button', { name })
	)
}

/** The circle at the title of a record. */
const circle = (title: string) => item(title).querySelector('span.rounded-full')

/** Starts the selection, unless it is on, and presses records by their titles. */
function select(...titles: string[]) {
	if (toggle().getAttribute('aria-pressed') === 'false') fireEvent.click(toggle())

	for (const title of titles) fireEvent.click(item(title))
}

/**
 * Presses a row of the open menu. jsdom gives the menu no size, so the menu
 * hides, and a hidden row has no name. The rows go by their text.
 */
async function pick(text: string) {
	const row = await waitFor(() => {
		const found = [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find(
			({ textContent }) => textContent.startsWith(text),
		)

		expect(found).toBeDefined()

		return found as HTMLElement
	})

	fireEvent.click(row)
}

it('counts the selected records, and lets go of them', () => {
	setup()

	expect(bar()).toBeNull()

	select('In Rainbows', 'Kid A')

	expect(bar()).toHaveAccessibleName('2 records selected')

	// The foot of the page stays.
	expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument()

	// The press does not open the record.
	expect(window.location.search).toBe('')

	press('Done')

	expect(bar()).toBeNull()

	expect(circle('Kid A')).toBeNull()

	// The button went with the card, so the focus is on the one that starts the next selection.
	expect(toggle()).toHaveFocus()
})

it('lets go of the records on another page', async () => {
	setup('/?decade=2000&folder=none')

	select('Kid A', 'Amnesiac')

	expect(bar()).toHaveAccessibleName('2 records selected')

	fireEvent.click(screen.getByRole('button', { name: 'Remove 2000s' }))

	expect(window.location.search).toBe('?folder=none')

	expect(bar()).toBeNull()

	expect(circle('Kid A')).toBeNull()

	expect(screen.getByRole('button', { name: 'Filter' })).toHaveFocus()

	act(() => window.history.back())

	expect(await screen.findByRole('button', { name: 'Remove 2000s' })).toBeInTheDocument()

	expect(bar()).toBeNull()
})

/** The covers, with the settings of a new user. */
const setupCovers = () => setup('/', formatSettings(parseSettings(undefined)))

it('shows each action as its icon alone on a phone, with its name', () => {
	setupCovers()

	select('Kid A')

	const actions = within(bar() as HTMLElement)

	for (const name of ['Move', 'Remove']) {
		expect(actions.getByRole('button', { name })).toHaveAttribute('aria-label')

		expect(actions.getByText(name)).toHaveClass('max-sm:hidden')
	}
})

it('shows each action as a bare button, with no fill', () => {
	setupCovers()

	select('Kid A')

	for (const action of within(bar() as HTMLElement).getAllByRole('button')) {
		expect(action.className).not.toMatch(/hover:bg-/)
	}
})

/** Holds a finger on an element for a time, and lifts it, which clicks. */
function hold(element: Element, time: number, slip = 0) {
	const at = { pointerType: 'touch', isPrimary: true, clientX: 50 }

	fireEvent.pointerDown(element, { ...at, clientY: 50 })

	fireEvent.pointerMove(element, { ...at, clientY: 50 + slip })

	act(() => vi.advanceTimersByTime(time))

	fireEvent.pointerUp(element, at)

	fireEvent.click(element)
}

describe.each([
	['the covers', setupCovers],
	['the list', setup],
] as const)('in %s', (_, show) => {
	it('selects with a long press, then with a press, until "Done"', async () => {
		vi.useFakeTimers()

		show()

		hold(item('Kid A'), 600)

		expect(bar()).toHaveAccessibleName('1 record selected')

		hold(item('Amnesiac'), 50)

		expect(bar()).toHaveAccessibleName('2 records selected')

		expect(window.location.search).toBe('')

		hold(item('Amnesiac'), 50)

		hold(item('Kid A'), 50)

		// The user let go of the last record, and can select another one.
		expect(bar()).toHaveAccessibleName('0 records selected')

		expect(window.location.search).toBe('')

		press('Done')

		expect(bar()).toBeNull()

		hold(item('Kid A'), 50)

		await vi.waitFor(() =>
			expect(screen.getByRole('dialog', { name: 'Kid A' })).toBeInTheDocument(),
		)
	})

	it.each([
		['a short press', 200, 0],
		['a scroll', 600, 40],
	])('does not select with %s', (_name, time, slip) => {
		vi.useFakeTimers()

		show()

		hold(item('Kid A'), time, slip)

		expect(bar()).toBeNull()
	})

	it('keeps the menus of the browser away from a long press', () => {
		show()

		expect(item('Kid A').closest('.contents.pointer-coarse\\:select-none')).toHaveClass(
			'[-webkit-touch-callout:none]',
		)
	})

	it('does not lift the picture with a long press', () => {
		show()

		const pictures = item('Kid A').closest('[data-row-index]')?.querySelectorAll('img')

		expect(pictures).not.toHaveLength(0)

		for (const picture of pictures ?? []) expect(picture).toHaveAttribute('draggable', 'false')
	})

	it('keeps space for the card after the last record, only while the user selects', () => {
		vi.useFakeTimers()

		show()

		expect(document.querySelector('.h-20')).toBeNull()

		hold(item('Kid A'), 600)

		expect(document.querySelector('.h-20')).toBeInTheDocument()
	})
})

/** What the stack shows, from the bottom item to the top one: an album, the count, or nothing in an empty sleeve. */
const stack = () =>
	[...(bar() as HTMLElement).querySelectorAll('[aria-hidden] > .absolute')].map(
		(item) => /album-\d/.exec(item.querySelector('img')?.src ?? '')?.[0] ?? item.textContent,
	)

/** The places of the items of the stack, from the bottom one to the top one. */
const places = () =>
	[...(bar() as HTMLElement).querySelectorAll('[aria-hidden] > .absolute')].map(
		(item) => /left-\d+/.exec(item.className)?.[0],
	)

/** Five records, each with its own cover. */
const five = [
	...records,
	...[4, 5].map((n) =>
		makeRecord({ id: `r${n}`, title: `Live ${n}`, cover: makeCover(`album-${n}`) }),
	),
]

it('keeps the first three covers in the stack, and counts the others', () => {
	setup('/', listCookie, five)

	// The presses go from the last row to the first, and the stack has their order.
	select('Amnesiac', 'Kid A')

	expect(stack()).toEqual(['album-3', 'album-2'])

	select('In Rainbows')

	expect(stack()).toEqual(['album-3', 'album-2', 'album-1'])

	select('Live 4')

	expect(stack()).toEqual(['album-3', 'album-2', 'album-1', '+1'])

	expect(places()).toEqual(['left-0', 'left-4', 'left-8', 'left-12'])

	select('Amnesiac')

	expect(stack()).toEqual(['album-2', 'album-1', 'album-4'])
})

it.each([
	['the covers', setupCovers],
	['the list', setup],
] as const)('stacks the same picture as %s, which the browser has', (_, show) => {
	show()

	const picture = item('Kid A').querySelector('img')?.src

	expect(picture).toMatch(/album-2/)

	select('Kid A')

	expect(bar()?.querySelector('img')?.src).toBe(picture)
})

it('rings the selected record, and stacks its small cover, where the wall shows records', () => {
	setup('/', formatSettings({ ...parseSettings(undefined), picture: 'record' }))

	const link = screen.getByRole('link', { name: /Kid A/ })

	expect(link.querySelector('.outline-blue-600')).toBeNull()

	select('Kid A')

	expect(link.querySelector('.outline-blue-600')).toBeInTheDocument()

	// The wall has no cover in the browser, so the small one is enough.
	expect(bar()?.querySelector('img')?.src).toMatch(/album-2.*150/)
})

it('stacks empty sleeves for each record of the page, when they are more than the stack holds', () => {
	setup('/', listCookie, five)

	select('In Rainbows', 'Live 4', 'Kid A', 'Amnesiac', 'Live 5')

	expect(stack()).toEqual(['', '', ''])

	select('Live 5')

	expect(stack()).toEqual(['album-1', 'album-4', 'album-2', '+1'])
})

it('has the actions only while a record is selected', () => {
	setup()

	const actions = () =>
		within(bar() as HTMLElement)
			.getAllByRole('button')
			.map((action) => action.textContent)

	select('Kid A')

	expect(actions()).toEqual(['Move', 'Remove', 'Done'])

	select('Kid A')

	expect(bar()).toHaveTextContent('Select an item')

	expect(actions()).toEqual(['Done'])
})

it('stays when the user lets go of the last record', () => {
	setup()

	select('Kid A')

	select('Kid A')

	expect(item('Kid A')).not.toBeChecked()

	expect(bar()).toHaveAccessibleName('0 records selected')
})

it('keeps the height of the card when the covers come and go', () => {
	setup()

	select('Kid A')

	// The covers and the text have different heights, so the card has a height of its own.
	expect(bar()).toHaveClass('h-18')

	select('Kid A')

	expect(bar()).toHaveClass('h-18')
})

it('slides the card out before it leaves the page', async () => {
	setup()

	select('Kid A')

	const card = bar() as HTMLElement

	// The card starts under the screen, and waits there for the code of Motion.
	expect(card.parentElement).toHaveStyle({ transform: 'translateY(250%)' })

	await waitFor(() => expect(card.parentElement).toHaveStyle({ transform: 'none' }))

	press('Done')

	// The card keeps its number on the way out, and takes no press.
	expect(card).toBeInTheDocument()

	expect(card).toHaveAccessibleName('1 record selected')

	expect(card.closest('[inert]')).not.toBeNull()

	await waitFor(() => expect(card).not.toBeInTheDocument())
})

it('keeps the selection when the user changes the view', async () => {
	setup()

	select('Kid A')

	await showView('Grid')

	expect(bar()).toHaveAccessibleName('1 record selected')

	expect(item('Kid A')).toBeChecked()
})

it('counts two presses that come before the page shows the first one', () => {
	setupCovers()

	select()

	act(() => {
		item('Kid A').click()

		item('Amnesiac').click()
	})

	expect(bar()).toHaveAccessibleName('2 records selected')
})

it('tells a screen reader the number, from the first record on', async () => {
	setup()

	select('Kid A')

	const live = (text: string) =>
		waitFor(() =>
			expect(
				[...document.querySelectorAll('[aria-live]')].map(({ textContent }) => textContent.trim()),
			).toContain(text),
		)

	await live('1 record selected')

	select('Amnesiac')

	await live('2 records selected')
})

it('does not lift the link of a cover with a long press', () => {
	setupCovers()

	expect(screen.getByRole('link', { name: /Kid A/ })).toHaveAttribute('draggable', 'false')
})

it('does not select with a long press on a subtitle', () => {
	vi.useFakeTimers()

	const sort = { by: 'year', direction: 'asc' } as const

	setup('/', formatSettings({ ...parseSettings(undefined), view: 'list', sort }))

	const subtitle = screen.getByRole('heading', { name: '2000s' })

	const reached = vi.fn()

	subtitle.addEventListener('contextmenu', reached)

	fireEvent.pointerDown(subtitle, { pointerType: 'touch', isPrimary: true })

	act(() => vi.advanceTimersByTime(600))

	expect(bar()).toBeNull()

	fireEvent.contextMenu(subtitle)

	expect(reached).toHaveBeenCalledOnce()
})

it.each(['pointerCancel', 'pointerUp'] as const)(
	'keeps the next click after a long press that ends with %s and no click',
	(end) => {
		vi.useFakeTimers()

		setupCovers()

		const cover = screen.getByRole('link', { name: /Kid A/ })

		fireEvent.pointerDown(cover, { pointerType: 'touch', isPrimary: true })

		act(() => vi.advanceTimersByTime(600))

		expect(bar()).toHaveAccessibleName('1 record selected')

		fireEvent[end](cover, { pointerType: 'touch' })

		act(() => vi.advanceTimersByTime(400))

		fireEvent.click(cover)

		expect(bar()).toHaveAccessibleName('0 records selected')
	},
)

it('opens the row of a press again after Done', async () => {
	setup()

	select('Amnesiac')

	fireEvent.click(item('Kid A'))

	expect(bar()).toHaveAccessibleName('2 records selected')

	expect(window.location.search).toBe('')

	press('Done')

	fireEvent.click(item('Kid A'))

	expect(await screen.findByRole('dialog', { name: 'Kid A' })).toBeInTheDocument()
})

it.each([
	['the covers', setupCovers],
	['the list', setup],
] as const)('has the circles of %s only while the button in the foot is on', async (_, show) => {
	show()

	const record = item('Kid A')

	expect(toggle()).toHaveAttribute('aria-pressed', 'false')

	expect(circle('Kid A')).toBeNull()

	fireEvent.click(toggle())

	expect(toggle()).toHaveAttribute('aria-pressed', 'true')

	expect(bar()).toHaveAccessibleName('0 records selected')

	// The same element, so it keeps the focus and its picture.
	expect(item('Kid A')).toBe(record)

	expect(record).toHaveAttribute('role', 'checkbox')

	expect(record).not.toBeChecked()

	// The circle is right before the title and the artist.
	expect(circle('Kid A')?.nextElementSibling?.textContent).toMatch(/^Kid A/)

	// A press at any place of the record selects it.
	fireEvent.click(record.querySelector('img') as Element)

	expect(record).toBeChecked()

	expect(circle('Kid A')).toHaveClass('bg-blue-600')

	expect(window.location.search).toBe('')

	toggle().focus()

	fireEvent.click(toggle())

	expect(bar()).toBeNull()

	expect(circle('Kid A')).toBeNull()

	expect(toggle()).toHaveFocus()

	// A press opens the record again, and the next selection starts with none.
	fireEvent.click(record)

	expect(await screen.findByRole('dialog', { name: 'Kid A' })).toBeInTheDocument()
})

it('selects a cover with Space, and does not scroll the page', () => {
	setupCovers()

	// Before the selection, Space scrolls the page, as on each link.
	expect(fireEvent.keyDown(item('Kid A'), { key: ' ' })).toBe(true)

	select()

	expect(fireEvent.keyDown(item('Kid A'), { key: ' ' })).toBe(false)

	expect(item('Kid A')).toBeChecked()

	// A key that stays down counts one time.
	fireEvent.keyDown(item('Kid A'), { key: ' ', repeat: true })

	expect(item('Kid A')).toBeChecked()
})

it('has no button to select with while the filter leaves no record', () => {
	setup('/?decade=1950')

	expect(screen.queryByRole('button', { name: 'Select' })).toBeNull()

	expect(screen.getByRole('button', { name: 'Filter, on' })).toBeInTheDocument()
})

it('keeps a later selection and its focus when a move finishes', async () => {
	let finish: () => void = () => {}

	vi.mocked(moveRecords).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = resolve
			}),
	)

	setup()

	select('In Rainbows')

	press('Move')

	await pick('Living room')

	await waitFor(() => expect(moveRecords).toHaveBeenCalledTimes(1))

	select('Amnesiac')

	const done = within(bar() as HTMLElement).getByRole('button', { name: 'Done' })

	done.focus()

	finish()

	expect(await screen.findByText('Moved to Living room')).toBeInTheDocument()

	expect(bar()).toHaveAccessibleName('2 records selected')

	expect(done).toHaveFocus()
})

it('keeps a new selection when a removal finishes', async () => {
	let finish: () => void = () => {}

	vi.mocked(removeRecords).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = resolve
			}),
	)

	setup()

	select('In Rainbows', 'Kid A')

	press('Remove')

	const question = within(await screen.findByRole('alertdialog', { name: 'Remove 2 records?' }))

	fireEvent.click(question.getByRole('button', { name: 'Remove' }))

	await waitFor(() => expect(removeRecords).toHaveBeenCalledTimes(1))

	await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

	press('Done')

	select('Amnesiac')

	finish()

	await waitFor(() => expect(screen.queryByText('Kid A')).toBeNull())

	expect(bar()).toHaveAccessibleName('1 record selected')

	expect(item('Amnesiac')).toBeChecked()
})

it('moves the selected records, and puts each one back in its folder', async () => {
	setup()

	select('In Rainbows', 'Kid A', 'Amnesiac')

	press('Move')

	await pick('Living room')

	expect(await screen.findByText('3 records moved to Living room')).toBeInTheDocument()

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith(records, 'living')

	expect(bar()).toBeNull()

	vi.mocked(moveRecords).mockClear()

	fireEvent.click(screen.getByRole('button', { name: 'Undo', hidden: true }))

	await waitFor(() => expect(moveRecords).toHaveBeenCalledTimes(2))

	// Discogs finds each one by its folder of now.
	const moved = records.map((record) => ({ ...record, folderId: 'living' }))

	expect(moveRecords).toHaveBeenCalledWith(moved.slice(0, 1), 'office')

	expect(moveRecords).toHaveBeenCalledWith(moved.slice(1), null)

	// The records are where they were, so the toast goes.
	await waitFor(() =>
		expect(screen.queryByText('3 records moved to Living room')).not.toBeInTheDocument(),
	)
})

it('marks the folder of the selected records only when they share it', async () => {
	setup()

	select('Kid A', 'Amnesiac')

	press('Move')

	await pick('No folder')

	// They are in no folder already.
	expect(moveRecords).not.toHaveBeenCalled()

	select('In Rainbows')

	await waitFor(() => expect(document.querySelector('[role="menu"]')).toBeNull())

	press('Move')

	await pick('No folder')

	expect(await screen.findByText('3 records now in no folder')).toBeInTheDocument()

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith(records, null)
})

it('moves the selected records into a new folder', async () => {
	setup()

	select('In Rainbows', 'Kid A')

	press('Move')

	await pick('New folder')

	const form = within(await screen.findByRole('dialog', { name: 'New folder' }))

	fireEvent.change(form.getByRole('textbox', { name: 'Name' }), { target: { value: 'Attic' } })

	fireEvent.click(form.getByRole('button', { name: 'Create' }))

	expect(await screen.findByText('2 records moved to Attic')).toBeInTheDocument()

	expect(createFolder).toHaveBeenCalledExactlyOnceWith('Attic')

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith(records.slice(0, 2), 'attic')

	expect(bar()).toBeNull()
})

it('removes the selected records after a yes', async () => {
	setup()

	select('In Rainbows', 'Kid A')

	press('Remove')

	const ask = () => screen.findByRole('alertdialog', { name: 'Remove 2 records?' })

	fireEvent.click(within(await ask()).getByRole('button', { name: 'Cancel' }))

	await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

	expect(bar()).toHaveAccessibleName('2 records selected')

	press('Remove')

	fireEvent.click(within(await ask()).getByRole('button', { name: 'Remove' }))

	await waitFor(() => expect(bar()).toBeNull())

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith(records.slice(0, 2))

	expect(screen.queryByText('Kid A')).not.toBeInTheDocument()

	expect(item('Amnesiac')).toBeInTheDocument()
})

it('keeps the selection when Discogs refuses', async () => {
	vi.mocked(moveRecords).mockRejectedValue(new Error('Not moved.'))

	vi.mocked(removeRecords).mockRejectedValue(new Error('Not removed.'))

	setup()

	select('In Rainbows', 'Kid A')

	press('Move')

	await pick('Living room')

	expect(await screen.findByText('Not moved.')).toBeInTheDocument()

	expect(bar()).toHaveAccessibleName('2 records selected')

	press('Remove')

	const question = within(await screen.findByRole('alertdialog', { name: 'Remove 2 records?' }))

	fireEvent.click(question.getByRole('button', { name: 'Remove' }))

	expect(await screen.findByText('Not removed.')).toBeInTheDocument()

	expect(bar()).toHaveAccessibleName('2 records selected')
})
