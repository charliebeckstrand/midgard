import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appSignature, signRequest } from '../sign-request'

const key = 'an-app-signing-key-of-at-least-32-chars'

const time = 1_800_000_000

describe('appSignature', () => {
	// The values that grid's `appSignature` in asgard gives for the same input.
	it.each([
		[
			{ method: 'post', path: '/api/places?limit=10', ip: '203.0.113.9' },
			't=1800000000,v1=9908b984529acae7a7ca2a12aabfe2c619a87a441121a7927039dc0dffe2823b',
		],
		[
			{ method: 'GET', path: '/auth/session', ip: '' },
			't=1800000000,v1=7a9aebb725e7e3ac28105094b7a8207c7fa1bd58280717db10aa3cc9da88219d',
		],
	])('signs %o as the gateway does', async (request, signature) => {
		await expect(appSignature(key, { ...request, time })).resolves.toBe(signature)
	})
})

describe('signRequest', () => {
	const forged = {
		'x-client-ip': '198.51.100.66',
		'x-app-signature': 'forged',
	}

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] })

		vi.setSystemTime(time * 1000)
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('sets the browser address and signs the path and the query', async () => {
		const headers = new Headers(forged)

		const incoming = new Headers({ 'do-connecting-ip': '203.0.113.9' })

		await signRequest(
			headers,
			incoming,
			{ method: 'post', url: 'https://bifrost.example/api/places?limit=10' },
			key,
		)

		expect(headers.get('x-client-ip')).toBe('203.0.113.9')

		expect(headers.get('x-app-signature')).toBe(
			't=1800000000,v1=9908b984529acae7a7ca2a12aabfe2c619a87a441121a7927039dc0dffe2823b',
		)
	})

	// Next's rewrite writes the query again, so the gateway reads it as `URLSearchParams` writes it.
	it.each([
		['https://bifrost.example/api/places?limit=10&q=a%20b', '/api/places?limit=10&q=a+b'],
		['https://bifrost.example/api/places?flag', '/api/places?flag='],
		['https://bifrost.example/api/places?', '/api/places'],
	])('signs %s as %s', async (url, path) => {
		const headers = new Headers()

		const incoming = new Headers({ 'do-connecting-ip': '203.0.113.9' })

		await signRequest(headers, incoming, { method: 'GET', url }, key)

		expect(headers.get('x-app-signature')).toBe(
			await appSignature(key, { method: 'GET', path, ip: '203.0.113.9', time }),
		)
	})

	it('signs an empty address when the incoming request has none', async () => {
		const headers = new Headers(forged)

		await signRequest(
			headers,
			new Headers(),
			{ method: 'GET', url: 'https://bifrost.example/auth/session' },
			key,
		)

		expect(headers.get('x-client-ip')).toBeNull()

		expect(headers.get('x-app-signature')).toBe(
			't=1800000000,v1=7a9aebb725e7e3ac28105094b7a8207c7fa1bd58280717db10aa3cc9da88219d',
		)
	})

	it('removes the forged values and sets nothing without a key', async () => {
		const headers = new Headers(forged)

		const incoming = new Headers({ 'do-connecting-ip': '203.0.113.9' })

		await signRequest(
			headers,
			incoming,
			{ method: 'GET', url: 'https://bifrost.example/auth/session' },
			undefined,
		)

		expect(headers.get('x-client-ip')).toBeNull()

		expect(headers.get('x-app-signature')).toBeNull()
	})
})
