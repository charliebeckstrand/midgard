import { afterEach, expect, it, vi } from 'vitest'
import { discogsToken } from '../server/env'

afterEach(() => vi.unstubAllEnvs())

it('gives the token, and fails without one in production alone', () => {
	vi.stubEnv('DISCOGS_TOKEN', 'secret')

	expect(discogsToken()).toBe('secret')

	// The deployment puts an empty text in the place of a secret that is not set.
	vi.stubEnv('DISCOGS_TOKEN', '')

	expect(discogsToken()).toBeUndefined()

	vi.stubEnv('NODE_ENV', 'production')

	expect(discogsToken).toThrow('DISCOGS_TOKEN is not set')
})
