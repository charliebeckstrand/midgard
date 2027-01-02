import { expect, it, vi } from 'vitest'
import Login from '../../app/login/page'
import TokenLogin from '../../app/login/token/page'
import { readAccount } from '../server/session'

vi.mock('next/server', () => ({ connection: async () => {} }))

vi.mock('@/server/session', () => ({ readAccount: vi.fn() }))

vi.mock('@/components/sign-in', () => ({ SignIn: () => null, TokenSignIn: () => null }))

const open = (query: Record<string, string>, page: typeof Login | typeof TokenLogin = Login) =>
	page({ searchParams: Promise.resolve(query) })

it('gives a guest the form, with a page to open and a known error only', async () => {
	vi.mocked(readAccount).mockResolvedValue(undefined)

	expect((await open({ next: '/collection/ada', error: 'failed' })).props).toEqual({
		next: '/collection/ada',
		error: 'failed',
	})

	expect((await open({ error: 'hidden' })).props).toEqual({ next: '/', error: 'hidden' })

	expect((await open({ next: '//example.com', error: 'constructor' })).props).toEqual({
		next: '/',
		error: undefined,
	})
})

it('gives a guest the form of the token, with a page of the app to open', async () => {
	vi.mocked(readAccount).mockResolvedValue(undefined)

	expect((await open({ next: '/collection/ada' }, TokenLogin)).props).toEqual({
		next: '/collection/ada',
	})

	expect((await open({ next: '//example.com' }, TokenLogin)).props).toEqual({ next: '/' })
})

it.each([
	['the sign-in', Login],
	['the page of the token', TokenLogin],
])('sends a signed-in user on from %s', async (_, page) => {
	vi.mocked(readAccount).mockResolvedValue({
		pool: 'user:ada',
		username: 'ada',
		authorize: () => undefined,
	})

	await expect(open({ next: '/collection/ada' }, page)).rejects.toMatchObject({
		digest: expect.stringContaining(';/collection/ada;'),
	})
})
