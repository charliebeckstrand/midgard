import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { GUEST } from '../../server/credentials'
import { askDiscogs } from '../../server/discogs-client'
import { inProcess } from '../../server/in-process'
import { clearProcess } from '../fixtures'

const SERVER = { pool: 'server', authorize: () => 'Discogs token=secret' }

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
	vi.useFakeTimers()

	vi.stubGlobal('fetch', request.mockReset())

	return () => void vi.useRealTimers()
})

describe('askDiscogs', () => {
	it('stops a guest request in production without the key of the app', async () => {
		vi.stubEnv('NODE_ENV', 'production')

		vi.stubEnv('DISCOGS_CONSUMER_KEY', '')

		onTestFinished(() => void vi.unstubAllEnvs())

		await expect(askDiscogs(GUEST, 'releases/1')).rejects.toThrow('DISCOGS_CONSUMER_KEY is not set')

		expect(request).not.toHaveBeenCalled()
	})

	it('sends the token, the name of the app, and the search', async () => {
		request.mockResolvedValue(Response.json({ id: 1 }))

		expect(await askDiscogs(SERVER, 'database/search', { search: { q: 'a b' } })).toEqual({ id: 1 })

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

		await expect(
			askDiscogs(SERVER, 'database/search', { signal: reader.signal }),
		).rejects.toMatchObject({
			name: 'AbortError',
		})

		expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)

		expect(request).toHaveBeenCalledOnce()
	})

	it('sends a body as JSON', async () => {
		request.mockResolvedValue(new Response(null, { status: 204 }))

		expect(
			await askDiscogs(SERVER, 'folders', { method: 'POST', body: { name: 'Jazz' } }),
		).toBeNull()

		expect(request.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: '{"name":"Jazz"}' })
	})

	it('gives nothing for a resource that does not exist', async () => {
		request.mockResolvedValue(new Response('{}', { status: 404 }))

		expect(await askDiscogs(SERVER, 'releases/1')).toBeNull()
	})

	it('fails for a write to a resource that does not exist', async () => {
		request.mockResolvedValue(new Response('{}', { status: 404 }))

		await expect(askDiscogs(SERVER, 'releases/1', { method: 'POST' })).rejects.toThrow(
			'answered 404',
		)

		await expect(askDiscogs(SERVER, 'releases/1', { method: 'DELETE' })).rejects.toThrow(
			'answered 404',
		)
	})

	it('asks again when Discogs is over its limit', async () => {
		request
			.mockResolvedValueOnce(new Response('{}', { status: 429 }))
			.mockResolvedValueOnce(Response.json({ id: 1 }))

		expect(await askDiscogs(SERVER, 'releases/1')).toEqual({ id: 1 })
	})

	it('fails at once on another refusal', async () => {
		request.mockResolvedValue(new Response('{}', { status: 401 }))

		await expect(askDiscogs(SERVER, 'oauth/identity')).rejects.toThrow('Discogs answered 401.')

		expect(request).toHaveBeenCalledTimes(1)
	})

	it('gives the first free turn to a waiting reader when a newer search leaves', async () => {
		clearProcess()

		vi.resetModules()

		const { askDiscogs: ask } = await import('../../server/discogs-client')

		request.mockImplementation(async () => Response.json({}))

		// Only one turn comes free at the end of the first minute.
		await ask(SERVER, 'releases/first')

		await vi.advanceTimersByTimeAsync(1)

		for (let index = 0; index < 49; index += 1) await ask(SERVER, `releases/${index}`)

		void ask(SERVER, 'releases/last')

		const reader = new AbortController()

		const cancelled = ask(SERVER, 'database/search', { signal: reader.signal }).catch(
			(error) => error,
		)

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
			void ask(SERVER, `folders/${index}`, { method: 'POST', priority: 'background' })
		}

		await vi.advanceTimersByTimeAsync(0)

		await ask(SERVER, 'releases/1')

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

		for (let index = 0; index < 50; index += 1) void pages.askDiscogs(SERVER, `releases/${index}`)

		void routes.askDiscogs(SERVER, 'releases/last')

		await vi.advanceTimersByTimeAsync(59_999)

		expect(request).toHaveBeenCalledTimes(50)

		await vi.advanceTimersByTimeAsync(1)

		expect(request).toHaveBeenCalledTimes(51)
	})

	it('keeps no queue that nobody uses', async () => {
		clearProcess()

		vi.resetModules()

		const { askDiscogs: ask } = await import('../../server/discogs-client')

		const windows = inProcess('windows', () => new Map())

		request.mockImplementation(async () => Response.json({}))

		await ask({ ...SERVER, pool: 'first' }, 'releases/1')

		await ask({ ...SERVER, pool: 'second' }, 'releases/1')

		expect([...windows.keys()]).toEqual(['first', 'second'])

		await vi.advanceTimersByTimeAsync(60_000)

		await ask({ ...SERVER, pool: 'third' }, 'releases/1')

		expect([...windows.keys()]).toEqual(['third'])
	})

	it('counts the requests of each pool apart', async () => {
		clearProcess()

		vi.resetModules()

		const { askDiscogs: ask, canReadAhead } = await import('../../server/discogs-client')

		request.mockImplementation(async () => Response.json({}))

		for (let index = 0; index < 51; index += 1) void ask(SERVER, `releases/${index}`)

		await vi.advanceTimersByTimeAsync(0)

		expect(request).toHaveBeenCalledTimes(50)

		const other = { pool: 'other', authorize: () => 'Discogs token=other' }

		expect([canReadAhead(SERVER), canReadAhead(other)]).toEqual([false, true])

		await ask(other, 'releases/1')

		expect(new Headers(request.mock.lastCall?.[1]?.headers).get('authorization')).toBe(
			'Discogs token=other',
		)
	})
})
