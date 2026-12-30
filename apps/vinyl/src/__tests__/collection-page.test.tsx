// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Session } from 'auth'
import { getSession, requireSession } from 'auth'
import { renderToReadableStream } from 'react-dom/server.edge'
import { seed } from 'shared/queries'
import { AppearanceProvider } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Page, { generateMetadata } from '../../app/collection/[id]/page'
import { readOwnCollection, readSharedCollection } from '../server/collection'
import type { VinylRecord } from '../types'
import { SETTINGS_COOKIE } from '../utilities/collection-settings'
import { COVERS_COOKIE } from '../utilities/covers-cookie'
import { FOLDERS, makeCover, makeRecord } from './fixtures'

vi.mock('auth', () => ({
	getSession: vi.fn(),
	requireSession: vi.fn(),
}))

vi.mock('@/server/collection', () => ({
	readOwnCollection: vi.fn(),
	readSharedCollection: vi.fn(),
}))

const missing = vi.hoisted(() => new Error('not found'))

/** The address of the request, after its path. */
const address = vi.hoisted(() => ({ search: '' }))

/** The collection of the user `ann`. */
const ID = vi.hoisted(() => 'ann')

vi.mock('next/navigation', () => ({
	usePathname: () => `/collection/${ID}`,
	useSearchParams: () => new URLSearchParams(address.search),
	notFound: () => {
		throw missing
	},
}))

/** The cookies of the request, by name. */
const requestCookies = vi.hoisted(() => new Map<string, { value: string }>())

vi.mock('next/headers', () => ({ cookies: async () => requestCookies }))

const ann = {
	user: { id: 'u1', email: 'ann@example.com', name: null, is_verified: true },
} as Session

/** Who asks for the page. */
type Reader = 'the owner' | 'another user' | 'a guest'

/** What the collection at the address has, or that no collection is there. */
type Stored = { records?: VinylRecord[]; exists?: boolean }

/** Answers the reads of the page for `reader`, as the server does. */
function answer(reader: Reader, { records = [makeRecord()], exists = true }: Stored = {}) {
	const session = reader === 'a guest' ? undefined : ann

	vi.mocked(getSession).mockResolvedValue(session)

	vi.mocked(requireSession).mockImplementation(async (returnTo) => {
		if (session) return session

		throw new Error(`redirect to /login for ${returnTo}`)
	})

	const lists = { records, folders: FOLDERS }

	vi.mocked(readOwnCollection).mockResolvedValue(
		reader === 'the owner'
			? { records: seed(records), folders: seed(FOLDERS), user: ann.user }
			: undefined,
	)

	vi.mocked(readSharedCollection).mockResolvedValue(exists ? lists : undefined)
}

const open = (query = {}) =>
	Page({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve(query) })

/** The page in the providers of the root layout, because its settings read the appearance when they load. */
const page = async (client = new QueryClient()) => (
	<QueryClientProvider client={client}>
		<AppearanceProvider>
			<UIProvider>{await open()}</UIProvider>
		</AppearanceProvider>
	</QueryClientProvider>
)

/** Renders the page on the server, and gives its document. */
async function renderOnServer() {
	const stream = await renderToReadableStream(await page())

	document.body.innerHTML = await new Response(stream).text()

	return within(document.body)
}

beforeEach(() => {
	requestCookies.clear()

	address.search = ''

	// The tests of the server markup write the document themselves, and the tests run in any order.
	document.body.replaceChildren()
})

describe('for its owner', () => {
	it('shows the whole app, at the address of the collection', async () => {
		answer('the owner')

		render(await page())

		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		for (const name of ['More', 'Settings', 'Account']) {
			expect(screen.getByRole('button', { name })).toBeInTheDocument()
		}

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			`/collection/${ID}?record=r1`,
		)
	})

	it('shares the address of the page', async () => {
		const writeText = vi.fn(async (_text: string) => {})

		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

		answer('the owner')

		render(await page())

		fireEvent.click(screen.getByRole('button', { name: 'More' }))

		// In jsdom, the open menu hides itself, so its row has no name.
		fireEvent.click(await screen.findByText('Share'))

		await waitFor(() =>
			expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/collection/${ID}`),
		)
	})

	it('renders the records with the header, and has no loader', async () => {
		answer('the owner')

		const markup = await renderOnServer()

		expect(markup.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		// Content that streams in after the shell is in a hidden box, which a query by role leaves out.
		expect(markup.getByRole('link', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(markup.queryByText('Loading your records')).not.toBeInTheDocument()
	})

	it('reads the lists again in the browser when those of the server are not new', async () => {
		answer('the owner')

		const own = await readOwnCollection(ID)

		if (own === undefined) throw new Error('The owner has a collection.')

		const added = makeRecord({ id: 'r2', title: 'Kid A' })

		const request = vi.fn(async (url: string) =>
			Response.json(url.endsWith('/records') ? [added] : FOLDERS),
		)

		vi.stubGlobal('fetch', request)

		vi.mocked(readOwnCollection).mockResolvedValue({
			...own,
			records: { ...own.records, readAt: Date.now() - 60_000 },
		})

		const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })

		render(await page(client))

		expect(await screen.findByRole('link', { name: /Kid A/ })).toBeInTheDocument()

		// The folders are new, so they need no read.
		expect(request).toHaveBeenCalledOnce()
	})

	it('renders the view of the cookie on the server', async () => {
		answer('the owner')

		requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"list"}' })

		const markup = await renderOnServer()

		const grid = markup.getByRole('grid', { name: 'Records' })

		// The page is as high as the screen, so the rows scroll under the headers.
		expect(
			grid.closest('[data-view="list"]')?.closest('.has-data-\\[view\\=list\\]\\:h-dvh'),
		).not.toBeNull()
	})

	it('loads the covers that the reader last had in view before the others', async () => {
		answer('the owner', {
			records: Array.from({ length: 12 }, (_, index) =>
				makeRecord({ id: `r${index}`, cover: makeCover(`c${index}`) }),
			),
		})

		requestCookies.set(COVERS_COOKIE, { value: '8-9' })

		await renderOnServer()

		const pictures = [...document.querySelectorAll('a img')]

		const early = pictures.flatMap((picture, index) =>
			picture.getAttribute('loading') === 'eager' ? [index] : [],
		)

		expect(early).toEqual([8, 9])
	})

	it('renders the drawer of the record that the address opens on the server', async () => {
		const record = makeRecord({
			country: 'US',
			label: 'TBD Records',
			catalogNumber: 'TBD0001',
			format: '12-inch',
			releasedOn: '2008-01-01',
			rating: 4,
		})

		answer('the owner', { records: [record] })

		address.search = 'record=r1'

		const markup = await renderOnServer()

		const dialog = markup.getByRole('dialog')

		// The browser parses the drawer before the records, so its first paint has the drawer.
		expect(
			dialog.compareDocumentPosition(markup.getByRole('tablist', { name: 'View' })) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()

		const drawer = within(dialog)

		expect(drawer.getByRole('heading', { name: 'In Rainbows' })).toBeInTheDocument()

		// The server does not know the screen, so it renders the facts for each, and the CSS shows one.
		const [wide, phone, ...others] = drawer.getAllByText('Country')

		expect(wide?.closest('.max-md\\:hidden')).not.toBeNull()

		expect(phone?.closest('.md\\:hidden')).not.toBeNull()

		expect(others).toEqual([])
	})
})

it.each<Reader>(['the owner', 'a guest'])(
	'has the button of the credit of Discogs for %s',
	async (reader) => {
		answer(reader)

		const markup = await renderOnServer()

		expect(markup.getByRole('button', { name: 'Data provided by Discogs.' })).toBeInTheDocument()
	},
)

describe('for each other reader', () => {
	it.each<Reader>(['another user', 'a guest'])('only shows the records to %s', async (reader) => {
		answer(reader)

		render(await page())

		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			`/collection/${ID}?record=r1`,
		)

		expect(screen.queryByRole('button', { name: 'More' })).toBeNull()

		expect(screen.queryAllByRole('link', { name: 'Sign in' })).toHaveLength(
			reader === 'a guest' ? 1 : 0,
		)
	})

	it('tells another user that no collection is there', async () => {
		answer('another user', { exists: false })

		await expect(open()).rejects.toBe(missing)
	})

	it('sends a guest to the sign-in where no collection is, and back to the same address', async () => {
		answer('a guest', { exists: false })

		await expect(open({ genre: ['jazz', 'rock'], record: 'r1' })).rejects.toThrow(
			`redirect to /login for /collection/${ID}?genre=jazz&genre=rock&record=r1`,
		)

		await expect(open()).rejects.toThrow(`redirect to /login for /collection/${ID}`)
	})
})

describe.each<Reader>(['the owner', 'a guest'])('the title for %s', (reader) => {
	it.each([
		['folder=office', 'Office'],
		['artist=radiohead', 'Radiohead'],
	])('names what %s shows, on the server', async (search, name) => {
		answer(reader)

		address.search = search

		const markup = await renderOnServer()

		expect(markup.getByRole('heading', { level: 1 })).toHaveTextContent(name)
	})
})

it.each<[Reader, unknown]>([
	['the owner', { absolute: 'Vinyl' }],
	['another user', 'Collection'],
	['a guest', 'Collection'],
])('has the tab title for %s, and stays out of the search engines', async (reader, title) => {
	answer(reader)

	expect(await generateMetadata({ params: Promise.resolve({ id: ID }) })).toMatchObject({
		title,
		robots: { index: false },
	})
})
