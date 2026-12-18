// @vitest-environment node
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { brotliCompressSync, brotliDecompressSync, constants, gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
	NO_FONTS,
	bodyCache,
	cacheHeaders,
	isFallback,
	pickEncoding,
	readBody,
} from '../../../scripts/docs/build.ts'
import { entityTag, isFresh, securityHeaders, serveDocs } from '../../../scripts/docs/server.ts'
import { markRoot, rootMarks } from '../../server/root-marks.ts'
import { rootRedirect } from '../app/root-redirect.ts'
import { serveFonts } from '../plugin/font-files.ts'
import { findPages } from '../plugin/pages.ts'

// The server of the docs compresses each text file of the build, as a CDN
// does, so a page does not cost the reader its full size. A path with no file
// and no page gets the not-found page with status 404. A client with a current
// copy of a file gets 304 and no body. The root path has no page, so it gets
// a redirect to the first page. Each response has the security headers.

/** The hash of the font file of the basic face of {@link PAGE}. */
const FONT_HASH = '0123456789abcdef'

/**
 * A page with a basic font face, and text with little repetition, so that
 * each level of compression gives other bytes.
 */
const PAGE = `<html lang="en"><head><style>@font-face{font-family:Sans;src:url(data:font/woff2;base64,AAAA),url(/assets/embedded-font-${FONT_HASH}.woff2);font-display:swap}</style></head>${Array.from(
	{ length: 500 },
	(_, index) =>
		`<p>${['Button', 'Badge', 'Card', 'Dialog', 'Menu'][index % 5]} ${(index * 7919) % 1000}</p>`,
).join('')}`

/**
 * {@link PAGE} as the server gives it, with the root classes `classes` and the
 * font files of `fonts`.
 */
function makeContent(classes: string[], fonts: ReadonlySet<string> = NO_FONTS): string {
	return serveFonts(markRoot(PAGE, { classes }), fonts)
}

/** `text` in brotli at `quality`. */
function brotliAt(text: string, quality: number): Buffer {
	return brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: quality } })
}

describe('pickEncoding', () => {
	it('takes brotli, else gzip, for a text file', () => {
		expect(pickEncoding('/a/index.html', 'gzip, deflate, br, zstd')).toBe('br')

		expect(pickEncoding('/a/entry.js', 'gzip, deflate')).toBe('gzip')

		expect(pickEncoding('/a/app.css', 'deflate')).toBeUndefined()

		expect(pickEncoding('/a/index.html', undefined)).toBeUndefined()
	})

	it('reads the weights of the header', () => {
		expect(pickEncoding('/a/index.html', 'br;q=0, gzip;q=0.5')).toBe('gzip')

		expect(pickEncoding('/a/index.html', 'BR;Q=1')).toBe('br')

		expect(pickEncoding('/a/index.html', 'br;Q=0, gzip')).toBe('gzip')

		expect(pickEncoding('/a/index.html', '*')).toBe('br')

		expect(pickEncoding('/a/index.html', 'br;q=0, *')).toBe('gzip')

		expect(pickEncoding('/a/index.html', 'identity, *;q=0')).toBeUndefined()
	})

	it('does not compress a file that has a compressed format', () => {
		expect(pickEncoding('/a/font.woff2', 'br')).toBeUndefined()

		expect(pickEncoding('/a/sample.pdf', 'gzip')).toBeUndefined()
	})
})

describe('cacheHeaders', () => {
	it('varies an HTML file with each header that marks its root', () => {
		expect(cacheHeaders('client/button/index.html').vary).toBe(
			'Cookie, Accept-Language, Sec-CH-UA-Platform, User-Agent, Accept-Encoding',
		)
	})
})

describe('isFallback', () => {
	it('finds the fallback page in each locale, which the server sends with 404', () => {
		expect(isFallback('/client/__spa-fallback.html')).toBe(true)

		expect(isFallback('/client/__spa-fallback.es.html')).toBe(true)

		expect(isFallback('/client/button/index.html')).toBe(false)

		expect(isFallback('/client/assets/entry.client-Bef1esA1.js')).toBe(false)
	})
})

describe('entityTag', () => {
	it('gives a weak tag that changes with the size and the time of the file', () => {
		const tag = entityTag({ size: 314_306, mtimeMs: 1_793_416_000_123.456 })

		expect(tag).toMatch(/^W\/"[\da-f]+-[\da-f]+"$/)

		expect(entityTag({ size: 314_306, mtimeMs: 1_793_416_000_123.456 })).toBe(tag)

		expect(entityTag({ size: 314_307, mtimeMs: 1_793_416_000_123.456 })).not.toBe(tag)

		expect(entityTag({ size: 314_306, mtimeMs: 1_793_416_000_124 })).not.toBe(tag)

		// A copy with other settings of the reader is not current.
		expect(
			entityTag({ size: 314_306, mtimeMs: 1_793_416_000_123.456 }, rootMarks('theme=dark')),
		).not.toBe(tag)
	})
})

describe('isFresh', () => {
	const tag = 'W/"4cbc2-19a3b1c2d3e"'

	it('takes a header that names the tag, with or without W/', () => {
		expect(isFresh(tag, tag)).toBe(true)

		expect(isFresh('"4cbc2-19a3b1c2d3e"', tag)).toBe(true)

		expect(isFresh('W/"old", W/"4cbc2-19a3b1c2d3e"', tag)).toBe(true)

		expect(isFresh('*', tag)).toBe(true)
	})

	it('refuses a missing header or another tag', () => {
		expect(isFresh(undefined, tag)).toBe(false)

		expect(isFresh('', tag)).toBe(false)

		expect(isFresh('W/"4cbc2-19a3b1c2d3f"', tag)).toBe(false)
	})
})

describe('readBody', () => {
	let root = ''

	beforeAll(async () => {
		root = await mkdtemp(path.join(tmpdir(), 'docs-server-'))
	})

	afterAll(() => rm(root, { recursive: true, force: true }))

	it('compresses a body at the levels of its effort', async () => {
		const file = path.join(root, 'index.html')

		await writeFile(file, PAGE)

		const dark = rootMarks('theme=dark')

		const plain = makeContent([])

		const marked = makeContent(['dark'])

		expect(await readBody(file, 'br')).toEqual(brotliAt(plain, 9))

		expect(await readBody(file, 'gzip')).toEqual(gzipSync(plain, { level: 9 }))

		expect(await readBody(file, 'br', dark, NO_FONTS, 'fast')).toEqual(brotliAt(marked, 5))

		expect(await readBody(file, 'gzip', dark, NO_FONTS, 'fast')).toEqual(
			gzipSync(marked, { level: 6 }),
		)

		expect(await readBody(file, 'br', dark)).toEqual(brotliAt(marked, 9))

		expect(String(await readBody(file))).toBe(plain)
	})

	it('keeps a compressed body until the file changes', async () => {
		const file = path.join(root, 'page.html')

		await writeFile(file, 'first')

		const first = await readBody(file, 'br')

		expect(await readBody(file, 'br')).toBe(first)

		await writeFile(file, 'second build')

		await utimes(file, new Date(), new Date(Date.now() + 1000))

		expect(String(brotliDecompressSync(await readBody(file, 'br')))).toBe('second build')
	})
})

describe('bodyCache', () => {
	it('keeps no more bodies than its limit under a flood of keys', async () => {
		const read = bodyCache(50)

		const compressed: string[] = []

		const body = async (key: string) => {
			await read(key, async () => {
				compressed.push(key)

				return Buffer.alloc(10)
			})
		}

		for (let index = 0; index < 1000; index++) await body(`page:${index}`)

		compressed.length = 0

		for (let index = 995; index < 1000; index++) await body(`page:${index}`)

		expect(compressed).toEqual([])

		await body('page:994')

		expect(compressed).toEqual(['page:994'])
	})

	it('drops the body that a reader used least recently', async () => {
		const read = bodyCache(20)

		const compressed: string[] = []

		const body = async (key: string) => {
			await read(key, async () => {
				compressed.push(key)

				return Buffer.alloc(10)
			})
		}

		await body('a')

		await body('b')

		await body('a')

		await body('c')

		await body('a')

		await body('b')

		expect(compressed).toEqual(['a', 'b', 'c', 'b'])
	})

	it('does not keep a body that fails', async () => {
		const read = bodyCache(50)

		await expect(read('page', () => Promise.reject(new Error('disk')))).rejects.toThrow('disk')

		expect(await read('page', async () => Buffer.from('build'))).toEqual(Buffer.from('build'))
	})
})

describe('the root element of a page', () => {
	let root = ''

	beforeAll(async () => {
		root = await mkdtemp(path.join(tmpdir(), 'docs-server-'))

		await mkdir(path.join(root, 'button'))

		await writeFile(path.join(root, 'button', 'index.html'), '<html lang="en"><body></body></html>')
	})

	afterAll(() => rm(root, { recursive: true, force: true }))

	it.each([
		[{ 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, ' class="docs-mod-control"'],
		[{ 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, ''],
		[
			{
				'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
				'sec-ch-ua-platform': '"Windows"',
			},
			' class="docs-mod-control"',
		],
	])('takes the platform of %j', async (headers, classes) => {
		const { origin, server } = await serveDocs(0, 'localhost', root)

		try {
			const response = await fetch(`${origin}/button`, { headers })

			expect(await response.text()).toContain(`<html lang="en"${classes}>`)
		} finally {
			server.close()
		}
	})
})

describe('the compression of a page', () => {
	let root = ''

	beforeAll(async () => {
		root = await mkdtemp(path.join(tmpdir(), 'docs-server-'))

		await mkdir(path.join(root, 'button'))

		await writeFile(path.join(root, 'button', 'index.html'), PAGE)

		await writeFile(path.join(root, 'entry.js'), PAGE)
	})

	afterAll(() => rm(root, { recursive: true, force: true }))

	const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'

	const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'

	it.each([
		{
			name: 'a page with no cookies',
			target: '/button',
			userAgent: windows,
			cookie: '',
			content: makeContent(['docs-mod-control']),
			quality: 9,
		},
		{
			name: 'a page with a cookie that changes nothing',
			target: '/button',
			userAgent: windows,
			cookie: 'session=1',
			content: makeContent(['docs-mod-control']),
			quality: 9,
		},
		{
			name: 'a page with a cookie that marks the root',
			target: '/button',
			userAgent: windows,
			cookie: 'theme=dark',
			content: makeContent(['dark', 'docs-mod-control']),
			quality: 5,
		},
		{
			name: 'a page with the cookie of a font file',
			target: '/button',
			userAgent: mac,
			cookie: `docs-font-${FONT_HASH}=1`,
			content: makeContent([], new Set([FONT_HASH])),
			quality: 5,
		},
		{
			name: 'a file that is not HTML',
			target: '/entry.js',
			userAgent: windows,
			cookie: 'theme=dark',
			content: PAGE,
			quality: 9,
		},
	])(
		'compresses $name at brotli quality $quality',
		async ({ target, userAgent, cookie, content, quality }) => {
			const { origin, server } = await serveDocs(0, 'localhost', root)

			try {
				const response = await fetch(`${origin}${target}`, {
					headers: { 'accept-encoding': 'br', 'user-agent': userAgent, cookie },
				})

				expect(response.headers.get('content-length')).toBe(
					String(brotliAt(content, quality).length),
				)
			} finally {
				server.close()
			}
		},
	)
})

describe('the preload of the critical stylesheet', () => {
	let root = ''

	beforeAll(async () => {
		root = await mkdtemp(path.join(tmpdir(), 'docs-server-'))

		await mkdir(path.join(root, 'button'))

		await mkdir(path.join(root, 'assets'))

		await writeFile(
			path.join(root, 'button', 'index.html'),
			'<html><head><link rel="stylesheet" href="/assets/critical-0123456789abcdef.css" data-precedence="default"></head></html>',
		)

		await writeFile(path.join(root, 'assets', 'critical-0123456789abcdef.css'), 'p{}')
	})

	afterAll(() => rm(root, { recursive: true, force: true }))

	it('goes in the headers of the page, and not of another file', async () => {
		const { origin, server } = await serveDocs(0, 'localhost', root)

		try {
			const page = await fetch(`${origin}/button`)

			expect(page.headers.get('link')).toBe(
				'</assets/critical-0123456789abcdef.css>; rel=preload; as=style',
			)

			const stylesheet = await fetch(`${origin}/assets/critical-0123456789abcdef.css`)

			expect(stylesheet.headers.get('link')).toBeNull()
		} finally {
			server.close()
		}
	})
})

describe('the root path', () => {
	it('goes to the first page of the sidebar, with its query', () => {
		const first = findPages(path.join(import.meta.dirname, '..'))[0]?.path

		expect(rootRedirect('/')).toBe(first)

		expect(rootRedirect('/?lang=es')).toBe(`${first}?lang=es`)

		expect(rootRedirect('/button')).toBeUndefined()
	})

	it('gets a redirect from the server of the docs', async () => {
		const { origin, server } = await serveDocs(0)

		try {
			const response = await fetch(`${origin}/`, { redirect: 'manual' })

			expect(response.status).toBe(302)

			expect(response.headers.get('location')).toBe(rootRedirect('/'))
		} finally {
			server.close()
		}
	})
})

describe('securityHeaders', () => {
	let root = ''

	beforeAll(async () => {
		root = await mkdtemp(path.join(tmpdir(), 'docs-server-'))

		await mkdir(path.join(root, 'button'))

		await writeFile(path.join(root, 'button', 'index.html'), '<html lang="en"><body></body></html>')
	})

	afterAll(() => rm(root, { recursive: true, force: true }))

	it('block plugin content, a base URL, and a form post to another site', () => {
		expect(securityHeaders['content-security-policy']?.split('; ')).toEqual(
			expect.arrayContaining(["object-src 'none'", "base-uri 'none'", "form-action 'self'"]),
		)
	})

	it.each([
		['GET', '/button', 200],
		['GET', '/', 302],
		['PUT', '/button', 405],
	])('are on the response to %s %s, with status %i', async (method, target, status) => {
		const { origin, server } = await serveDocs(0, 'localhost', root)

		try {
			const response = await fetch(`${origin}${target}`, { method, redirect: 'manual' })

			expect(response.status).toBe(status)

			for (const [name, value] of Object.entries(securityHeaders)) {
				expect(response.headers.get(name)).toBe(value)
			}
		} finally {
			server.close()
		}
	})
})
