// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders, removeFolder, renameFolder } from '../../api/folders-api'
import { fetchRecords, moveRecords } from '../../api/records-api'
import { Collection } from '../../components/collection'
import { FolderActionsProvider } from '../../components/folder-actions'
// The first record that opens starts the first load of the drawer. A cold load is slow, so the
// file loads the drawer at collection (CONVENTIONS §10.14).
import '../../components/album-viewer'
import { RecordFinderProvider } from '../../components/record-finder'
import { VinylHeader } from '../../components/vinyl-header'
import type { VinylFolder } from '../../types'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	moveRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({
	createFolder: vi.fn(),
	fetchFolders: vi.fn(),
	removeFolder: vi.fn(),
	renameFolder: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({ fetchRelease: vi.fn(() => new Promise(() => {})) }))

vi.mock('next/navigation', () => import('../next-address'))

const inRainbows = makeRecord({ id: 'r1', title: 'In Rainbows', folderId: 'office' })

const pastelBlues = makeRecord({
	id: 'r2',
	title: 'Pastel Blues',
	createdAt: '2026-12-26T20:00:00.000Z',
})

const records = [
	inRainbows,
	pastelBlues,
	makeRecord({ id: 'r3', title: 'Rumours', createdAt: '2026-12-25T20:00:00.000Z' }),
]

const attic: VinylFolder = { id: 'attic', name: 'Attic' }

beforeEach(() => {
	for (const call of [createFolder, moveRecords, removeFolder, renameFolder]) {
		vi.mocked(call).mockReset()
	}

	vi.mocked(createFolder).mockResolvedValue(attic)

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockReset().mockResolvedValue(records)
})

const user = { id: 'u1', email: 'ann@example.com', name: null } as User

/** The header and the collection of the page, at an address. */
function setup(address = '/', folders = FOLDERS) {
	window.history.replaceState(null, '', address)

	render(
		<AppProviders>
			<FolderActionsProvider>
				<RecordFinderProvider>
					<VinylHeader user={user} />
					<Collection records={seed(records)} folders={seed(folders)} />
				</RecordFinderProvider>
			</FolderActionsProvider>
		</AppProviders>,
	)
}

// jsdom finishes an animation on a frame. Drive only those frames in cases
// that wait for an exit. The queries and the Undo deadline keep real time.
function setupWithFrames(address = '/') {
	vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })

	setup(address)
}

async function waitForExit(check: () => void) {
	await waitFor(async () => {
		await act(async () => {
			vi.runAllTimers()
		})

		check()
	})
}

const openMenu = () => document.querySelector('[role="menu"]')

const waitForMenuExit = () => waitForExit(() => expect(openMenu()).toBeNull())

/** The titles on the page. */
const titles = () =>
	screen
		.queryAllByRole('link', { name: /Radiohead$/ })
		.map((link) => link.textContent.replace('Radiohead', ''))

const heading = () => screen.getByRole('heading', { level: 1, hidden: true })

/** The last step of the page title, which opens the menu of the folders. */
const titleButton = () =>
	within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('button')

/** Opens the menu of the page title, once the last menu is gone. */
async function openTitle() {
	if (openMenu()) await waitForMenuExit()

	fireEvent.click(titleButton())
}

/**
 * The rows of the open menu. jsdom gives the menu no size, so the menu hides, and
 * a hidden row has no name. The rows go by their text.
 */
const rows = () => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')]

/** The row of the open menu that starts with `text`. */
const findRow = (text: string) =>
	waitFor(() => {
		const row = rows().find(({ textContent }) => textContent.startsWith(text))

		expect(row).toBeDefined()

		return row as HTMLElement
	})

/** Presses an item of the menu of the page title. */
async function pressTitle(text: string) {
	await openTitle()

	fireEvent.click(await findRow(text))
}

/** Opens a submenu of the menu of the open record, and presses an item of it. */
async function moveRecord(text: string) {
	const actions = await screen.findByRole('button', { name: 'Record actions' })

	expect(actions).toHaveAttribute('data-variant', 'flush')

	fireEvent.click(actions)

	fireEvent.click(await findRow('Move to folder'))

	fireEvent.click(await findRow(text))
}

/** Writes a name in the open dialog, and sends it. */
async function sendName(dialog: string, name: string, button: string) {
	const form = within(await screen.findByRole('dialog', { name: dialog }))

	fireEvent.change(form.getByRole('textbox', { name: 'Name' }), { target: { value: name } })

	fireEvent.click(form.getByRole('button', { name: button }))
}

/** Presses an action of a folder in the open list. */
async function manage(folder: string, action: string) {
	const list = within(await screen.findByRole('dialog', { name: 'Manage folders' }))

	fireEvent.click(list.getByRole('button', { name: `Actions for ${folder}` }))

	fireEvent.click(await findRow(action))
}

it('shows the records of the folder that the title picks, and leads back', async () => {
	setupWithFrames()

	const button = titleButton()

	await pressTitle('Office')

	// The menu gives the focus back to its button, so the button must stay on the page.
	expect(button).toBeInTheDocument()

	expect(window.location.search).toBe('?folder=office')

	expect(heading()).toHaveTextContent('Office')

	expect(titles()).toEqual(['In Rainbows'])

	expect(button).toHaveTextContent('Office (1)')

	await pressTitle('No folder')

	expect(heading()).toHaveTextContent('No folder')

	expect(titles()).toEqual(['Pastel Blues', 'Rumours'])

	await pressTitle('Collection')

	expect(window.location.search).toBe('')

	expect(titles()).toHaveLength(3)
})

it('marks the present folder, and counts the records of each', async () => {
	setup('/?folder=office')

	await openTitle()

	await findRow('Office')

	expect(rows().map((row) => [row.textContent, row.getAttribute('aria-checked')])).toEqual([
		['Collection (3)', 'false'],
		['Living room (0)', 'false'],
		['Office (1)', 'true'],
		['No folder (2)', 'false'],
		['New folder', null],
		['Manage folders', null],
	])
})

it.each([
	{ name: 'Collection', address: '/' },
	{ name: 'Office', address: '/?folder=office' },
	{ name: 'No folder', address: '/?folder=none' },
])('gives the title $name the icon of its row in the menu', async ({ name, address }) => {
	setup(address)

	const icon = titleButton().querySelector('svg')?.outerHTML

	await openTitle()

	expect((await findRow(name)).querySelector('svg')?.outerHTML).toBe(icon)
})

it('offers only a new folder to a user with none', async () => {
	setup('/', [])

	await openTitle()

	await findRow('New folder')

	expect(rows().map(({ textContent }) => textContent)).toEqual(['Collection (3)', 'New folder'])
})

it('names a new folder, and opens it', async () => {
	setup()

	await pressTitle('New folder')

	await sendName('New folder', ' Attic ', 'Create')

	await waitFor(() => expect(heading()).toHaveTextContent('Attic'))

	expect(createFolder).toHaveBeenCalledExactlyOnceWith('Attic')

	expect(window.location.search).toBe('?folder=attic')

	expect(screen.getByText('This folder is empty.')).toBeInTheDocument()

	// The bar stays, so the page does not jump. There is nothing to filter.
	expect(screen.getByRole('tab', { name: 'Grid' })).toBeInTheDocument()

	expect(screen.getByRole('button', { name: 'Filter' })).toBeDisabled()

	const button = screen.getByRole('button', { name: 'Show all' })

	fireEvent.click(button)

	expect(titles()).toHaveLength(3)

	// The button is gone, and the focus is on the page.
	expect(document.activeElement).toContainElement(screen.getAllByRole('link')[1] as HTMLElement)
})

it.each(['/?folder=living', '/?folder=office&genre=jazz', '/account?folder=office'])(
	'keeps %s when the new folder is ready',
	async (next) => {
		let finish: (folder: VinylFolder) => void = () => {}

		vi.mocked(createFolder).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = resolve
				}),
		)

		setupWithFrames('/?folder=office')

		await pressTitle('New folder')

		const dialog = await screen.findByRole('dialog', { name: 'New folder' })

		await sendName('New folder', 'Attic', 'Create')

		await waitFor(() => expect(createFolder).toHaveBeenCalledExactlyOnceWith('Attic'))

		act(() => window.history.pushState(null, '', next))

		const steps = window.history.length

		finish(attic)

		await waitForExit(() => expect(dialog.isConnected).toBe(false))

		expect(window.location.pathname + window.location.search).toBe(next)

		expect(window.history.length).toBe(steps)

		await openTitle()

		expect(await findRow('Attic')).toBeInTheDocument()
	},
)

it('keeps the filter of an empty folder within reach while a filter is on', () => {
	setup('/?folder=empty&genre=jazz', [...FOLDERS, { id: 'empty', name: 'Empty' }])

	expect(screen.getByRole('button', { name: 'Filter, on' })).toBeEnabled()
})

it('closes the dialog of a new folder with the x', async () => {
	setupWithFrames()

	await pressTitle('New folder')

	const dialog = await screen.findByRole('dialog', { name: 'New folder' })

	fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

	await waitForExit(() => expect(screen.queryByRole('dialog', { name: 'New folder' })).toBeNull())
})

it('keeps the dialog open with the error of a folder that Discogs refuses', async () => {
	vi.mocked(createFolder).mockRejectedValue(new Error('You have the most folders.'))

	setup()

	await pressTitle('New folder')

	await sendName('New folder', ' ', 'Create')

	expect(await screen.findByText('Fill in this field.')).toBeInTheDocument()

	expect(createFolder).not.toHaveBeenCalled()

	await sendName('New folder', 'Attic', 'Create')

	expect(await screen.findByText('You have the most folders.')).toBeInTheDocument()

	expect(window.location.search).toBe('')
})

it('renames a folder', async () => {
	vi.mocked(renameFolder).mockResolvedValue()

	setup('/?folder=office')

	await pressTitle('Manage folders')

	await manage('Office', 'Rename folder')

	await sendName('Rename folder', 'Study', 'Save')

	await waitFor(() => expect(heading()).toHaveTextContent('Study'))

	expect(renameFolder).toHaveBeenCalledExactlyOnceWith({ id: 'office', name: 'Study' })
})

it('deletes a folder, keeps its records, and takes the deletion back', async () => {
	setupWithFrames('/?folder=office')

	await pressTitle('Manage folders')

	await manage('Office', 'Delete folder')

	expect(await screen.findByText('Office deleted')).toBeInTheDocument()

	expect(screen.getByText('Its record is still in your collection.')).toBeInTheDocument()

	expect(removeFolder).toHaveBeenCalledExactlyOnceWith('office')

	// Discogs refuses to remove a folder with a record.
	expect(moveRecords).toHaveBeenCalledExactlyOnceWith([inRainbows], null)

	expect(vi.mocked(moveRecords).mock.invocationCallOrder[0]).toBeLessThan(
		vi.mocked(removeFolder).mock.invocationCallOrder[0] ?? 0,
	)

	// The open folder is gone, so the page shows each record.
	expect(window.location.search).toBe('')

	fireEvent.click(screen.getByRole('button', { name: 'Undo', hidden: true }))

	await waitFor(() =>
		expect(moveRecords).toHaveBeenLastCalledWith([{ ...inRainbows, folderId: undefined }], 'attic'),
	)

	expect(createFolder).toHaveBeenCalledExactlyOnceWith('Office')

	await waitForExit(() => expect(screen.queryByText('Office deleted')).not.toBeInTheDocument())
})

it.each([
	['/?folder=office', '/?folder=living', '?folder=living'],
	['/', '/?folder=office', ''],
	['/?folder=office', '/?artist=nina&folder=office', '?artist=nina&folder=office'],
	['/?folder=office', '/account?folder=office', '?folder=office'],
])('uses the page at the end of a deletion from %s to %s', async (start, next, search) => {
	let finish: () => void = () => {}

	vi.mocked(removeFolder).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = resolve
			}),
	)

	setup(start)

	await pressTitle('Manage folders')

	await manage('Office', 'Delete folder')

	await waitFor(() => expect(removeFolder).toHaveBeenCalledExactlyOnceWith('office'))

	act(() => window.history.pushState(null, '', next))

	finish()

	expect(await screen.findByText('Office deleted')).toBeInTheDocument()

	expect(window.location.search).toBe(search)
})

it('keeps Undo after a failure, for a second try', async () => {
	vi.mocked(createFolder).mockRejectedValueOnce(new Error('No connection.'))

	setup()

	await pressTitle('Manage folders')

	await manage('Office', 'Delete folder')

	fireEvent.click(await screen.findByRole('button', { name: 'Undo', hidden: true }))

	expect(await screen.findByText('No connection.')).toBeInTheDocument()

	const undo = screen.getByRole('button', { name: 'Undo', hidden: true })

	await waitFor(() => expect(undo).not.toHaveAttribute('aria-disabled'))

	fireEvent.click(undo)

	// A second press while the request runs does nothing.
	fireEvent.click(undo)

	await waitFor(() => expect(moveRecords).toHaveBeenCalledTimes(2))

	// The first try, and one more.
	expect(createFolder).toHaveBeenCalledTimes(2)
})

it('tells no success of a move that Discogs refuses', async () => {
	vi.mocked(moveRecords).mockRejectedValue(new Error('Not moved.'))

	setup('/?folder=office&record=r1')

	await moveRecord('Living room')

	expect(await screen.findByText('Not moved.')).toBeInTheDocument()

	expect(screen.queryByText('Moved to Living room')).not.toBeInTheDocument()
})

it('keeps the page of a folder that Discogs does not delete', async () => {
	vi.mocked(removeFolder).mockRejectedValue(new Error('Not deleted.'))

	setup('/?folder=office')

	await pressTitle('Manage folders')

	await manage('Office', 'Delete folder')

	expect(await screen.findByText('Not deleted.')).toBeInTheDocument()

	expect(screen.queryByText('Office deleted')).not.toBeInTheDocument()

	expect(window.location.search).toBe('?folder=office')
})

it('puts the menu of a folder in line with the close icon', async () => {
	setup()

	await pressTitle('Manage folders')

	const list = within(await screen.findByRole('dialog', { name: 'Manage folders' }))

	const menu = list.getByRole('button', { name: 'Actions for Office' })

	expect(menu).toHaveAttribute('data-variant', 'flush')

	expect(menu.closest('li')).toHaveClass('pe-0')
})

it('makes no folder while the page still loads', async () => {
	window.history.replaceState(null, '', '/')

	render(
		<AppProviders>
			<FolderActionsProvider>
				<RecordFinderProvider>
					<VinylHeader user={user} />
				</RecordFinderProvider>
			</FolderActionsProvider>
		</AppProviders>,
	)

	await pressTitle('New folder')

	const form = within(await screen.findByRole('dialog', { name: 'New folder' }))

	expect(form.getByRole('button', { name: 'Create' })).toBeDisabled()
})

it('moves a record, and takes the move back', async () => {
	setup('/?folder=office&record=r1')

	await moveRecord('Living room')

	expect(await screen.findByText('Moved to Living room')).toBeInTheDocument()

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith([inRainbows], 'living')

	fireEvent.click(screen.getByRole('button', { name: 'Undo', hidden: true }))

	await waitFor(() =>
		expect(moveRecords).toHaveBeenLastCalledWith([{ ...inRainbows, folderId: 'living' }], 'office'),
	)
})

it('keeps the Undo of each move', async () => {
	setupWithFrames('/?record=r1')

	await moveRecord('Living room')

	expect(await screen.findByText('Moved to Living room')).toBeInTheDocument()

	await waitForMenuExit()

	await moveRecord('No folder')

	expect(await screen.findByText('Taken out of its folder')).toBeInTheDocument()

	expect(screen.getByText('Moved to Living room')).toBeInTheDocument()
})

it('takes a record out of its folder', async () => {
	setup('/?record=r1')

	await moveRecord('No folder')

	expect(await screen.findByText('Taken out of its folder')).toBeInTheDocument()

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith([inRainbows], null)
})

it('moves a record into a new folder, and stays on the page', async () => {
	setup('/?record=r2')

	await moveRecord('New folder')

	await sendName('New folder', 'Attic', 'Create')

	expect(await screen.findByText('Moved to Attic')).toBeInTheDocument()

	expect(createFolder).toHaveBeenCalledExactlyOnceWith('Attic')

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith([pastelBlues], 'attic')

	expect(window.location.search).toBe('?record=r2')
})

it('leads from a record to the others of its folder', async () => {
	setup('/?record=r1')

	const drawer = within(await screen.findByRole('dialog', { name: 'In Rainbows' }))

	fireEvent.click(drawer.getByRole('button', { name: 'Record details' }))
	const link = drawer.getByRole('link', { name: 'Office' })

	expect(link).toHaveAttribute('href', '/?folder=office')

	fireEvent.click(link)

	expect(window.location.search).toBe('?folder=office')
})
