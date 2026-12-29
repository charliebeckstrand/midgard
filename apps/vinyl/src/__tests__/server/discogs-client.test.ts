import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askDiscogs, showsToStranger } from '../../server/discogs-client'

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
	vi.useFakeTimers()

	vi.stubGlobal('fetch', request.mockReset())

	vi.stubEnv('DISCOGS_TOKEN', 'secret')

	return () => {
		vi.useRealTimers()

		vi.unstubAllEnvs()
	}
})

describe('askDiscogs', () => {
	it('sends the token, the name of the app, and the search', async () => {
		request.mockResolvedValue(Response.json({ id: 1 }))

		expect(await askDiscogs('database/search', { search: { q: 'a b' } })).toEqual({ id: 1 })

		const [url, init] = request.mock.calls[0] ?? []

		expect(url).toBe('https://api.discogs.com/database/search?q=a+b')

		const headers = new Headers(init?.headers)

		expect(headers.get('authorization')).toBe('Discogs token=secret')

		expect(headers.get('user-agent')).toMatch(/^Vinyl\//)
	})

	it('sends a body as JSON', async () => {
		request.mockResolvedValue(new Response(null, { status: 204 }))

		expect(await askDiscogs('folders', { method: 'POST', body: { name: 'Jazz' } })).toBeNull()

		expect(request.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: '{"name":"Jazz"}' })
	})

	it('gives nothing for a resource that does not exist', async () => {
		request.mockResolvedValue(new Response('{}', { status: 404 }))

		expect(await askDiscogs('releases/1')).toBeNull()
	})

	it('fails for a write to a resource that does not exist', async () => {
		request.mockResolvedValue(new Response('{}', { status: 404 }))

		await expect(askDiscogs('releases/1', { method: 'POST' })).rejects.toThrow('answered 404')

		await expect(askDiscogs('releases/1', { method: 'DELETE' })).rejects.toThrow('answered 404')
	})

	it('asks again when Discogs is over its limit', async () => {
		request
			.mockResolvedValueOnce(new Response('{}', { status: 429 }))
			.mockResolvedValueOnce(Response.json({ id: 1 }))

		expect(await askDiscogs('releases/1')).toEqual({ id: 1 })
	})

	it('fails at once on another refusal', async () => {
		request.mockResolvedValue(new Response('{}', { status: 401 }))

		await expect(askDiscogs('oauth/identity')).rejects.toThrow('Discogs answered 401.')

		expect(request).toHaveBeenCalledTimes(1)
	})

	it('stops in production without a token', async () => {
		vi.stubEnv('DISCOGS_TOKEN', '')

		vi.stubEnv('NODE_ENV', 'production')

		await expect(askDiscogs('releases/1')).rejects.toThrow('DISCOGS_TOKEN is not set')

		expect(request).not.toHaveBeenCalled()
	})
})

describe('showsToStranger', () => {
	it('sends no token', async () => {
		request.mockResolvedValue(Response.json({}))

		expect(await showsToStranger('users/ada')).toBe(true)

		expect(new Headers(request.mock.calls[0]?.[1]?.headers).has('authorization')).toBe(false)
	})

	it('tells a refusal from an outage', async () => {
		request.mockResolvedValue(new Response('{}', { status: 403 }))

		expect(await showsToStranger('users/ada')).toBe(false)

		request.mockResolvedValue(new Response('{}', { status: 429 }))

		await expect(showsToStranger('users/ada')).rejects.toThrow('Discogs answered 429.')
	})
})
