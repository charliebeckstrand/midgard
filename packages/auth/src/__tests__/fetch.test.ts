import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bifrost } from '../fetch'
import { stubGateway } from './helpers/stub-gateway'

const { cookies, headers } = vi.hoisted(() => ({ cookies: vi.fn(), headers: vi.fn() }))

vi.mock('next/headers', () => ({ cookies, headers }))

const secret = 'a-client-ip-secret-of-at-least-32-chars'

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
			'x-client-ip-secret': 'forged',
		}),
	)
})

describe('bifrost', () => {
	it('sends the cookies, the browser address, and the secret', async () => {
		vi.stubEnv('CLIENT_IP_SECRET', secret)

		const sent = await sentHeaders()

		expect(sent?.get('cookie')).toBe('__Host-session=abc')

		expect(sent?.get('x-client-ip')).toBe('203.0.113.9')

		expect(sent?.get('x-client-ip-secret')).toBe(secret)
	})

	it('sends no browser address when no secret is set', async () => {
		vi.stubEnv('CLIENT_IP_SECRET', undefined)

		const sent = await sentHeaders()

		expect(sent?.get('x-client-ip')).toBeNull()

		expect(sent?.get('x-client-ip-secret')).toBeNull()
	})
})
