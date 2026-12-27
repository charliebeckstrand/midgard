import { bifrost } from 'auth'
import { renderToReadableStream } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import DashboardPage from '../../app/(signed-in)/(dashboard)/page'

vi.mock('auth', () => ({
	bifrost: { GET: vi.fn() },
	requireGateway: async (_: string, read: () => Promise<{ data: unknown }>) => (await read()).data,
}))

describe('DashboardPage', () => {
	// The gateway lists at most 100 threats, so a list with the resolved ones can leave out an open one.
	it('counts the open threats from a list of only the open threats', async () => {
		vi.mocked(bifrost.GET).mockImplementation((async (path: string, init?: unknown) => {
			if (path !== '/api/security/threats') return { data: { data: [] } }

			const { resolved } =
				(init as { params?: { query?: { resolved?: string } } })?.params?.query ?? {}

			return { data: { data: resolved === 'false' ? [{}, {}, {}] : [] } }
		}) as never)

		const stream = await renderToReadableStream(<DashboardPage />)

		await stream.allReady

		document.body.innerHTML = await new Response(stream).text()

		const counts = [...document.querySelectorAll('[data-slot="stat-value"]')]

		expect(counts.map((count) => count.textContent)).toEqual(['0', '0', '3', '0'])

		// The label of each link starts at the edge of its count.
		const links = [...document.querySelectorAll('[data-slot="stat-description"] a')]

		expect(new Set(links.map((link) => link.getAttribute('data-variant')))).toEqual(
			new Set(['flush']),
		)
	})
})
