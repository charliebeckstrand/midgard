import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { describe, expect, it } from 'vitest'
import { config } from '../../proxy'

describe('the matcher of the proxy', () => {
	it('lets the app icon load without a session, so a signed-out page shows it', () => {
		expect(unstable_doesMiddlewareMatch({ config, url: '/icon.png' })).toBe(false)
	})

	it('lets the picture of a link preview load without a session, as a message app has none', () => {
		expect(unstable_doesMiddlewareMatch({ config, url: '/opengraph-image.png' })).toBe(false)
	})

	it('runs on each page and each API route', () => {
		for (const url of ['/', '/login', '/api/places']) {
			expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
		}
	})

	it('runs on an auth or API path that ends in `.png`, as the gateway serves it', () => {
		for (const url of ['/auth/x.png', '/api/places/p1.png']) {
			expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
		}
	})
})
