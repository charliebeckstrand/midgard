import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askDiscogs } from '../../server/discogs-client'
import { clearProcess } from '../fixtures'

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

	it('stops a search in flight and takes no new turn after a rate limit response', async () => {
		const reader = new AbortController()

		request.mockImplementation(async () => {
			reader.abort()

			return new Response(null, { status: 429 })
		})

		await expect(askDiscogs('database/search', { signal: reader.signal })).rejects.toMatchObject({
			name: 'AbortError',
		})

		expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)

		expect(request).toHaveBeenCalledOnce()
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

	it('gives the first free turn to a waiting reader when a newer search leaves', async () => {
		clearProcess()

		vi.resetModules()

		const { askDiscogs: ask } = await import('../../server/discogs-client')

		request.mockImplementation(async () => Response.json({}))

		// Only one turn comes free at the end of the first minute.
		await ask('releases/first')

		await vi.advanceTimersByTimeAsync(1)

		for (let index = 0; index < 49; index += 1) await ask(`releases/${index}`)

		void ask('releases/last')

		const reader = new AbortController()

		const cancelled = ask('database/search', { signal: reader.signal }).catch((error) => error)

		reader.abort()

		await vi.advanceTimersByTimeAsync(59_999)

		expect(request.mock.lastCall?.[0]).toBe('https://api.discogs.com/releases/last')

		expect(await cancelled).toBe(reader.signal.reason)
	})

	it('answers a reader at once while an edit of many records runs', async () => {
		// The client counts the requests of the other cases too.
		clearProcess()

		vi.resetModules()

		const { askDiscogs: ask } = await import('../../server/discogs-client')

		request.mockImplementation(async () => Response.json({}))

		for (let index = 0; index < 60; index += 1) {
			void ask(`folders/${index}`, { method: 'POST', priority: 'background' })
		}

		await vi.advanceTimersByTimeAsync(0)

		await ask('releases/1')

		expect(request.mock.lastCall?.[0]).toBe('https://api.discogs.com/releases/1')

		await vi.advanceTimersByTimeAsync(120_000)

		expect(request).toHaveBeenCalledTimes(61)
	})

	it('counts the requests of the pages and of the route handlers together', async () => {
		clearProcess()

		vi.resetModules()

		const pages = await import('../../server/discogs-client')

		vi.resetModules()

		const routes = await import('../../server/discogs-client')

		request.mockImplementation(async () => Response.json({}))

		for (let index = 0; index < 50; index += 1) void pages.askDiscogs(`releases/${index}`)

		void routes.askDiscogs('releases/last')

		await vi.advanceTimersByTimeAsync(59_999)

		expect(request).toHaveBeenCalledTimes(50)

		await vi.advanceTimersByTimeAsync(1)

		expect(request).toHaveBeenCalledTimes(51)
	})

	it('stops in production without a token', async () => {
		vi.stubEnv('DISCOGS_TOKEN', '')

		vi.stubEnv('NODE_ENV', 'production')

		await expect(askDiscogs('releases/1')).rejects.toThrow('DISCOGS_TOKEN is not set')

		expect(request).not.toHaveBeenCalled()
	})
})
