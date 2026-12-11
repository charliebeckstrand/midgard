import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { bifrost } from '../fetch'
import { appSignature } from '../sign-request'
import { stubGateway } from './helpers/stub-gateway'

const { cookies, headers } = vi.hoisted(() => ({ cookies: vi.fn(), headers: vi.fn() }))

vi.mock('next/headers', () => ({ cookies, headers }))

const key = 'an-app-signing-key-of-at-least-32-chars'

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
		vi.useFakeTimers({ toFake: ['Date'] })

		onTestFinished(() => {
			vi.useRealTimers()
		})

		vi.stubEnv('APP_SIGNING_KEY', key)

		const sent = await sentHeaders()

		const signature = await appSignature(key, {
			method: 'GET',
			path: '/auth/session',
			ip: '203.0.113.9',
			time: Math.floor(Date.now() / 1000),
		})

		expect(sent?.get('cookie')).toBe('__Host-session=abc')

		expect(sent?.get('x-client-ip')).toBe('203.0.113.9')

		expect(sent?.get('x-app-signature')).toBe(signature)
	})

	it('sends no browser address and no signature when no key is set', async () => {
		vi.stubEnv('APP_SIGNING_KEY', undefined)

		const sent = await sentHeaders()

		expect(sent?.get('x-client-ip')).toBeNull()

		expect(sent?.get('x-app-signature')).toBeNull()
	})
})
