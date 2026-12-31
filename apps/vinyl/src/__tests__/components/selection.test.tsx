// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders } from '../../api/folders-api'
import { fetchRecords, moveRecords, removeRecords } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { CollectionSettingsProvider } from '../../components/collection-settings'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
// The first render of the List starts the first load of the Grid. A cold load can take longer than
// the limit of a hook, so the file loads the Grid at collection (CONVENTIONS §10.14).
import '../../components/record-grid'
import { SETTINGS_COOKIE, formatSettings, parseSettings } from '../../utilities/collection-settings'
import { FOLDERS, makeCover, makeRecord } from '../fixtures'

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

/** The settings of a user who looks at the Grid. */
const gridCookie = formatSettings({ ...parseSettings(undefined), view: 'list' })

/** Gives the browser the cookie of the request. */
function keepCookie(cookie: string) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in jsdom.
	document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(cookie)}; path=/`
}

beforeEach(() => {
	vi.mocked(createFolder).mockReset().mockResolvedValue({ id: 'attic', name: 'Attic' })

	vi.mocked(moveRecords).mockReset().mockResolvedValue()

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue(records)
})

/** The records of the page, at an address, in the Grid or as covers. */
function setup(address = '/', cookie = gridCookie, shown = records) {
	keepCookie(cookie)

	window.history.replaceState(null, '', address)

	render(
		<AppProviders>
			<CollectionSettingsProvider cookie={cookie}>
				<FolderActionsProvider>
					<RecordFinderProvider>
						<Collection records={seed(shown)} folders={seed(FOLDERS)} />
					</RecordFinderProvider>
				</FolderActionsProvider>
			</CollectionSettingsProvider>
		</AppProviders>,
	)
}

// `lazy` holds back the first render of the Grid also when its code is there, so the tests start after it.
beforeAll(async () => {
	setup('/', gridCookie, records.slice(0, 1))

	// Wait for the Grid only. The idle loads of the page can still be in progress.
	await act(async () => {
		await import('../../components/record-grid')
	})

	screen.getByRole('grid')

	cleanup()
})

/** The card of the selection, or `null` with none. A card that slides out is inert, and it does not count. */
const bar = () =>
	screen
		.queryAllByRole('group', { name: /selected$/ })
		.find((card) => card.closest('[inert]') === null) ?? null

const press = (name: string) =>
	fireEvent.click(within(bar() as HTMLElement).getByRole('button', { name }))

const checkbox = (name: string) => screen.getByRole('checkbox', { name })

/** Selects rows by the titles of their records. */
function select(...titles: string[]) {
	for (const title of titles) fireEvent.click(checkbox(`Select ${title}`))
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

it('has the checkboxes in the first column', () => {
	setup()

	const [first] = screen.getAllByRole('columnheader')

	expect(first).toContainElement(checkbox('Select all rows'))
})

it('counts the selected records, and lets go of them', () => {
	setup()

	expect(bar()).toBeNull()

	select('In Rainbows', 'Kid A')

	expect(bar()).toHaveAccessibleName('2 records selected')

	// The bar at the top stays.
	expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument()

	// A checkbox does not open its record.
	expect(window.location.search).toBe('')

	press('Done')

	expect(bar()).toBeNull()

	expect(checkbox('Select Kid A')).not.toBeChecked()

	// The button went with the card.
	expect(document.body).not.toHaveFocus()
})

it('selects each record on view, and lets go of them on another page', async () => {
	setup('/?decade=2000&folder=none')

	fireEvent.click(checkbox('Select all rows'))

	expect(bar()).toHaveAccessibleName('2 records selected')

	fireEvent.click(screen.getByRole('button', { name: 'Remove 2000s' }))

	expect(window.location.search).toBe('?folder=none')

	expect(bar()).toBeNull()

	expect(checkbox('Select Kid A')).not.toBeChecked()

	expect(screen.getByRole('button', { name: 'Filter' })).toHaveFocus()

	act(() => window.history.back())

	expect(await screen.findByRole('button', { name: 'Remove 2000s' })).toBeInTheDocument()

	expect(bar()).toBeNull()
})

/** The covers, with the settings of a new user. */
const setupCovers = () => setup('/', formatSettings(parseSettings(undefined)))

it('marks the covers of a phone in the Grid, and shows checkboxes there only with no covers', () => {
	setup()

	select('Kid A')

	expect(checkbox('Select Kid A').closest('td')).toHaveClass('max-sm:hidden')

	const marks = () =>
		document.querySelectorAll(
			'[role="row"] .bg-blue-600.rounded-full, tr .bg-blue-600.rounded-full',
		)

	expect(marks()).toHaveLength(1)

	press('Done')

	expect(marks()).toHaveLength(0)
})

it('has the checkboxes on a phone when the covers are hidden', () => {
	setup('/', formatSettings({ ...parseSettings(undefined), view: 'list', hidden: ['Cover'] }))

	const cell = checkbox('Select Kid A').closest('td')

	expect(cell).toHaveClass('max-sm:hidden')

	select('Kid A')

	expect(cell).not.toHaveClass('max-sm:hidden')
})

it('shows each action as its icon alone on a phone, with its name', () => {
	setupCovers()

	fireEvent.click(screen.getByRole('button', { name: 'Select Kid A' }))

	const actions = within(bar() as HTMLElement)

	for (const name of ['Move', 'Remove']) {
		expect(actions.getByRole('button', { name })).toHaveAttribute('aria-label')

		expect(actions.getByText(name)).toHaveClass('max-sm:hidden')
	}

	expect(actions.getByRole('button', { name: 'Move' })).toHaveClass('text-inherit')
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
	[
		'the covers',
		setupCovers,
		(name: string) => screen.getByRole('link', { name: new RegExp(name) }),
	],
	['the Grid', setup, (name: string) => screen.getByRole('gridcell', { name })],
] as const)('in %s', (_, show, find) => {
	it('selects with a long press, then with a press, until "Done"', () => {
		vi.useFakeTimers()

		show()

		hold(find('Kid A'), 600)

		expect(bar()).toHaveAccessibleName('1 record selected')

		// The Grid opens the menu of a cell on a long press, and here it does not.
		expect(document.querySelector('[role="menu"]')).toBeNull()

		hold(find('Amnesiac'), 50)

		expect(bar()).toHaveAccessibleName('2 records selected')

		expect(window.location.search).toBe('')

		hold(find('Amnesiac'), 50)

		hold(find('Kid A'), 50)

		// The user let go of the last record, and can select another one.
		expect(bar()).toHaveAccessibleName('0 records selected')

		expect(window.location.search).toBe('')

		press('Done')

		expect(bar()).toBeNull()

		hold(find('Kid A'), 50)

		expect(window.location.search).toBe('?record=r2')
	})

	it.each([
		['a short press', 200, 0],
		['a scroll', 600, 40],
	])('does not select with %s', (_name, time, slip) => {
		vi.useFakeTimers()

		show()

		hold(find('Kid A'), time, slip)

		expect(bar()).toBeNull()
	})

	it('keeps the menus of the browser away from a long press', () => {
		show()

		expect(find('Kid A').closest('.contents.pointer-coarse\\:select-none')).toHaveClass(
			'[-webkit-touch-callout:none]',
		)
	})

	it('does not lift the picture with a long press', () => {
		show()

		const pictures = find('Kid A').closest('[data-row-index]')?.querySelectorAll('img')

		expect(pictures).not.toHaveLength(0)

		for (const picture of pictures ?? []) expect(picture).toHaveAttribute('draggable', 'false')
	})

	it('keeps space for the card after the last record, only while the user selects', () => {
		vi.useFakeTimers()

		show()

		expect(document.querySelector('.h-12')).toBeNull()

		hold(find('Kid A'), 600)

		expect(document.querySelector('.h-12')).toBeInTheDocument()
	})

	it('starts with no record from the menu', async () => {
		show()

		fireEvent.click(screen.getByRole('button', { name: 'More' }))

		await pick('Select')

		const empty = bar() as HTMLElement

		expect(empty).toHaveAccessibleName('0 records selected')

		expect(within(empty).getByRole('button', { name: 'Move' })).toBeDisabled()

		expect(within(empty).getByRole('button', { name: 'Remove' })).toBeDisabled()

		fireEvent.click(screen.getByRole('button', { name: 'More' }))

		await pick('Select all (3)')

		expect(bar()).toHaveAccessibleName('3 records selected')
	})

	it('selects each record from the menu of the page', async () => {
		show()

		fireEvent.click(screen.getByRole('button', { name: 'More' }))

		await pick('Select all (3)')

		expect(bar()).toHaveAccessibleName('3 records selected')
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
	setup('/', gridCookie, five)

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
	['the covers', setupCovers, 'link', 'button'],
	['the Grid', setup, 'row', 'checkbox'],
] as const)('stacks the same picture as %s, which the browser has', (_, show, item, circle) => {
	show()

	const record = screen.getByRole(item, { name: /Kid A/ })
	// jsdom does not select a picture source. The wide Grid uses the source above the phone breakpoint.
	const picture =
		item === 'row'
			? record.querySelector<HTMLSourceElement>('picture source[media="(width >= 40rem)"]')?.srcset
			: record.querySelector('img')?.src

	expect(picture).toMatch(/album-2/)

	fireEvent.click(screen.getByRole(circle, { name: 'Select Kid A' }))

	expect(bar()?.querySelector('img')?.src).toBe(picture)
})

it('rings the selected record, and stacks its small cover, where the wall shows records', () => {
	setup('/', formatSettings({ ...parseSettings(undefined), picture: 'record' }))

	const link = screen.getByRole('link', { name: /Kid A/ })

	expect(link.querySelector('.outline-blue-600')).toBeNull()

	fireEvent.click(screen.getByRole('button', { name: 'Select Kid A' }))

	expect(link.querySelector('.outline-blue-600')).toBeInTheDocument()

	// The wall has no cover in the browser, so the small one is enough.
	expect(bar()?.querySelector('img')?.src).toMatch(/album-2.*150/)
})

it('stacks empty sleeves for each record of the page, when they are more than the stack holds', () => {
	setup('/', gridCookie, five)

	fireEvent.click(checkbox('Select all rows'))

	expect(stack()).toEqual(['', '', ''])

	select('Live 5')

	// The order is that of the page.
	expect(stack()).toEqual(['album-1', 'album-4', 'album-2', '+1'])
})

it('stacks the covers of a page with three records', () => {
	setup()

	fireEvent.click(checkbox('Select all rows'))

	expect(stack()).toEqual(['album-1', 'album-2', 'album-3'])
})

it('stays when the last checkbox of the Grid goes', () => {
	setup()

	select('Kid A')

	select('Kid A')

	expect(checkbox('Select Kid A')).not.toBeChecked()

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
	expect(card.parentElement).toHaveStyle({ transform: 'translateY(200%)' })

	await waitFor(() => expect(card.parentElement).toHaveStyle({ transform: 'none' }))

	press('Done')

	// The card keeps its number on the way out, and takes no press.
	expect(card).toBeInTheDocument()

	expect(card).toHaveAccessibleName('1 record selected')

	expect(card.closest('[inert]')).not.toBeNull()

	await waitFor(() => expect(card).not.toBeInTheDocument())
})

it('keeps the selection when the user changes the view', () => {
	setup()

	select('Kid A')

	fireEvent.click(screen.getByRole('tab', { name: 'Grid' }))

	expect(bar()).toHaveAccessibleName('1 record selected')

	expect(screen.getByRole('button', { name: 'Select Kid A' })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
})

it('counts two presses that come before the page shows the first one', () => {
	setupCovers()

	act(() => {
		screen.getByRole('button', { name: 'Select Kid A' }).click()

		screen.getByRole('button', { name: 'Select Amnesiac' }).click()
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

it('leaves "Select" out of the menu while the user selects', async () => {
	setup()

	select('Kid A')

	fireEvent.click(screen.getByRole('button', { name: 'More' }))

	const rows = () =>
		[...document.querySelectorAll('[role="menuitem"]')].map(({ textContent }) => textContent)

	await waitFor(() => expect(rows()).toEqual(['Select all (3)']))
})

it('opens the record with a tap of a finger on the circle that does not show yet', () => {
	setupCovers()

	const tap = Object.assign(new MouseEvent('click', { bubbles: true, cancelable: true }), {
		pointerType: 'touch',
	})

	fireEvent(screen.getByRole('button', { name: 'Select Kid A' }), tap)

	expect(bar()).toBeNull()

	expect(window.location.search).toBe('?record=r2')
})

it('does not lift the link of a cover with a long press', () => {
	setupCovers()

	expect(screen.getByRole('link', { name: /Kid A/ })).toHaveAttribute('draggable', 'false')
})

it('gives the tap of a finger on the circle to the cover until the user selects', () => {
	setupCovers()

	const circle = screen.getByRole('button', { name: 'Select Kid A' })

	expect(circle).toHaveClass('pointer-coarse:pointer-events-none')

	fireEvent.click(circle)

	expect(circle).not.toHaveClass('pointer-coarse:pointer-events-none')
})

it('does not select with a long press on a header', () => {
	vi.useFakeTimers()

	setup()

	const header = screen.getByRole('columnheader', { name: /Title/ })

	const reached = vi.fn()

	header.addEventListener('contextmenu', reached)

	fireEvent.pointerDown(header, { pointerType: 'touch', isPrimary: true })

	act(() => vi.advanceTimersByTime(600))

	expect(bar()).toBeNull()

	// The Grid opens the menu of the header with this event.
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

it('has no viewer on the covers of the rows while the user selects', async () => {
	setup()

	const viewer = { name: 'Cover of Kid A' }

	const cover = await screen.findByRole('button', viewer)

	fireEvent.load(cover.querySelector('img') as HTMLImageElement)

	select('Amnesiac')

	expect(screen.queryByRole('button', viewer)).not.toBeInTheDocument()

	press('Done')

	expect(await screen.findByRole('button', viewer)).toBeInTheDocument()
})

it('selects a cover with its circle, and tells the state', () => {
	setupCovers()

	const circle = screen.getByRole('button', { name: 'Select Kid A' })

	expect(circle).toHaveAttribute('aria-pressed', 'false')

	fireEvent.click(circle)

	expect(circle).toHaveAttribute('aria-pressed', 'true')

	expect(bar()).toHaveAccessibleName('1 record selected')

	expect(window.location.search).toBe('')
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

	await waitFor(() => expect(screen.queryByRole('gridcell', { name: 'Kid A' })).toBeNull())

	expect(bar()).toHaveAccessibleName('1 record selected')

	expect(checkbox('Select Amnesiac')).toBeChecked()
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

	expect(screen.queryByRole('gridcell', { name: 'Kid A' })).not.toBeInTheDocument()

	expect(screen.getByRole('gridcell', { name: 'Amnesiac' })).toBeInTheDocument()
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
