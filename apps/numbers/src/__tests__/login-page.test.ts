import type { Factors, Session } from 'auth'
import { getFactors, getPendingSession } from 'auth'
import { describe, expect, it, vi } from 'vitest'
import Login from '../../app/(guest)/login/page'

vi.mock('auth', () => ({ getFactors: vi.fn(), getPendingSession: vi.fn() }))

vi.mock('shared/auth', () => ({ LoginPage: () => null, loginMetadata: {} }))

describe('Login', () => {
	it('shows the sign-in when no session waits for its second step', async () => {
		vi.mocked(getPendingSession).mockResolvedValue(undefined)

		expect((await Login()).props.factors).toBeUndefined()

		expect(getFactors).not.toHaveBeenCalled()
	})

	it('asks a session that waits for its second step', async () => {
		const factors = { enabled: true, email: true } as Factors

		vi.mocked(getPendingSession).mockResolvedValue({ pending: true } as Session)

		vi.mocked(getFactors).mockResolvedValue(factors)

		expect((await Login()).props.factors).toBe(factors)
	})
})
