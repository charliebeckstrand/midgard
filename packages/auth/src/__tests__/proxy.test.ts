import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { proxy } from '../proxy'
import { appSignature } from '../sign-request'
import { freezeClock } from './helpers/freeze-clock'

const session = '__Host-session=abc'

// Runs the proxy on a path, and names the outcome: `next`, a redirect, or a status.
async function outcome(pathname: string, cookie?: string): Promise<string> {
	const response = await proxy(
		new NextRequest(`https://app.example${pathname}`, {
			headers: cookie ? { cookie } : {},
		}),
	)

	const location = response.headers.get('location')

	if (response.headers.get('x-middleware-next')) return 'next'

	if (!location) return String(response.status)

	const { pathname: target, search } = new URL(location)

	return `redirect ${target}${search}`
}

describe('proxy', () => {
	it.each([
		['/login', session, 'next'],
		['/login', undefined, 'next'],
		['/register/step-2', undefined, 'next'],
		['/users', session, 'next'],
		['/', undefined, 'redirect /login'],
		['/users', undefined, 'redirect /login?next=%2Fusers'],
		['/users?page=2', undefined, 'redirect /login?next=%2Fusers%3Fpage%3D2'],
		['/users', 'session=abc', 'redirect /login?next=%2Fusers'],
		['/apis', undefined, 'redirect /login?next=%2Fapis'],
		['/api/users', session, 'next'],
		['/api/users', undefined, '401'],
		['/auth/login', undefined, 'next'],
	])('sends %s with the cookie %o to %s', async (pathname, cookie, expected) => {
		await expect(outcome(pathname, cookie)).resolves.toBe(expected)
	})

	it('answers an API request without the cookie with a 401 JSON body', async () => {
		const response = await proxy(new NextRequest('https://app.example/api/users'))

		await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' })
	})

	it('sends no request to the gateway', async () => {
		const fetch = vi.fn()

		vi.stubGlobal('fetch', fetch)

		await outcome('/users', session)

		await outcome('/api/users', session)

		expect(fetch).not.toHaveBeenCalled()
	})
})

describe('proxy address forwarding', () => {
	const key = 'an-app-signing-key-of-at-least-32-chars'

	// The proxy reads `APP_SIGNING_KEY` once, at load, so each case loads a new instance.
	async function forwarded(
		path: string,
		env: { APP_SIGNING_KEY?: string } = {},
		entry: 'proxy' | 'forwardClientIp' = 'proxy',
	) {
		vi.stubEnv('APP_SIGNING_KEY', env.APP_SIGNING_KEY)

		vi.resetModules()

		const handler = (await import('../proxy'))[entry]

		const response = await handler(
			new NextRequest(`https://app.example${path}`, {
				method: 'POST',
				headers: {
					cookie: session,
					'do-connecting-ip': '203.0.113.9',
					'x-client-ip': '198.51.100.66',
					'x-app-signature': 'forged',
				},
			}),
		)

		return {
			ip: response.headers.get('x-middleware-request-x-client-ip'),
			signature: response.headers.get('x-middleware-request-x-app-signature'),
		}
	}

	// The signature of a POST of `path` from 203.0.113.9 at the time of the test.
	function buildSignature(path: string) {
		return appSignature(key, {
			method: 'POST',
			path,
			ip: '203.0.113.9',
			time,
		})
	}

	const time = 1_800_000_000

	beforeEach(() => {
		freezeClock(time)
	})

	it.each(['/auth/login', '/api/users?limit=10'])(
		'sends the browser address and signs %s',
		async (path) => {
			await expect(forwarded(path, { APP_SIGNING_KEY: key })).resolves.toEqual({
				ip: '203.0.113.9',
				signature: await buildSignature(path),
			})
		},
	)

	it('signs from the proxy of an app with no gate', async () => {
		await expect(
			forwarded('/auth/login', { APP_SIGNING_KEY: key }, 'forwardClientIp'),
		).resolves.toEqual({ ip: '203.0.113.9', signature: await buildSignature('/auth/login') })
	})

	it('removes the forged values when no key is set', async () => {
		await expect(forwarded('/auth/login')).resolves.toEqual({ ip: null, signature: null })
	})

	it('does not sign a page request', async () => {
		await expect(forwarded('/users', { APP_SIGNING_KEY: key })).resolves.toEqual({
			ip: null,
			signature: null,
		})
	})

	it('fails to load in production when the key is not set', async () => {
		vi.stubEnv('NODE_ENV', 'production')

		vi.stubEnv('BIFROST_URL', 'https://bifrost.example')

		vi.stubEnv('APP_SIGNING_KEY', undefined)

		vi.resetModules()

		await expect(import('../proxy')).rejects.toThrow(/APP_SIGNING_KEY is not set/)
	})
})
