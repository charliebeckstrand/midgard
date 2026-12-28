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
import { makeRecord } from './fixtures'

vi.mock('auth', () => ({ requireSession: vi.fn(), requireGateway: vi.fn() }))

vi.mock('@/server/mimir', () => ({ mimir: {} }))

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

/** The cookies of the request, by name. */
const requestCookies = vi.hoisted(() => new Map<string, { value: string }>())

vi.mock('next/headers', () => ({ cookies: async () => requestCookies }))

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true }

beforeEach(() => {
	requestCookies.clear()

	vi.mocked(requireSession)
		.mockReset()
		.mockResolvedValue({ user } as Session)

	vi.mocked(requireGateway).mockReset().mockResolvedValue([])
})

/** Gives `records` as the answer of the read of the records, no folder, and a private collection. */
function answerRecords(records: VinylRecord[] | Promise<VinylRecord[]>) {
	vi.mocked(requireGateway).mockImplementation(async (path) => {
		if (path === '/api/vinyl') return records

		return path === '/api/vinyl/collection' ? { id: 'c1', isPublic: false } : []
	})
}

/** Renders the page as the server streams it, and gives the markup up to a text. */
async function stream() {
	const parts = await renderToReadableStream(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>{await Page()}</UIProvider>
		</QueryClientProvider>,
	)

	const reader = parts.pipeThrough(new TextDecoderStream()).getReader()

	let html = ''

	return async (text: string) => {
		while (!html.includes(text)) {
			const { value, done } = await reader.read()

			if (done) break

			html += value
		}

		document.body.innerHTML = html

		return within(document.body)
	}
}

describe('Page', () => {
	it('shows the header with the menus of the user while the records load', async () => {
		let answer: (records: VinylRecord[]) => void = () => {}

		answerRecords(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		const readTo = await stream()

		const shell = await readTo('Loading your records')

		expect(shell.getByRole('heading', { level: 1 })).toHaveTextContent('All records')

		expect(shell.getByRole('button', { name: 'Settings' })).toBeInTheDocument()

		expect(shell.getByRole('button', { name: 'Account' })).toBeInTheDocument()

		const loader = shell.getByRole('status')

		expect(loader).toHaveTextContent('Loading your records')

		expect(loader).toHaveAttribute('data-slot', 'loading-grid')

		expect(loader).toHaveAttribute('data-density', 'xl')

		// The Aurora color turns its hue.
		expect(loader).toHaveClass('motion-safe:animate-[var(--animate-focus-hue)]')

		answer([makeRecord()])

		expect((await readTo('In Rainbows')).getByText('In Rainbows')).toBeInTheDocument()
	})

	it('renders the view of the cookie on the server', async () => {
		answerRecords([makeRecord()])

		requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"grid"}' })

		const readTo = await stream()

		const page = await readTo('In Rainbows')

		// The records come in a hidden box, which the script of React puts in its place.
		expect(page.getByRole('grid', { name: 'Records', hidden: true })).toBeInTheDocument()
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
