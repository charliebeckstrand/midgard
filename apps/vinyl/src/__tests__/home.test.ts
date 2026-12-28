import type { Session } from 'auth'
import { GatewayError, requireSession } from 'auth'
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from '../../app/route'
import { readSharing } from '../server/collection'

vi.mock('auth', () => ({ requireSession: vi.fn(), GatewayError: class extends Error {} }))

vi.mock('@/server/collection', () => ({ readSharing: vi.fn() }))

// Next leaves the handler with an error of its own.
vi.mock('next/navigation', () => ({
	redirect: (href: string) => {
		throw new Error(`redirect to ${href}`)
	},
}))

const open = (search = '') => GET(new NextRequest(`https://vinyl.test/${search}`))

beforeEach(() => {
	vi.mocked(requireSession)
		.mockReset()
		.mockResolvedValue({ user: { id: 'u1' } } as Session)

	vi.mocked(readSharing).mockReset().mockResolvedValue({ id: 'c1', isPublic: false })
})

it('sends the user to their collection', async () => {
	await expect(open()).rejects.toThrow('redirect to /collection/c1')
})

it('keeps what the address opens', async () => {
	await expect(open('?genre=jazz&genre=rock&record=r1')).rejects.toThrow(
		'redirect to /collection/c1?genre=jazz&genre=rock&record=r1',
	)
})

it('starts the read before the session answers', () => {
	vi.mocked(requireSession).mockReturnValue(new Promise(() => {}))

	void open()

	expect(readSharing).toHaveBeenCalledOnce()
})

it('sends a guest to the sign-in, and not to the error of the refused read', async () => {
	vi.mocked(readSharing).mockRejectedValue(new GatewayError('/api/vinyl/collection'))

	vi.mocked(requireSession).mockImplementation(async (returnTo) => {
		// The read is refused first.
		await new Promise((wake) => setTimeout(wake))

		throw new Error(`redirect to /login for ${returnTo}`)
	})

	// Next adds the param to the request of a link in the app.
	await expect(open('?_rsc=x')).rejects.toThrow('redirect to /login for undefined')
})

it('tells that the gateway does not answer', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {})

	const outage = new GatewayError('/api/vinyl/collection')

	vi.mocked(readSharing).mockRejectedValue(outage)

	const answer = await open()

	expect(answer.status).toBe(503)

	expect(await answer.text()).toBe('Something went wrong. Try again soon.')

	expect(log).toHaveBeenCalledExactlyOnceWith(outage)
})
