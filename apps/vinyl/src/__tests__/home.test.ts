import type { Session } from 'auth'
import { requireSession } from 'auth'
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from '../../app/route'
import { readServerAccount } from '../server/discogs-collection'

vi.mock('auth', () => ({ requireSession: vi.fn() }))

vi.mock('@/server/discogs-collection', () => ({ readServerAccount: vi.fn() }))

const open = (search = '') => GET(new NextRequest(`https://vinyl.test/${search}`))

/** The address that a redirect of Next goes to. */
const target = (path: string) => ({ digest: expect.stringContaining(`;${path};`) })

beforeEach(() => {
	vi.mocked(requireSession)
		.mockReset()
		.mockResolvedValue({ user: { id: 'u1' } } as Session)

	vi.mocked(readServerAccount).mockReset().mockResolvedValue({ pool: 'server', username: 'ada' })
})

it('sends the user to the collection, and keeps what the address opens', async () => {
	await expect(open()).rejects.toMatchObject(target('/collection/ada'))

	await expect(open('?genre=jazz&genre=rock&record=r1')).rejects.toMatchObject(
		target('/collection/ada?genre=jazz&genre=rock&record=r1'),
	)
})

it('sends a guest to the sign-in with no return address', async () => {
	const { redirect } = await import('next/navigation')

	vi.mocked(requireSession).mockImplementation(async (returnTo) =>
		redirect(`/login${returnTo ?? ''}`),
	)

	// Next adds the param to the request of a link in the app.
	await expect(open('?_rsc=x')).rejects.toMatchObject(target('/login'))
})

it('tells that Discogs does not answer', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {})

	const outage = new Error('Discogs answered 502.')

	vi.mocked(readServerAccount).mockRejectedValue(outage)

	const answer = await open()

	expect(answer.status).toBe(503)

	expect(await answer.text()).toBe('Something went wrong. Try again soon.')

	expect(log).toHaveBeenCalledExactlyOnceWith(outage)
})
