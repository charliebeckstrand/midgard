/**
 * The files of the docs build, and how a server of the build serves them:
 * the file of a request-target, its content type, its cache headers, its
 * content coding, and its body. The docs server (`server.ts`) and `docs:bench`
 * serve the build with these rules, and `test:docs-build` reads the build with
 * them. `docs:parity` serves each build with the docs server.
 */

import { globSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import type { AddressInfo, Server } from 'node:net'
import path from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { localeFile } from '../../src/docs/app/language.ts'
import {
	cachedFonts,
	fontFileCookie,
	fontHashes,
	serveFonts,
} from '../../src/docs/plugin/font-files.ts'
import type { RootMarks } from '../../src/server/root-marks.ts'
import { markRoot, rootMarks } from '../../src/server/root-marks.ts'
import { getOrCompute } from '../../src/utilities/get-or-compute.ts'

const brotli = promisify(brotliCompress)

const gzipAsync = promisify(gzip)

/** The client directory of the docs build. */
export const CLIENT_DIR = path.resolve(import.meta.dirname, '..', '..', 'dist', 'docs', 'client')

/**
 * The path of each prerendered page in the client directory `root`, in order,
 * such as `/` and `/button`.
 */
export function prerenderedPages(root = CLIENT_DIR): string[] {
	return globSync('**/index.html', { cwd: root })
		.map((file) => `/${file.replace(/\/?index\.html$/, '')}`)
		.sort()
}

/** The content type of each kind of file in a build. */
const TYPES: Record<string, string> = {
	'.css': 'text/css',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.json': 'application/json',
	'.pdf': 'application/pdf',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
}

/** The content type of `file`, from its extension. An unknown kind is binary data. */
export const contentType = (file: string): string =>
	TYPES[path.extname(file)] ?? 'application/octet-stream'

/**
 * The kinds of file that a server of the build compresses. The other kinds in a build,
 * such as a font or a PDF file, are compressed in their own format.
 */
export const COMPRESSED = new Set(['.css', '.html', '.js', '.json', '.svg'])

/** The hashed files of the build, whose names change with their content. */
const ASSETS = `${path.sep}assets${path.sep}`

/**
 * The cache headers of `file`. A hashed file does not change, so a cache keeps
 * it for a year. An HTML file changes with each deploy, and with the cookies,
 * the locale, and the platform of the request. Thus a cache asks the server
 * each time. A file that the server compresses also changes with the codings
 * that the request takes.
 */
export function cacheHeaders(file: string): Record<string, string> {
	const html = file.endsWith('.html')

	let control = 'public, max-age=3600'

	if (html) control = 'no-cache'
	else if (file.includes(ASSETS)) control = 'public, max-age=31536000, immutable'

	const vary = [
		...(html ? ['Cookie', 'Accept-Language', 'Sec-CH-UA-Platform', 'User-Agent'] : []),
		...(COMPRESSED.has(path.extname(file)) ? ['Accept-Encoding'] : []),
	]

	return vary.length > 0
		? { 'cache-control': control, vary: vary.join(', ') }
		: { 'cache-control': control }
}

/**
 * The headers of a response with the body of `file` in `encoding`: its
 * content type, its coding, and its cache headers. The response of a font
 * file of a basic face also sets the cookie that tells the server that the
 * reader has the file (`src/docs/plugin/font-files.ts`).
 */
export function fileHeaders(file: string, encoding: Encoding | undefined): Record<string, string> {
	const cookie = fontFileCookie(file)

	return {
		'content-type': contentType(file),
		...(encoding && { 'content-encoding': encoding }),
		...(cookie && { 'set-cookie': cookie }),
		...cacheHeaders(file),
	}
}

/** The content codings of the server, in the order that it prefers them. */
const ENCODINGS = ['br', 'gzip'] as const

/** A content coding of the server. */
type Encoding = (typeof ENCODINGS)[number]

/**
 * The content coding of `file` for a request whose `Accept-Encoding` header is
 * `header`: brotli when the client takes it, else gzip, else none. A file that
 * the server does not compress has none. A coding with the weight `q=0` is
 * not taken, and `*` gives its weight to each coding that the header does not
 * name. The names and the parameters of the header have no case, so `BR;Q=0`
 * is the same as `br;q=0`.
 */
export function pickEncoding(file: string, header: string | undefined): Encoding | undefined {
	if (!header || !COMPRESSED.has(path.extname(file))) return undefined

	const weights = new Map(
		header.split(',').map((part) => {
			const [coding = '', ...params] = part
				.toLowerCase()
				.split(';')
				.map((piece) => piece.trim())

			const weight = params.find((param) => param.startsWith('q='))

			return [coding, weight ? Number(weight.slice(2)) : 1]
		}),
	)

	return ENCODINGS.find((coding) => (weights.get(coding) ?? weights.get('*') ?? 0) > 0)
}

/** A key that names `marks`: empty with no marks. */
export function marksKey({ classes }: RootMarks): string {
	return classes.join('+')
}

/**
 * A cache of compressed bodies that keeps at most `limit` bytes. A read moves
 * its body to the end of the cache. When a new body takes the cache past
 * `limit`, the cache drops bodies from the start, which a reader used least
 * recently. Thus a flood of requests with different cookies cannot fill the
 * memory of the server. A body that fails is not kept.
 */
export function bodyCache(limit: number) {
	const entries = new Map<string, { body: Promise<Buffer>; size: number }>()

	let bytes = 0

	return (key: string, compress: () => Promise<Buffer>): Promise<Buffer> => {
		const hit = entries.get(key)

		if (hit) {
			entries.delete(key)

			entries.set(key, hit)

			return hit.body
		}

		const entry = { body: compress(), size: 0 }

		entries.set(key, entry)

		entry.body.then(
			(data) => {
				if (entries.get(key) !== entry) return

				entry.size = data.length

				bytes += data.length

				for (const [old, { size }] of entries) {
					if (bytes <= limit) break

					entries.delete(old)

					bytes -= size
				}
			},
			() => {
				if (entries.get(key) === entry) entries.delete(key)
			},
		)

		return entry.body
	}
}

/**
 * The compressed bodies, by coding, file, the time and size of the file, the
 * marks of the root, and the font files of the reader. The limit holds the
 * whole build in the two codings, with space for many sets of marks.
 */
const bodies = bodyCache(64 * 2 ** 20)

/**
 * The content of `file`. An HTML file has `marks` on its root element, and the
 * font sources for a reader who has the font files of `fonts` ({@link serveFonts}).
 */
async function readContent(
	file: string,
	marks: RootMarks,
	fonts: ReadonlySet<string>,
): Promise<Buffer> {
	const data = await readFile(file)

	if (!file.endsWith('.html')) return data

	return Buffer.from(serveFonts(markRoot(data.toString('utf8'), marks), fonts))
}

/** No marks on the root element. */
export const NO_MARKS = rootMarks()

/** No font file of a basic face in the cache of the reader. */
export const NO_FONTS: ReadonlySet<string> = new Set()

/** The hashes of the font files of each page, by the file, its time, and its size. */
const pageFonts = new Map<string, Promise<ReadonlySet<string>>>()

/**
 * The font files of the basic faces of `file` that the reader got, from the
 * `Cookie` header of a request ({@link cachedFonts}). Only the hashes of the
 * page count. Thus a cookie with another hash adds no body to the memory of
 * the server, and no entity tag.
 */
export async function readerFonts(
	file: string,
	cookies: string | undefined,
): Promise<ReadonlySet<string>> {
	const cached = cachedFonts(cookies)

	if (!file.endsWith('.html') || cached.size === 0) return NO_FONTS

	const { mtimeMs, size } = await stat(file)

	const hashes = await getOrCompute(pageFonts, `${file}:${mtimeMs}:${size}`, () =>
		readFile(file, 'utf8').then(fontHashes),
	)

	return new Set([...hashes].filter((hash) => cached.has(hash)))
}

// The link to the critical stylesheet in the head of a page (`writePageCss`
// in `src/docs/plugin/styles.ts`).
const PAGE_CSS = /<link rel="stylesheet" href="([^"]+)" data-precedence="default">/

/** The `Link` header of each page, by the file, its time, and its size. */
const pagePreloads = new Map<string, Promise<string | undefined>>()

/**
 * The `Link` header of `file`: a preload of the critical stylesheet of a page,
 * or `undefined` for another file. The browser starts to load the stylesheet
 * when the headers come, before it parses the head of the page. The first
 * paint waits for the stylesheet, so this makes the first paint of a first
 * visit come earlier. A CDN can also send the header as an early hint.
 */
export async function preloadHeader(file: string): Promise<string | undefined> {
	if (!file.endsWith('.html')) return undefined

	const { mtimeMs, size } = await stat(file)

	return getOrCompute(pagePreloads, `${file}:${mtimeMs}:${size}`, async () => {
		const href = PAGE_CSS.exec(await readFile(file, 'utf8'))?.[1]

		return href && `<${href}>; rel=preload; as=style`
	})
}

/** A key that names the font files in `fonts`: empty with no files. */
export function fontsKey(fonts: ReadonlySet<string>): string {
	return [...fonts].sort().join('+')
}

/**
 * A key that names the variant of `file` for `marks` and `fonts`: empty for
 * the default body. Only an HTML file has variants.
 */
function variantKey(file: string, marks: RootMarks, fonts: ReadonlySet<string>): string {
	if (!file.endsWith('.html')) return ''

	const key = `${marksKey(marks)}:${fontsKey(fonts)}`

	return key === ':' ? '' : key
}

/**
 * The brotli quality and the gzip level of a body, by its kind. Each reader
 * with no cookies gets the default body, so the server compresses it once at
 * the best level. A reader can ask for a new variant with each new cookie, so
 * a variant takes a faster level. Thus a flood of new cookies costs the server
 * less time.
 */
const LEVELS = {
	default: { br: 9, gzip: 9 },
	variant: { br: 5, gzip: 6 },
} as const satisfies Record<string, Record<Encoding, number>>

/**
 * The body of `file` in `encoding`, or as it is on the disk with no coding.
 * An HTML file has `marks` on its root element ({@link markRoot}). It also has
 * the font sources for a reader who has the font files of `fonts`. The server
 * keeps the compressed file for each set of marks and fonts, as a CDN does,
 * until the cache drops it ({@link bodyCache}). The key holds the time and the
 * size of the file, so a new build at the same path gets new bodies.
 */
export async function readBody(
	file: string,
	encoding?: Encoding,
	marks: RootMarks = NO_MARKS,
	fonts: ReadonlySet<string> = NO_FONTS,
): Promise<Buffer> {
	if (encoding === undefined) return readContent(file, marks, fonts)

	const { mtimeMs, size } = await stat(file)

	const variant = variantKey(file, marks, fonts)

	const level = LEVELS[variant ? 'variant' : 'default'][encoding]

	return bodies(`${encoding}:${file}:${mtimeMs}:${size}:${variant}`, () =>
		readContent(file, marks, fonts).then((data) =>
			encoding === 'br'
				? brotli(data, { params: { [constants.BROTLI_PARAM_QUALITY]: level } })
				: gzipAsync(data, { level }),
		),
	)
}

async function isFile(file: string): Promise<boolean> {
	return (await stat(file).catch(() => null))?.isFile() ?? false
}

/** The HTML file of `file` in `locale`, if the build has one, else `file`. */
async function inLocale(file: string, locale: string): Promise<string> {
	const localized = localeFile(file, locale)

	return localized !== file && (await isFile(localized)) ? localized : file
}

/**
 * The path of a request-target, such as `/button` for `/button?tab=code`, or
 * `undefined` for a target that does not start with `/`, such as `*` or
 * `http://localhost/button`. The server answers such a target with 400.
 *
 * The function does not parse the target as a URL. A URL parse reads the
 * `//button` path as the host `button`, and it throws on a bad host, such as
 * the host of `//[`.
 */
export function targetPathname(target: string): string | undefined {
	return target.startsWith('/') ? target.replace(/[?#].*/s, '') : undefined
}

/** The fallback document of the build: the not-found page, for a path with no file and no page. */
const FALLBACK = '__spa-fallback.html'

/** Whether `file` is the fallback document in a locale, such as `__spa-fallback.es.html`. */
export function isFallback(file: string): boolean {
	return /^__spa-fallback(?:\.[\w-]+)?\.html$/.test(path.basename(file))
}

/**
 * The file that a request-target gets, or `undefined` for a target that has no
 * path (`targetPathname`) or whose path does not decode, such as `/%E0%A4%A`.
 * The server answers such a target with 400. An HTML page goes in `locale`
 * when the build has the page in that locale.
 */
export async function resolveFile(
	root: string,
	target: string,
	locale = 'en',
): Promise<string | undefined> {
	const pathname = targetPathname(target)

	if (pathname === undefined) return undefined

	let decoded: string

	try {
		decoded = decodeURIComponent(pathname)
	} catch {
		return undefined
	}

	const file = path.join(root, decoded)

	// A path that goes out of the build gets the fallback page. The separator
	// keeps out a directory next to the build whose name starts with its name.
	if (file.startsWith(`${root}${path.sep}`)) {
		if (await isFile(file)) return file

		const index = path.join(file, 'index.html')

		if (await isFile(index)) return inLocale(index, locale)
	}

	return inLocale(path.join(root, FALLBACK), locale)
}

/** Starts `server` on `port` of `host`, and gives its port. Port 0 gives a free port. */
export async function listen(server: Server, port: number, host: string): Promise<number> {
	await new Promise<void>((done) => server.listen(port, host, done))

	return (server.address() as AddressInfo).port
}
