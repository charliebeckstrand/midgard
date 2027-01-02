import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DELETE, POST } from '../../../app/api/session/route'
import { GET as callback } from '../../../app/login/discogs/callback/route'
import { GET as start } from '../../../app/login/discogs/route'
import { GET as expired } from '../../../app/login/expired/route'
import { isRevoked, readAccount } from '../../server/session'
import { clearProcess } from '../fixtures'

/** The cookies of the browser. */
const jar = vi.hoisted(() => new Map<string, { value: string; options: object }>())

vi.mock('next/headers', () => ({
	cookies: async () => ({
		get: (name: string) => jar.get(name),
		set: (name: string, value: string, options: { maxAge: number }) =>
			options.maxAge === 0 ? jar.delete(name) : jar.set(name, { value, options }),
	}),
}))

/** Discogs, which answers by the path of the request. */
const discogs = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const form = (fields: Record<string, string>) => new Response(new URLSearchParams(fields))

const SESSION = '__Host-vinyl-session'

beforeEach(() => {
	jar.clear()

	clearProcess()

	vi.spyOn(console, 'error').mockImplementation(() => {})

	vi.stubEnv('DISCOGS_CONSUMER_KEY', 'key')

	vi.stubEnv('DISCOGS_CONSUMER_SECRET', 'app-secret')

	vi.stubEnv('VINYL_SESSION_KEY', 'session-key')

	vi.stubGlobal('fetch', discogs)

	discogs.mockReset().mockImplementation(async (url) => {
		if (url.endsWith('request_token')) {
			return form({ oauth_token: 'request', oauth_token_secret: 'request-secret' })
		}

		if (url.endsWith('access_token')) {
			return form({ oauth_token: 'access', oauth_token_secret: 'access-secret' })
		}

		return Response.json({ username: 'ada' })
	})

	return () => vi.unstubAllEnvs()
})

/** The fields of the `authorization` header of the request to `path`. */
function sentFields(path: string): Record<string, string> {
	const call = discogs.mock.calls.find(([url]) => url.endsWith(path))

	const header = new Headers(call?.[1].headers).get('authorization') ?? ''

	return Object.fromEntries(
		[...header.matchAll(/(\w+)="([^"]*)"/g)].map(([, name, value]) => [
			name,
			decodeURIComponent(value ?? ''),
		]),
	)
}

const begin = (query = '') =>
	start(
		new NextRequest(`http://10.0.0.1:3000/login/discogs${query}`, {
			headers: { host: 'evil.test', 'x-forwarded-host': 'evil.test' },
		}),
	)

const comeBack = (query: string) =>
	callback(new NextRequest(`http://10.0.0.1:3000/login/discogs/callback?${query}`))

const target = (answer: Response) => answer.headers.get('location')

describe('the sign-in with the page of Discogs', () => {
	it('sends the user to Discogs, and back to the app, whatever host the request names', async () => {
		expect(target(await begin())).toBe(
			'https://www.discogs.com/oauth/authorize?oauth_token=request',
		)

		expect(sentFields('request_token')).toMatchObject({
			oauth_callback: 'https://vinyl.ivoryimage.dev/login/discogs/callback',
			oauth_consumer_key: 'key',
			oauth_signature: 'app-secret&',
			oauth_signature_method: 'PLAINTEXT',
		})
	})

	it('signs the user in, and opens the page that needed it', async () => {
		await begin('?next=/collection/ada%3Frecord=r1')

		const answer = await comeBack('oauth_token=request&oauth_verifier=yes')

		expect(target(answer)).toBe('/collection/ada?record=r1')

		expect(sentFields('access_token')).toMatchObject({
			oauth_token: 'request',
			oauth_signature: 'app-secret&request-secret',
			oauth_verifier: 'yes',
		})

		expect([...jar.keys()]).toEqual([SESSION])

		expect(jar.get(SESSION)?.options).toMatchObject({
			httpOnly: true,
			secure: true,
			sameSite: 'lax',
			path: '/',
		})

		expect(await readAccount()).toMatchObject({ username: 'ada' })

		expect(sentFields('identity')).toMatchObject({
			oauth_token: 'access',
			oauth_signature: 'app-secret&access-secret',
		})
	})

	it.each([
		['a token of another attempt', 'oauth_token=other&oauth_verifier=yes'],
		['no verifier', 'oauth_token=request'],
	])('signs nobody in with %s', async (_, query) => {
		await begin()

		expect(target(await comeBack(query))).toBe('/login?error=failed')

		expect(jar.size).toBe(0)
	})

	it('signs nobody in from a link, with no attempt of this browser', async () => {
		expect(target(await comeBack('oauth_token=request&oauth_verifier=yes'))).toBe(
			'/login?error=failed',
		)

		expect(discogs).not.toHaveBeenCalled()
	})

	it('goes back with no error when the user declines', async () => {
		await begin()

		expect(target(await comeBack('denied=request'))).toBe('/login')

		expect(jar.size).toBe(0)
	})

	it('tells that Discogs does not answer', async () => {
		discogs.mockResolvedValue(new Response(null, { status: 502 }))

		expect(target(await begin())).toBe('/login?error=failed')
	})
})

const write = (method: 'POST' | 'DELETE', body?: object, site = 'same-origin') =>
	new Request('https://vinyl.test/api/session', {
		method,
		headers: { 'sec-fetch-site': site },
		body: body && JSON.stringify(body),
	})

describe('the sign-in with a personal token', () => {
	it('signs the user in as the account of the token', async () => {
		expect((await POST(write('POST', { token: 'mine' }))).status).toBe(204)

		const account = await readAccount()

		expect([account?.username, account?.authorize()]).toEqual(['ada', 'Discogs token=mine'])
	})

	it('tells that Discogs refused the token', async () => {
		discogs.mockResolvedValue(new Response(null, { status: 401 }))

		const answer = await POST(write('POST', { token: 'wrong' }))

		expect([answer.status, await answer.json()]).toEqual([
			422,
			{ message: 'Discogs did not accept this token.' },
		])

		expect(jar.size).toBe(0)
	})

	it.each([[''], ['a b'], ['a\nb'], [1]])('refuses %j, which is no token', async (token) => {
		expect((await POST(write('POST', { token }))).status).toBe(400)

		expect(discogs).not.toHaveBeenCalled()
	})

	it('refuses the page of another site', async () => {
		expect((await POST(write('POST', { token: 'mine' }, 'cross-site'))).status).toBe(403)

		expect(jar.size).toBe(0)
	})
})

describe('the end of a session', () => {
	beforeEach(async () => {
		await POST(write('POST', { token: 'mine' }))
	})

	it('comes with the sign-out, from the app only', async () => {
		expect((await DELETE(write('DELETE', undefined, 'cross-site'))).status).toBe(403)

		expect(jar.size).toBe(1)

		expect((await DELETE(write('DELETE'))).status).toBe(204)

		expect(await readAccount()).toBeUndefined()
	})

	it('does not come from a link to the path of an expired session', async () => {
		expect((await expired()).status).toBe(503)

		expect(jar.size).toBe(1)
	})

	it('comes when a page finds that Discogs refuses the token', async () => {
		discogs.mockResolvedValue(new Response(null, { status: 401 }))

		expect(target(await expired())).toBe('/login?error=expired')

		expect(jar.size).toBe(0)
	})

	it('needs a refusal of the token, and not an outage', async () => {
		const account = await readAccount()

		if (!account) throw new Error('The user is signed in.')

		expect(await isRevoked(account)).toBe(false)

		discogs.mockResolvedValue(new Response(null, { status: 502 }))

		expect(await isRevoked(account)).toBe(false)

		discogs.mockResolvedValue(new Response(null, { status: 401 }))

		expect(await isRevoked(account)).toBe(true)
	})
})
