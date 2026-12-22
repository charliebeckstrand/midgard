/**
 * The server of the docs build: the `ui` service of `.do/app.yaml`,
 * and the server of `docs:preview`, `test:docs-build`, and `docs:parity`.
 * `docs:bench` serves the build with the same paths and cache headers, over HTTP/2.
 *
 * The root path has no page. It gets a redirect to the first page of the
 * docs, with its query ({@link rootRedirect}). A path gets the file at that
 * path, or `index.html` in the directory at that path. Thus `/stepper` gets
 * `stepper/index.html` with no redirect. Any other path gets
 * `__spa-fallback.html`, the not-found page, with status 404. A missing file,
 * such as a chunk that a deploy removed, gets status 404 too.
 * `vite preview` does not do this: it gives the HTML of the root path for
 * `/stepper`.
 *
 * An HTML file also takes the stored settings of the reader on its root
 * element: the theme, the density, the motion, and the sidebar of the
 * appearance, the closed sections of the sidebar of the docs, and the choice
 * of its index rail. The cookies
 * of the request hold them ({@link rootMarks}). Thus the first paint shows the
 * settings with no script. The root element also takes the platform of the
 * reader from the `Sec-CH-UA-Platform` header, else from the `User-Agent`
 * header. Thus a shortcut hint shows the key of that platform from the first
 * paint ({@link shortcutRootClasses}).
 *
 * A page whose address has picks of its playground, such as
 * `/button?variant=outline`, is rendered with the picks, so the first paint
 * shows them (`picks.ts`). When the render fails or takes too long, the server
 * sends the file of the page, and the picks show after hydration.
 *
 * An HTML file holds the bytes of the basic font faces until the reader gets
 * the font files of the faces. The response of each font file sets a cookie,
 * and with that cookie the page loads the file from the cache
 * (`src/docs/plugin/font-files.ts`).
 *
 * The response of an HTML file has a `Link` header that preloads the critical
 * stylesheet of the page ({@link preloadHeader}).
 *
 * ```sh
 * pnpm --filter ui docs:preview   # http://localhost:3456
 * ```
 *
 * A text file, such as HTML, a script, or a stylesheet, goes compressed with
 * brotli, or with gzip for a client that takes no brotli ({@link pickEncoding}).
 * The server keeps the compressed file for each set of root marks and font
 * files in memory, to a limit ({@link bodyCache}). A page that the cookies of
 * a request change takes a faster level of compression ({@link pageEffort}).
 * Each file that is found has an entity tag, so a client that has a current
 * copy gets 304 and no body ({@link isFresh}).
 *
 * Each response has the security headers of the server ({@link securityHeaders}).
 *
 * The service sets `HOST` and `PORT`. It runs the server as one JavaScript
 * file, which `docs:build-server` writes (`src/docs/vite.docs-server.config.ts`).
 * The same script writes the worker that renders the pages with picks
 * (`src/docs/vite.docs-renderer.config.ts`).
 */

import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from 'node:http'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { railRootClasses } from '../../src/docs/app/index-rail/mode.ts'
import { rootRedirect } from '../../src/docs/app/root-redirect.ts'
import { sectionRootClasses } from '../../src/docs/app/section-marks.ts'
import { shortcutRootClasses } from '../../src/docs/kit/shortcut-marks.ts'
import type { RootMarks } from '../../src/server/root-marks.ts'
import { rootMarks } from '../../src/server/root-marks.ts'
import type { Effort, Encoding } from './build.ts'
import {
	CLIENT_DIR,
	NO_FONTS,
	NO_MARKS,
	cacheHeaders,
	fileHeaders,
	fontsKey,
	isFallback,
	listen,
	marksKey,
	pickEncoding,
	preloadHeader,
	readBody,
	readerFonts,
	resolveFile,
} from './build.ts'
import type { PageRenderer } from './page-renderer.ts'
import { createPageRenderer } from './page-renderer.ts'
import { picksKey, readPagePicks, readPicksBody } from './picks.ts'

/**
 * The headers of each response of the server. Another site cannot frame a
 * file, the browser uses only HTTPS, the browser keeps the content type, and
 * another site gets no `Referer`. A page loads no plugin content and no
 * `<base>` element, and a form posts only to the server. A page of the same
 * site can frame a file, because the print of `PdfViewer` loads its PDF file
 * into a hidden frame.
 */
export const securityHeaders: Record<string, string> = {
	'content-security-policy':
		"frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
	'x-frame-options': 'SAMEORIGIN',
	'strict-transport-security': 'max-age=63072000',
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'same-origin',
}

/**
 * The marks of the root element for the headers of a request: the marks of
 * `ui`, a class for each closed section of the sidebar
 * ({@link sectionRootClasses}), a class for the choice of the index rail
 * ({@link railRootClasses}), and a class for a platform that is not Apple
 * ({@link shortcutRootClasses}).
 */
function docsMarks(headers: IncomingHttpHeaders): RootMarks {
	const { cookie } = headers

	return {
		classes: [
			...rootMarks(cookie).classes,
			...sectionRootClasses(cookie),
			...railRootClasses(cookie),
			...shortcutRootClasses(headers['user-agent'], headers['sec-ch-ua-platform']?.toString()),
		],
	}
}

/**
 * The effort of the compression of a page for the headers of a request, with
 * `marks` and the font files of `fonts`. A request with no cookies gets one
 * body for each platform, which many readers share, so the server compresses
 * it at the best level. The cookies of a request can ask for a new body, so a
 * body that the cookies change takes a faster level. Thus a flood of new
 * cookies costs the server less time.
 */
function pageEffort(
	headers: IncomingHttpHeaders,
	marks: RootMarks,
	fonts: ReadonlySet<string>,
): Effort {
	const shared = marksKey(marks) === marksKey(docsMarks({ ...headers, cookie: undefined }))

	return shared && fonts.size === 0 ? 'best' : 'fast'
}

/**
 * The validator of `file`: a weak entity tag from the size and the time of the
 * file. The tag of an HTML file also has the key of the marks on its root and
 * the key of the picks of its address. It also has the key of the font files
 * that the reader has. For one set of keys, each coding of the body is the same content, so
 * one weak tag covers all of them. A new build writes the file again, which
 * changes the tag. A change of the settings of the reader changes the marks,
 * and thus the tag. A font file that the reader gets changes the font sources
 * of the page, and thus the tag.
 */
export function entityTag(
	{ size, mtimeMs }: { size: number; mtimeMs: number },
	marks: RootMarks = NO_MARKS,
	fonts: ReadonlySet<string> = NO_FONTS,
	picks = '',
): string {
	const key = [marksKey(marks), fontsKey(fonts), picksKey(picks)].filter(Boolean).join('-')

	return `W/"${size.toString(16)}-${Math.trunc(mtimeMs).toString(16)}${key ? `-${key}` : ''}"`
}

/**
 * Whether the copy that a client has is current: its `If-None-Match` header
 * names `etag`, or is `*`. The comparison is weak, so `W/` does not count.
 */
export function isFresh(ifNoneMatch: string | undefined, etag: string): boolean {
	if (!ifNoneMatch) return false

	const opaque = (tag: string) => tag.trim().replace(/^W\//, '')

	return ifNoneMatch.split(',').some((tag) => tag.trim() === '*' || opaque(tag) === opaque(etag))
}

/** A page or another file that a request asks for, with what the reader has. */
type Asked = {
	root: string
	file: string
	/** The picks of the address ({@link readPagePicks}). */
	picks: string
	marks: RootMarks
	fonts: ReadonlySet<string>
}

/**
 * The body of a file for the headers of a request, and whether it is the
 * content that the entity tag of the request names. A page with picks whose
 * render fails gives the file of the build, which is not that content.
 */
async function readReply(
	headers: IncomingHttpHeaders,
	asked: Asked,
	encoding: Encoding | undefined,
	renderer: PageRenderer | undefined,
): Promise<{ body: Buffer; tagged: boolean }> {
	const { file, picks, marks, fonts } = asked

	const rendered = await readPicksBody(asked, renderer, encoding, marks, fonts)

	if (rendered) return { body: rendered, tagged: true }

	const effort = file.endsWith('.html') ? pageEffort(headers, marks, fonts) : 'best'

	return { body: await readBody(file, encoding, marks, fonts, effort), tagged: picks === '' }
}

/**
 * Answer a request with the file of its path in the client directory `root`.
 * `renderer` renders a page with the picks of its address. A build with no
 * server bundle has none.
 */
async function respond(
	root: string,
	renderer: PageRenderer | undefined,
	request: IncomingMessage,
	response: ServerResponse,
): Promise<void> {
	// Before hydration, the browser submits a `Form` itself, with a POST to its
	// page. The server sends the page again, as for a GET, and ignores the body.
	if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'POST') {
		response.writeHead(405, { allow: 'GET, HEAD, POST' }).end()

		return
	}

	const file = await resolveFile(root, request.url ?? '/')

	if (file === undefined) {
		response.writeHead(400).end()

		return
	}

	const marks = file.endsWith('.html') ? docsMarks(request.headers) : NO_MARKS

	const fonts = await readerFonts(file, request.headers.cookie).catch(() => NO_FONTS)

	const picks = await readPagePicks(file, request.url ?? '/').catch(() => '')

	const missing = isFallback(file)

	const link = await preloadHeader(file).catch(() => undefined)

	// A file that the server cannot read gives 500, and the server keeps running.
	const stats = await stat(file).catch(() => undefined)

	if (stats === undefined) {
		response.writeHead(500).end()

		return
	}

	// A file that the client has a current copy of gets 304 and no body, so a
	// reload of a page does not download the page again. The not-found page
	// has no validator.
	const etag = missing ? undefined : entityTag(stats, marks, fonts, picks)

	if (etag !== undefined && isFresh(request.headers['if-none-match'], etag)) {
		response.writeHead(304, { etag, ...cacheHeaders(file) }).end()

		return
	}

	const encoding = pickEncoding(file, request.headers['accept-encoding'])

	const asked = { root, file, picks, marks, fonts }

	const reply = await readReply(request.headers, asked, encoding, renderer).catch(() => undefined)

	if (reply === undefined) {
		response.writeHead(500).end()

		return
	}

	const { body, tagged } = reply

	response.writeHead(missing ? 404 : 200, {
		'content-length': body.length,
		...(etag && tagged && { etag }),
		...(link && { link }),
		...fileHeaders(file, encoding),
	})

	response.end(request.method === 'HEAD' ? undefined : body)
}

/**
 * Start the server of the client directory `root` on `host`, and give its
 * origin, such as `http://localhost:3456`. `docs:parity` serves two builds, each
 * from its own directory. The server bundle of a build is in `server` next to
 * its client directory.
 */
export async function serveDocs(
	port: number,
	host = 'localhost',
	root = CLIENT_DIR,
): Promise<{ origin: string; server: Server }> {
	const bundle = path.join(root, '..', 'server', 'index.js')

	const renderer = existsSync(bundle) ? createPageRenderer(bundle) : undefined

	const server = createServer((request, response) => {
		response.setHeaders(new Map(Object.entries(securityHeaders)))

		// The root path has no file. The redirect is temporary, so a browser does
		// not keep it if the root path gets a page again.
		const location = rootRedirect(request.url ?? '/')

		if (location !== undefined) {
			response.writeHead(302, { location }).end()

			return
		}

		// A response that fails gives 500, and the server keeps running.
		respond(root, renderer, request, response).catch(() => {
			if (!response.headersSent) response.writeHead(500)

			response.end()
		})
	})

	server.on('close', () => renderer?.close())

	return { origin: `http://localhost:${await listen(server, port, host)}`, server }
}

// Run as a script, not as an import of `test:docs-build`.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const { origin } = await serveDocs(Number(process.env.PORT ?? 3456), process.env.HOST)

	console.log(`The docs build is at ${origin}`)
}
