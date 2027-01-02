import { NextRequest } from 'next/server'
import { expect, it, vi } from 'vitest'
import { GET } from '../../app/route'
import { readAccount } from '../server/session'

vi.mock('@/server/session', () => ({ readAccount: vi.fn() }))

const target = async (search = '') =>
	(await GET(new NextRequest(`https://vinyl.test/${search}`))).headers.get('location')

it('sends the user to the collection, and keeps what the address opens', async () => {
	vi.mocked(readAccount).mockResolvedValue({
		pool: 'user:ada',
		username: 'ada',
		authorize: () => undefined,
	})

	expect(await target()).toBe('/collection/ada')

	expect(await target('?genre=jazz&genre=rock&record=r1')).toBe(
		'/collection/ada?genre=jazz&genre=rock&record=r1',
	)
})

it('sends a guest to the sign-in with no return address', async () => {
	vi.mocked(readAccount).mockResolvedValue(undefined)

	// Next adds the param to the request of a link in the app.
	expect(await target('?_rsc=x')).toBe('/login')
})
