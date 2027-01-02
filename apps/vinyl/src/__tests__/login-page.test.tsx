import { expect, it, vi } from 'vitest'
import Login from '../../app/login/page'
import { readAccount } from '../server/session'

vi.mock('next/server', () => ({ connection: async () => {} }))

vi.mock('@/server/session', () => ({ readAccount: vi.fn() }))

vi.mock('@/components/sign-in', () => ({ SignIn: () => null }))

const open = (query: Record<string, string>) => Login({ searchParams: Promise.resolve(query) })

it('gives a guest the form, with a page to open and a known error only', async () => {
	vi.mocked(readAccount).mockResolvedValue(undefined)

	expect((await open({ next: '/collection/ada', error: 'failed' })).props).toEqual({
		next: '/collection/ada',
		error: 'failed',
	})

	expect((await open({ next: '//example.com', error: 'constructor' })).props).toEqual({
		next: '/',
		error: undefined,
	})
})

it('sends a signed-in user on', async () => {
	vi.mocked(readAccount).mockResolvedValue({
		pool: 'user:ada',
		username: 'ada',
		authorize: () => undefined,
	})

	await expect(open({ next: '/collection/ada' })).rejects.toMatchObject({
		digest: expect.stringContaining(';/collection/ada;'),
	})
})
