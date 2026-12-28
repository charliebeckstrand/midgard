import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from '../../../app/covers/[kind]/[id]/[size]/route'

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const ID = 'cd061329-348f-46f7-b6c1-7460a88e5edb'

const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

const read = (kind = 'release', id = ID, size = '250') =>
	GET(new Request('http://vinyl.test/covers'), { params: Promise.resolve({ kind, id, size }) })

beforeEach(() => {
	vi.stubGlobal('fetch', request.mockReset())
})

it('passes on the picture of the archive, for the browser to keep', async () => {
	request.mockResolvedValue(
		new Response('picture', { headers: { 'content-type': 'image/jpeg', 'x-own': 'archive' } }),
	)

	const response = await read('release-group', ID, '500')

	expect(request.mock.calls[0]?.[0]).toBe(
		`https://coverartarchive.org/release-group/${ID}/front-500`,
	)

	expect(await response.text()).toBe('picture')

	expect(Object.fromEntries(response.headers)).toEqual({
		'cache-control': 'public, max-age=2592000',
		'content-type': 'image/jpeg',
	})
})

it('tells for one day that the archive has no such cover', async () => {
	request.mockResolvedValue(new Response(null, { status: 404 }))

	const response = await read()

	expect(response.status).toBe(404)

	expect(response.headers.get('cache-control')).toBe('public, max-age=86400')
})

it.each([
	['an archive that is busy', new Response('busy', { status: 503 })],
	['an answer that is no picture', Response.json({})],
])('lets the browser keep nothing of %s', async (_, answer) => {
	request.mockResolvedValue(answer)

	const response = await read()

	expect(response.status).toBe(502)

	expect(response.headers.get('cache-control')).toBe('no-store')
})

it('stops a request that takes too long, and logs it', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {})

	const limit = new AbortController()

	const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)

	const late = new DOMException('late', 'TimeoutError')

	request.mockImplementation(
		(_url, init) =>
			new Promise((_, reject) => {
				init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
			}),
	)

	const answer = read()

	await vi.waitFor(() => expect(request).toHaveBeenCalled())

	limit.abort(late)

	const response = await answer

	expect(timeout).toHaveBeenCalledWith(30_000)

	expect(response.status).toBe(502)

	expect(response.headers.get('cache-control')).toBe('no-store')

	expect(log).toHaveBeenCalledWith(late)
})

it.each([
	['another kind', 'artist', ID, '250'],
	['a text that is not an id', 'release', '../x', '250'],
	['a size that is not one of the small copies', 'release', ID, '1200'],
])('asks the archive for no %s', async (_, kind, id, size) => {
	expect((await read(kind, id, size)).status).toBe(404)

	expect(request).not.toHaveBeenCalled()
})
