import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bifrost } from '../fetch'
import { appSignature } from '../sign-request'
import { freezeClock } from './helpers/freeze-clock'
import { stubGateway } from './helpers/stub-gateway'

const { cookies, headers } = vi.hoisted(() => ({ cookies: vi.fn(), headers: vi.fn() }))

vi.mock('next/headers', () => ({ cookies, headers }))

const key = 'an-app-signing-key-of-at-least-32-chars'

const time = 1_800_000_000

// Sends one read through `bifrost`, and resolves to the headers that reach the gateway.
async function sentHeaders(): Promise<Headers | undefined> {
	const fetch = stubGateway(200, {})

	await bifrost.GET('/auth/session')

	const [request] = fetch.mock.calls[0] ?? []

	return request?.headers
}

beforeEach(() => {
	cookies.mockResolvedValue({ toString: () => '__Host-session=abc' })

	headers.mockResolvedValue(
		new Headers({
			'do-connecting-ip': '203.0.113.9',
			'x-client-ip': '198.51.100.66',
			'x-app-signature': 'forged',
		}),
	)
})

describe('bifrost', () => {
	it('sends the cookies and the browser address, and signs the request', async () => {
		freezeClock(time)

		vi.stubEnv('APP_SIGNING_KEY', key)

		const sent = await sentHeaders()

		const signature = await appSignature(key, {
			method: 'GET',
			path: '/auth/session',
			ip: '203.0.113.9',
			time,
		})

		expect(sent?.get('cookie')).toBe('__Host-session=abc')

		expect(sent?.get('x-client-ip')).toBe('203.0.113.9')

		expect(sent?.get('x-app-signature')).toBe(signature)
	})

	it.each([
		['https://example.com/gateway', 'https://example.com/gateway/auth/session'],
		['https://example.com:443', 'https://example.com/auth/session'],
		['https://example.com:443/gateway/', 'https://example.com/gateway/auth/session'],
	])('signs the path that the gateway serves, with BIFROST_URL %s', async (gateway, url) => {
		freezeClock(time)

		vi.stubEnv('APP_SIGNING_KEY', key)

		vi.stubEnv('BIFROST_URL', gateway)

		vi.resetModules()

		const { bifrost: prefixed } = await import('../fetch')

		const fetch = stubGateway(200, {})

		await prefixed.GET('/auth/session')

		const [request] = fetch.mock.calls[0] ?? []

		const signature = await appSignature(key, {
			method: 'GET',
			path: '/auth/session',
			ip: '203.0.113.9',
			time,
		})

		expect(request?.url).toBe(url)

		expect(request?.headers.get('x-app-signature')).toBe(signature)
	})

	it('sends no browser address and no signature when no key is set', async () => {
		vi.stubEnv('APP_SIGNING_KEY', undefined)

		const sent = await sentHeaders()

		expect(sent?.get('x-client-ip')).toBeNull()

		expect(sent?.get('x-app-signature')).toBeNull()
	})
})
