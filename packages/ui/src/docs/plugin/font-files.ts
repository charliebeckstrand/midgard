import { createHash } from 'node:crypto'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

// The critical CSS of each page holds the bytes of the basic font faces as
// `data:` URLs (`scripts/fonts/build.ts`). Thus the first paint has the fonts,
// and it waits for no font request. The HTML is not in the cache of the
// browser, so each page that a reader opens from a link sends those bytes
// again. They are most of the bytes of the page.
//
// The build thus writes the bytes of each basic face to a font file. Each
// face gets that file as a second source. The browser takes the first source,
// the `data:` URL, and does not load the file. The server of the docs sends
// the `data:` URLs until the reader gets the files. The page prefetches each
// file, and the response of each file sets a cookie. With the cookie of a
// file, the server removes the `data:` URL of its face. The browser then loads
// the file from its cache. A browser that removed the file from its cache
// loads it again, and the cookie stays. A face with only its file thus gets
// `font-display: block`, so that the text waits for the file for a maximum of
// 3 seconds, and does not show in the fallback font first.

/** The cookie that tells the server that the reader got the font file with `hash`. */
const fontCookieName = (hash: string): string => `docs-font-${hash}`

/** The font file of a basic face, and the hash of its bytes. */
const FONT_FILE = /\/embedded-font-([0-9a-f]{16})\.woff2$/

/** A `data:` URL of a basic face, with the format that comes after it. */
const DATA_SOURCE = /url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)(format\("[^"]*"\))?/g

/**
 * The `data:` URL of a basic face and the file after it, which
 * {@link writeFontFiles} writes. The groups are the file source, the path of
 * the file, and the hash of its bytes.
 */
const FACE_SOURCES =
	/url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\)(?:format\("[^"]*"\))?,(url\(([^)]*\/embedded-font-([0-9a-f]{16})\.woff2)\)(?:format\("[^"]*"\))?)/g

/** An `@font-face` rule in the critical CSS. */
const FONT_FACE = /@font-face\{[^}]*\}/g

/** The `font-display` descriptor of an `@font-face` rule. */
const FONT_DISPLAY = /font-display:[^;}]*/

/** The cookie has the age that the cache headers give a hashed file (`cacheHeaders` in `scripts/docs/build.ts`). */
const COOKIE_AGE = 31_536_000

/** The name of the font file with `bytes`, from the hash of the bytes. */
function fontFileName(bytes: Buffer): string {
	return `embedded-font-${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.woff2`
}

/**
 * Writes the bytes of each basic face in the HTML files in `dir` to a font
 * file in `assets/`, and gives each face its file as a second source. `base`
 * is the path of the site that the build is for, such as `/` or `/docs/`.
 */
export function writeFontFiles(dir: string, base: string): void {
	const written = new Set<string>()

	for (const page of globSync('**/*.html', { cwd: dir })) {
		const file = path.join(dir, page)

		const html = readFileSync(file, 'utf8')

		const result = html.replace(DATA_SOURCE, (source, data: string, format = '') => {
			const bytes = Buffer.from(data, 'base64')

			const name = fontFileName(bytes)

			if (!written.has(name)) {
				writeFileSync(path.join(dir, 'assets', name), bytes)

				written.add(name)
			}

			return `${source},url(${base}assets/${name})${format}`
		})

		if (result !== html) writeFileSync(file, result)
	}
}

/**
 * The hash of each font file that the reader got, from the cookies of a
 * request: each `docs-font-<hash>` cookie. A cookie can hold any hash, so a
 * server keeps only the hashes of a page ({@link fontHashes}).
 */
export function cachedFonts(cookies = ''): ReadonlySet<string> {
	return new Set(
		[...cookies.matchAll(/(?:^|;)\s*docs-font-([0-9a-f]{16})=/g)].map(([, hash]) => hash ?? ''),
	)
}

/** The hash of the font file of each basic face in `html`. */
export function fontHashes(html: string): ReadonlySet<string> {
	return new Set([...html.matchAll(FACE_SOURCES)].map(([, , , hash]) => hash ?? ''))
}

/**
 * The HTML of a page for a reader who got the font file of each hash in
 * `cached`. A face whose file the reader got loses its `data:` URL, so the
 * browser loads the file from its cache. That face gets `font-display: block`.
 * A browser can remove the file from its cache, and the text must then wait for
 * the file, not show in the fallback font first. The page preloads the file.
 * Without the preload, the browser starts to read the file from its cache only
 * when the layout needs the face. The first paint can then come before the
 * file, and show no text. For each other face, the page keeps the `data:` URL
 * and prefetches the file. Thus the next page that the reader opens is smaller.
 */
export function serveFonts(html: string, cached: ReadonlySet<string>): string {
	const links: string[] = []

	const result = html.replace(FONT_FACE, (face) => {
		let fileOnly = false

		const served = face.replace(
			FACE_SOURCES,
			(sources, file: string, url: string, hash: string) => {
				fileOnly = cached.has(hash)

				links.push(
					`<link rel="${fileOnly ? 'preload' : 'prefetch'}" href="${url}" as="font" type="font/woff2" crossorigin="">`,
				)

				return fileOnly ? file : sources
			},
		)

		return fileOnly ? served.replace(FONT_DISPLAY, 'font-display:block') : served
	})

	// The links come first in the head, so that each load starts before the
	// browser parses the critical CSS.
	return links.length > 0 ? result.replace('<head>', `<head>${links.join('')}`) : result
}

/**
 * The `Set-Cookie` header of the response of a font file of a basic face at
 * `pathname`, or `undefined` for another file. The cookie tells the server
 * that the reader got the file ({@link serveFonts}).
 */
export function fontFileCookie(pathname: string): string | undefined {
	const hash = FONT_FILE.exec(pathname)?.[1]

	return hash === undefined
		? undefined
		: `${fontCookieName(hash)}=1; Path=/; Max-Age=${COOKIE_AGE}; SameSite=Lax`
}
