// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readerFonts } from '../../../scripts/docs/build.ts'
import { serveDocs } from '../../../scripts/docs/server.ts'
import { cachedFonts, fontFileCookie, serveFonts, writeFontFiles } from '../plugin/font-files.ts'

// The critical CSS of a page holds the bytes of each basic font face. The
// build writes the bytes to a font file, which each face gets as a second
// source. The server keeps the bytes in the page until the reader gets the
// file, so the next page that the reader opens is smaller.

/** The bytes of a font file in the test, as base64. */
const BYTES = Buffer.of(0x77, 0x4f, 0x46, 0x32, 1, 2, 3).toString('base64')

/** The `@font-face` rule of a basic face in the critical CSS, as the build writes it. */
const FACE = `@font-face{font-family:Sans;font-display:swap;src:url(data:font/woff2;base64,${BYTES})format("woff2-variations");unicode-range:U+20-7E}`

/** A page with `css` in its head. */
const makePage = (css: string) => `<html><head><style>${css}</style></head><body></body></html>`

describe('the font files of the basic faces', () => {
	let dir = ''

	beforeAll(async () => {
		dir = await mkdtemp(path.join(tmpdir(), 'docs-fonts-'))

		await mkdir(path.join(dir, 'assets'))

		await mkdir(path.join(dir, 'button'))

		await writeFile(path.join(dir, 'button', 'index.html'), makePage(FACE))

		await writeFile(path.join(dir, 'about.html'), '<html><head></head></html>')

		writeFontFiles(dir, '/docs/')
	})

	afterAll(() => rm(dir, { recursive: true, force: true }))

	/** The page that the build wrote, and the path and the hash of its font file. */
	async function readBuild() {
		const html = await readFile(path.join(dir, 'button', 'index.html'), 'utf8')

		const [, url = '', hash = ''] =
			/,url\((\/docs\/assets\/embedded-font-([0-9a-f]{16})\.woff2)\)/.exec(html) ?? []

		return { html, url, hash }
	}

	it('writes the bytes of each face to a file, which the face gets as a second source', async () => {
		const { html, url } = await readBuild()

		expect(html).toContain(
			`src:url(data:font/woff2;base64,${BYTES})format("woff2-variations"),url(${url})format("woff2-variations");`,
		)

		expect(await readFile(path.join(dir, url.replace('/docs/', '')))).toEqual(
			Buffer.from(BYTES, 'base64'),
		)

		expect(await readFile(path.join(dir, 'about.html'), 'utf8')).toBe('<html><head></head></html>')
	})

	it('keeps the bytes for a reader with no file, and prefetches the file', async () => {
		const { html, url } = await readBuild()

		const served = serveFonts(html, new Set())

		expect(served).toContain(`font-display:swap;src:url(data:font/woff2;base64,${BYTES})`)

		expect(served).toContain(
			`<head><link rel="prefetch" href="${url}" as="font" type="font/woff2" crossorigin="">`,
		)
	})

	it('gives the file alone to a reader who has it, preloads it, and blocks the text until it loads', async () => {
		const { html, url, hash } = await readBuild()

		const served = serveFonts(html, cachedFonts(`theme=dark; docs-font-${hash}=1`))

		expect(served).toContain(`font-display:block;src:url(${url})format("woff2-variations");`)

		expect(served).toContain(
			`<head><link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin="">`,
		)

		expect(served).not.toContain('data:font')

		expect(served).not.toContain('rel="prefetch"')
	})

	it('blocks only the faces that the reader has as files', async () => {
		const { html, hash } = await readBuild()

		const other = `@font-face{font-family:Mono;font-display:swap;src:url(data:font/woff2;base64,AAAA)format("woff2"),url(/docs/assets/embedded-font-0123456789abcdef.woff2)format("woff2")}`

		const served = serveFonts(
			html.replace('</style>', `${other}</style>`),
			cachedFonts(`docs-font-${hash}=1`),
		)

		expect(served).toContain('font-family:Sans;font-display:block;')

		expect(served).toContain(
			'font-family:Mono;font-display:swap;src:url(data:font/woff2;base64,AAAA)',
		)
	})

	it('reads the cookie of each font file', () => {
		expect([...cachedFonts('docs-font-0123456789abcdef=1;docs-font-fedcba9876543210=1')]).toEqual([
			'0123456789abcdef',
			'fedcba9876543210',
		])

		expect(cachedFonts('docs-font-0123=1; xdocs-font-0123456789abcdef=1').size).toBe(0)

		expect(cachedFonts(undefined).size).toBe(0)
	})

	it('keeps only the font files of the page from the cookies', async () => {
		const { hash } = await readBuild()

		const page = path.join(dir, 'button', 'index.html')

		expect([
			...(await readerFonts(page, `docs-font-${hash}=1; docs-font-0123456789abcdef=1`)),
		]).toEqual([hash])

		expect((await readerFonts(page, 'docs-font-0123456789abcdef=1')).size).toBe(0)
	})

	it('sets the cookie with the response of a font file, and of no other file', () => {
		expect(fontFileCookie('/client/docs/assets/embedded-font-0123456789abcdef.woff2')).toBe(
			'docs-font-0123456789abcdef=1; Path=/; Max-Age=31536000; SameSite=Lax',
		)

		expect(fontFileCookie('/client/assets/google-sans-flex-latin-DKoLHHIV.woff2')).toBeUndefined()
	})

	it('serves the page by the cookies of the request, with a tag for each set of files', async () => {
		const { url, hash } = await readBuild()

		const { origin, server } = await serveDocs(0, 'localhost', dir)

		try {
			const file = await fetch(`${origin}${url.replace('/docs', '')}`)

			const cookie = file.headers.get('set-cookie')?.split(';')[0] ?? ''

			expect(cookie).toBe(`docs-font-${hash}=1`)

			const first = await fetch(`${origin}/button`)

			const next = await fetch(`${origin}/button`, { headers: { cookie } })

			expect(await first.text()).toContain('data:font')

			expect(await next.text()).not.toContain('data:font')

			expect(next.headers.get('etag')).not.toBe(first.headers.get('etag'))

			// A cookie with a hash that the page does not have changes nothing.
			const forged = await fetch(`${origin}/button`, {
				headers: { cookie: 'docs-font-0123456789abcdef=1' },
			})

			expect(forged.headers.get('etag')).toBe(first.headers.get('etag'))
		} finally {
			server.close()
		}
	})
})
