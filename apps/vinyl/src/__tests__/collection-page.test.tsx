// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { Session } from 'auth'
import { getSession, requireGateway, requireSession } from 'auth'
import { renderToReadableStream } from 'react-dom/server.edge'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Page, { generateMetadata } from '../../app/collection/[id]/page'
import type { VinylRecord } from '../types'
import { SETTINGS_COOKIE } from '../utilities/collection-settings'
import { FOLDERS, makeRecord } from './fixtures'

vi.mock('auth', () => ({
	getSession: vi.fn(),
	requireSession: vi.fn(),
	requireGateway: vi.fn(),
	GatewayError: Error,
}))

vi.mock('@/server/mimir', () => ({ mimir: {} }))

const missing = vi.hoisted(() => new Error('not found'))

/** The address of the request, after its path. */
const address = vi.hoisted(() => ({ search: '' }))

/** The collection of the user `ann`. */
const ID = vi.hoisted(() => 'cd061329-348f-46f7-b6c1-7460a88e5edb')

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

/** What the collection at the address has, and whether its owner shares it. */
type Stored = { records?: VinylRecord[]; isPublic?: boolean }

/** Answers the reads of the page for `reader`, as the gateway does. */
function answer(reader: Reader, { records = [makeRecord()], isPublic = true }: Stored = {}) {
	const session = reader === 'a guest' ? undefined : ann

	vi.mocked(getSession).mockResolvedValue(session)

	vi.mocked(requireSession).mockImplementation(async (returnTo) => {
		if (session) return session

		throw new Error(`redirect to /login for ${returnTo}`)
	})

	const own: Record<string, unknown> = {
		'/api/vinyl/collection': { id: reader === 'the owner' ? ID : 'other', isPublic },
		'/api/vinyl': reader === 'the owner' ? records : [],
		'/api/vinyl/folders': reader === 'the owner' ? FOLDERS : [],
	}

	const shared: Record<string, unknown> = {
		'/api/vinyl/collections/{id}/records': records,
		'/api/vinyl/collections/{id}/folders': FOLDERS,
	}

	vi.mocked(requireGateway).mockImplementation(async (path) => {
		if (path in shared) return isPublic ? shared[path] : undefined

		if (session === undefined) throw new Error('401')

		return own[path]
	})
}

const open = (query = {}) =>
	Page({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve(query) })

const page = async () => (
	<QueryClientProvider client={new QueryClient()}>
		<UIProvider>{await open()}</UIProvider>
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
		answer('the owner', { isPublic: false })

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

	it('reads the records of the user, and not those that others see', async () => {
		answer('the owner')

		await open()

		expect(vi.mocked(requireGateway).mock.calls.map(([path]) => path)).toEqual([
			'/api/vinyl/collection',
			'/api/vinyl',
			'/api/vinyl/folders',
		])
	})

	it('starts the reads before the session answers', async () => {
		answer('the owner')

		vi.mocked(getSession).mockReturnValue(new Promise(() => {}))

		void open()

		await vi.waitFor(() => expect(requireGateway).toHaveBeenCalledTimes(3))
	})

	it('renders the records with the header, and has no loader', async () => {
		answer('the owner')

		const markup = await renderOnServer()

		expect(markup.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		// Content that streams in after the shell is in a hidden box, which a query by role leaves out.
		expect(markup.getByRole('link', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(markup.queryByText('Loading your records')).not.toBeInTheDocument()
	})

	it('renders the view of the cookie on the server', async () => {
		answer('the owner')

		requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"grid"}' })

		const markup = await renderOnServer()

		expect(markup.getByRole('grid', { name: 'Records' })).toBeInTheDocument()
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

describe('for each other reader', () => {
	it.each<Reader>(['another user', 'a guest'])('only shows the records to %s', async (reader) => {
		answer(reader)

		render(await page())

		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Record collection')

		expect(screen.getByRole('link', { name: /In Rainbows/ })).toHaveAttribute(
			'href',
			`/collection/${ID}?record=r1`,
		)

		expect(screen.queryByRole('button', { name: 'More' })).toBeNull()

		expect(screen.queryAllByRole('link', { name: 'Sign in' })).toHaveLength(
			reader === 'a guest' ? 1 : 0,
		)
	})

	it('tells another user that a private collection is not there', async () => {
		answer('another user', { isPublic: false })

		await expect(open()).rejects.toBe(missing)
	})

	it('sends a guest to the sign-in for a private collection, and back to the same address', async () => {
		answer('a guest', { isPublic: false })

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
	['another user', 'Record collection'],
	['a guest', 'Record collection'],
])('has the tab title for %s, and stays out of the search engines', async (reader, title) => {
	answer(reader)

	expect(await generateMetadata({ params: Promise.resolve({ id: ID }) })).toMatchObject({
		title,
		robots: { index: false },
	})
})
