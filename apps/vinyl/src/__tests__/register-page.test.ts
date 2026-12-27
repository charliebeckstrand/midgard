import { getTurnstileSiteKey } from 'auth'
import { expect, it, vi } from 'vitest'
import Register from '../../app/(guest)/register/page'

vi.mock('auth', () => ({ getTurnstileSiteKey: vi.fn() }))

vi.mock('shared/auth', () => ({ RegisterPage: () => null, registerMetadata: {} }))

it('gives the sign-up the Turnstile key of the gateway, which refuses a sign-up without the check', async () => {
	vi.mocked(getTurnstileSiteKey).mockResolvedValue('site-key')

	expect((await Register()).props.turnstileSiteKey).toBe('site-key')
})
