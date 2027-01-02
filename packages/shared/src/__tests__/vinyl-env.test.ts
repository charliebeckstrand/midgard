import { afterEach, expect, it, vi } from 'vitest'
import { discogsApp, vinylSessionKey } from '../server/env'

afterEach(() => vi.unstubAllEnvs())

it('gives the key and the secret of the app, and fails without one in production alone', () => {
	vi.stubEnv('DISCOGS_CONSUMER_KEY', 'key')

	vi.stubEnv('DISCOGS_CONSUMER_SECRET', 'secret')

	expect(discogsApp()).toEqual({ key: 'key', secret: 'secret' })

	// The deployment puts an empty text in the place of a secret that is not set.
	vi.stubEnv('DISCOGS_CONSUMER_SECRET', '')

	expect(discogsApp()).toBeUndefined()

	vi.stubEnv('NODE_ENV', 'production')

	expect(discogsApp).toThrow('DISCOGS_CONSUMER_SECRET is not set')
})

it('gives the key of the cookies, and fails without one in production alone', () => {
	vi.stubEnv('VINYL_SESSION_KEY', 'key')

	expect(vinylSessionKey()).toBe('key')

	vi.stubEnv('VINYL_SESSION_KEY', '')

	expect(vinylSessionKey()).toBeUndefined()

	vi.stubEnv('NODE_ENV', 'production')

	expect(vinylSessionKey).toThrow('VINYL_SESSION_KEY is not set')
})
