import type { Session } from 'auth'
import { requireGateway, requireSession } from 'auth'
import { describe, expect, it, vi } from 'vitest'
import Page from '../../app/page'

vi.mock('auth', () => ({ requireSession: vi.fn(), requireGateway: vi.fn() }))

vi.mock('@/server/mimir', () => ({ mimir: {} }))

vi.mock('@/components/places-app', () => ({ PlacesApp: () => null }))

describe('Page', () => {
	it('starts the reads of the records before the session answers', async () => {
		let answer!: (session: Session) => void

		vi.mocked(requireSession).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		vi.mocked(requireGateway).mockResolvedValue([])

		const page = Page()

		expect(vi.mocked(requireGateway).mock.calls.map(([path]) => path)).toEqual([
			'/api/places',
			'/api/places/trips',
		])

		answer({ user: { id: 'u1' } } as Session)

		await expect(page).resolves.toBeDefined()
	})

	it('gives the redirect of an ended session, not the refusal of a read', async () => {
		const redirect = new Error('redirect to /login')

		vi.mocked(requireGateway).mockRejectedValue(new Error('401'))

		vi.mocked(requireSession).mockImplementation(async () => {
			// The reads are refused first.
			await new Promise((wake) => setTimeout(wake))

			throw redirect
		})

		await expect(Page()).rejects.toBe(redirect)
	})
})
