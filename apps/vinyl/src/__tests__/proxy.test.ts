import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { config, proxy } from '../../proxy'

vi.mock('auth/proxy', () => ({
	proxy: () => 'gated',
	forwardClientIp: () => 'open',
}))

describe('proxy', () => {
	const pass = (path: string) => proxy(new NextRequest(`http://vinyl.test${path}`))

	it.each([
		'/collection/c1',
		'/covers/release/r1/250',
		'/api/vinyl/collections/c1/records',
		'/api/catalog/collections/c1/tracks/r1',
	])('lets anyone read %s', (path) => {
		expect(pass(path)).toBe('open')
	})

	it.each([
		'/',
		'/account',
		'/api/vinyl',
		'/api/vinyl/collection',
		'/api/vinyl/folders',
		'/api/catalog/search',
		'/x/collection/c1',
	])('asks for a session on %s', (path) => {
		expect(pass(path)).toBe('gated')
	})
})

describe('the matcher of the proxy', () => {
	it('lets the app icon load without a session, so a signed-out page shows it', () => {
		expect(unstable_doesMiddlewareMatch({ config, url: '/icon.png' })).toBe(false)
	})

	it('lets the picture of a link preview load without a session, as a message app has none', () => {
		expect(unstable_doesMiddlewareMatch({ config, url: '/opengraph-image.png' })).toBe(false)
	})

	it('runs on each page and each API route', () => {
		for (const url of ['/', '/login', '/api/vinyl']) {
			expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
		}
	})

	it('runs on an auth or API path that ends in `.png`, as the gateway serves it', () => {
		for (const url of ['/auth/x.png', '/api/vinyl/v1.png']) {
			expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
		}
	})
})
