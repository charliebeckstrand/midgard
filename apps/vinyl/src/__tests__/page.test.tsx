// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { within } from '@testing-library/react'
import type { Session } from 'auth'
import { requireGateway, requireSession } from 'auth'
import { renderToReadableStream } from 'react-dom/server.edge'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Page from '../../app/page'
import type { VinylRecord } from '../types'
import { SETTINGS_COOKIE } from '../utilities/collection-settings'
import { FOLDERS, makeRecord } from './fixtures'

vi.mock('auth', () => ({ requireSession: vi.fn(), requireGateway: vi.fn() }))

vi.mock('@/server/mimir', () => ({ mimir: {} }))

/** The search params of the request. */
const address = vi.hoisted(() => ({ search: '' }))

vi.mock('next/navigation', () => ({
	useSearchParams: () => new URLSearchParams(address.search),
}))

/** The cookies of the request, by name. */
const requestCookies = vi.hoisted(() => new Map<string, { value: string }>())

vi.mock('next/headers', () => ({ cookies: async () => requestCookies }))

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true }

beforeEach(() => {
	requestCookies.clear()

	address.search = ''

	vi.mocked(requireSession)
		.mockReset()
		.mockResolvedValue({ user } as Session)

	vi.mocked(requireGateway).mockReset().mockResolvedValue([])
})

/** Gives `records` as the answer of the read of the records, the folders of the fixtures, and a private collection. */
function answerRecords(records: VinylRecord[]) {
	vi.mocked(requireGateway).mockImplementation(async (path) => {
		if (path === '/api/vinyl') return records

		return path === '/api/vinyl/collection' ? { id: 'c1', isPublic: false } : FOLDERS
	})
}

/** Renders the page on the server, and gives its document. */
async function renderPage() {
	const stream = await renderToReadableStream(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>{await Page()}</UIProvider>
		</QueryClientProvider>,
	)

	document.body.innerHTML = await new Response(stream).text()

	return within(document.body)
}

describe('Page', () => {
	it('renders the records with the header, and has no loader', async () => {
		answerRecords([makeRecord()])

		const page = await renderPage()

		expect(page.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')

		expect(page.getByRole('button', { name: 'Settings' })).toBeInTheDocument()

		expect(page.getByRole('button', { name: 'Account' })).toBeInTheDocument()

		// Content that streams in after the shell is in a hidden box, which a query by role leaves out.
		expect(page.getByRole('link', { name: /In Rainbows/ })).toBeInTheDocument()

		expect(page.queryByText('Loading your records')).not.toBeInTheDocument()
	})

	it('renders the view of the cookie on the server', async () => {
		answerRecords([makeRecord()])

		requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"grid"}' })

		const page = await renderPage()

		expect(page.getByRole('grid', { name: 'Records' })).toBeInTheDocument()
	})

	it('renders the name of the folder in the title on the server', async () => {
		answerRecords([makeRecord()])

		address.search = 'folder=office'

		const page = await renderPage()

		expect(page.getByRole('heading', { level: 1 })).toHaveTextContent('Office')
	})

	it('renders the name of the artist in the title on the server', async () => {
		answerRecords([makeRecord()])

		address.search = 'artist=radiohead'

		const page = await renderPage()

		expect(page.getByRole('heading', { level: 1 })).toHaveTextContent('Radiohead')
	})

	it('renders the drawer of the record that the address opens on the server', async () => {
		answerRecords([
			makeRecord({
				country: 'US',
				label: 'TBD Records',
				catalogNumber: 'TBD0001',
				format: '12-inch',
				releasedOn: '2008-01-01',
				rating: 4,
			}),
		])

		address.search = 'record=r1'

		const page = await renderPage()

		const dialog = page.getByRole('dialog')

		// The browser parses the drawer before the records, so its first paint has the drawer.
		expect(
			dialog.compareDocumentPosition(page.getByRole('tablist', { name: 'View' })) &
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

	it('starts the reads before the session answers', () => {
		vi.mocked(requireSession).mockReturnValue(new Promise(() => {}))

		void Page()

		expect(vi.mocked(requireGateway).mock.calls.map(([path]) => path)).toEqual([
			'/api/vinyl',
			'/api/vinyl/folders',
			'/api/vinyl/collection',
		])
	})

	it('sends a guest to the sign-in, and not to the error of the refused read', async () => {
		const redirect = new Error('redirect to /login')

		vi.mocked(requireGateway).mockRejectedValue(new Error('401'))

		vi.mocked(requireSession).mockImplementation(async () => {
			// The read is refused first.
			await new Promise((wake) => setTimeout(wake))

			throw redirect
		})

		await expect(Page()).rejects.toBe(redirect)
	})
})
