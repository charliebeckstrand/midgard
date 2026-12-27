import type { Session } from 'auth'
import { getSession } from 'auth'
import { redirect } from 'next/navigation'
import { describe, expect, it, vi } from 'vitest'
import GuestLayout from '../../app/(guest)/layout'

vi.mock('auth', () => ({ getSession: vi.fn() }))

vi.mock('next/navigation', () => ({
	redirect: vi.fn((path: string) => {
		throw new Error(`redirect to ${path}`)
	}),
}))

describe('GuestLayout', () => {
	it('sends a signed-in user to the collection', async () => {
		vi.mocked(getSession).mockResolvedValue({ user: { id: 'u1' } } as Session)

		await expect(GuestLayout({ children: 'form' })).rejects.toThrow(/^redirect to \/$/)
	})

	it('shows the form to a guest', async () => {
		vi.mocked(getSession).mockResolvedValue(undefined)

		await expect(GuestLayout({ children: 'form' })).resolves.toBe('form')

		expect(redirect).not.toHaveBeenCalled()
	})
})
