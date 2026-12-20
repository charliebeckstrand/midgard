import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { CLIENT_DIR } from '../../../scripts/docs/build'
import { LOCALES } from '../../docs/app/language'

// A size budget for the bundle of the docs app. No other gate sees a bundle
// regression. A stray eager import can pull the dependency of a lazy page into
// the entry chunk, and the type-check, the lint, and the tests still pass.
// This file asserts the two numbers that such a regression moves: the total
// gzip size, and the chunks that each page loads before it hydrates.
//
// The ceilings are loose on purpose. They catch a doubling, and they do not
// hold each kilobyte. A change that grows the bundle for a good reason raises
// the ceiling in the same commit. The growth is then a decision that a person
// made, not a change that nobody saw. Each case writes its measurement to the
// log.

/** The directory of the hashed chunks and assets of the build. */
const ASSETS_DIR = path.join(CLIENT_DIR, 'assets')

/**
 * The page that the build writes with no route content. Its `modulepreload`
 * links are the chunks that each page loads before it hydrates.
 */
const SHELL_PAGE = path.join(CLIENT_DIR, '__spa-fallback.html')

// A `modulepreload` link to a chunk of the build.
const MODULE_PRELOAD = /<link rel="modulepreload" href="\/assets\/([^"]+)"/g

// A `@font-face` rule of a minified stylesheet.
const FONT_FACE = /@font-face\{[^}]*\}/g

// A string that only the parser of `@formatjs/icu-messageformat-parser` holds,
// not its `no-parser` entry.
const PARSER_MARK = 'EXPECT_ARGUMENT_CLOSING_BRACE'

// A name that only the timeline of Motion reads: the option of a sequence that
// `animate()` of Motion plays.
const TIMELINE_MARK = 'defaultTransition'

// A string of each of two packages that the vendor chunk holds: the prefix of
// an arbitrary class in `tailwind-merge`, and the error text of `@formatjs/intl`.
const VENDOR_MARKS = ['arbitrary..', '[@formatjs/intl Error']

type BundleReport = {
	/** The sum of the gzip sizes of the assets of the build. */
	totalGzip: number
	/** The gzip size of the chunks that each page loads before it hydrates. */
	eagerGzip: number
}

/** The file names of the chunks that each page loads before it hydrates. */
function readEagerChunks(): Set<string> {
	const links = fs.readFileSync(SHELL_PAGE, 'utf8').matchAll(MODULE_PRELOAD)

	return new Set(Array.from(links).flatMap(([, file]) => (file === undefined ? [] : [file])))
}

// The critical stylesheet of a page (`writeCriticalCss`). It was in the HTML
// of the page, and the budgets do not count the HTML.
const CRITICAL_CSS = /^critical-[0-9a-f]{16}\.css$/

/** Measures each asset in the build output, except the critical stylesheets of the pages. */
function readBundle(): BundleReport {
	const report: BundleReport = { totalGzip: 0, eagerGzip: 0 }

	const eager = readEagerChunks()

	for (const file of fs.readdirSync(ASSETS_DIR).filter((name) => !CRITICAL_CSS.test(name))) {
		const gzip = gzipSync(fs.readFileSync(path.join(ASSETS_DIR, file))).length

		report.totalGzip += gzip

		if (eager.has(file)) report.eagerGzip += gzip
	}

	return report
}

/**
 * The total holds lazy chunks that no page loads before it hydrates: the
 * grammars and the themes of the `CodeBlock` worker, the code of each example,
 * the API data, the copy of each page in each translated language, and the
 * files that pdf.js loads at run time. Most of its growth is such files, and
 * it does not move the eager sum. The copies of one language add about
 * 475 kB, so the ceiling of the total has a part for each translated language.
 * The stylesheet of the docs writes each breakpoint rule two times: as a media
 * query, and as a container query for the frame of an example (`app.css`).
 * The ceiling of the total has room for the second copy. The editor of
 * Wysiwyg (ProseMirror) is a lazy chunk of about 50 kB.
 * Each Lucide icon that two or more lazy chunks use is a chunk of its own
 * (`Glyph`). Each such chunk adds about 200 bytes of gzip to the total, and
 * the shell does not load these chunks.
 *
 * The eager sum is the chunks that each page preloads: the router, React, the
 * vendors that the shell uses, and the shell. A stray eager import shows up
 * there first.
 */
const BUDGETS = [
	{
		label: 'total gzip',
		budgetKb: 5650 + 500 * (LOCALES.length - 1),
		of: (report: BundleReport) => report.totalGzip,
	},
	{ label: 'eager gzip', budgetKb: 293, of: (report: BundleReport) => report.eagerGzip },
]

describe('the bundle of the docs app', () => {
	const report = readBundle()

	for (const { label, budgetKb, of } of BUDGETS) {
		it(`keeps its ${label} in ${budgetKb} kB`, () => {
			const bytes = of(report)

			console.log(`${label}: ${(bytes / 1024).toFixed(1)} kB (budget ${budgetKb} kB)`)

			// The check uses the bytes. A rounded value would let a small change at the
			// ceiling go over it.
			expect(
				bytes,
				`Trim the regression, or raise the ${label} ceiling in bundle-budget.test.ts in the same commit`,
			).toBeLessThanOrEqual(budgetKb * 1024)
		})
	}

	// The docs plugin `precompileMessages` precompiles each message and gives
	// the `no-parser` entry in place of the message parser. When its alias does
	// not match, the parser comes back at about 8.7 kB, under the eager ceiling.
	// The name of an error kind of the parser is a value that only `parse`
	// reads, so no chunk holds it when the parser is out.
	it('holds no message parser', () => {
		const chunks = fs
			.readdirSync(ASSETS_DIR)
			.filter(
				(file) =>
					file.endsWith('.js') &&
					fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8').includes(PARSER_MARK),
			)

		expect(chunks, 'chunks with the message parser (see `src/docs/plugin/messages.ts`)').toEqual([])
	})

	// `animate()` of Motion always goes through its timeline, which plays a
	// sequence and animates an element, so one call brings that code in. A
	// module that each page loads animates a number with `animateNumber`
	// (`utilities/animate-number.ts`), which brings in only the animation
	// of one value.
	it('loads no Motion timeline before the hydration', () => {
		const chunks = [...readEagerChunks()].filter((file) =>
			fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8').includes(TIMELINE_MARK),
		)

		expect(chunks, 'eager chunks with the timeline of Motion (see `animateNumber`)').toEqual([])
	})

	// The packages of the vendor group (`src/docs/vite.config.ts`) go in a
	// vendor chunk that each page preloads. A change to the
	// shell then does not rename the vendor chunk, so a reader keeps it in the
	// cache after a deploy.
	it('keeps the vendor packages of the shell in a chunk of their own', () => {
		const eager = [...readEagerChunks()]

		const read = (prefix: string) =>
			eager
				.filter((file) => file.startsWith(prefix))
				.map((file) => fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8'))

		const [vendor = '', ...others] = read('vendor-')

		expect(others).toEqual([])

		for (const mark of VENDOR_MARKS) {
			expect(vendor).toContain(mark)

			for (const shell of read('shell-')) expect(shell).not.toContain(mark)
		}
	})

	// Each chunk imports a chunk of the groups by a fixed key, and the import map
	// in the head of each page gives the file of each key (`plugin/import-map.ts`).
	// The browser reads the map only before the first module loads, so the map
	// comes before each link and each script.
	it('maps each chunk of the groups in the head of each page, before the first link', () => {
		const shell = fs.readFileSync(SHELL_PAGE, 'utf8')

		const [, map = '{}'] = /<script type="importmap">(.*?)<\/script>/s.exec(shell) ?? []

		const imports: Record<string, string> = JSON.parse(map).imports ?? {}

		const files = Object.values(imports).map((url) => path.basename(url))

		expect(files.map((file) => file.replace(/-[\w-]{8}\.js$/, '')).sort()).toEqual([
			'framework',
			'kit',
			'rolldown-runtime',
			'shell',
			'vendor',
		])

		for (const file of files) expect(fs.existsSync(path.join(ASSETS_DIR, file))).toBe(true)

		const pages = fs.globSync('**/*.html', { cwd: CLIENT_DIR })

		const misplaced = pages.filter((page) => {
			const html = fs.readFileSync(path.join(CLIENT_DIR, page), 'utf8')

			const head = html.slice(html.indexOf('<head>'))

			return (
				!/^<head>(?:<meta[^>]*>|<title>[^<]*<\/title>)*<script type="importmap">/.test(head) ||
				!html.includes(`<script type="importmap">${map}</script>`)
			)
		})

		expect(misplaced, 'pages with no import map, another map, or a load before the map').toEqual([])

		expect(fs.existsSync(path.join(CLIENT_DIR, 'importmap.json'))).toBe(false)
	})

	// The critical CSS of each page holds the bytes of the basic font faces,
	// which most text uses (`scripts/fonts/build.ts`). The first paint thus has
	// those faces, and no font file loads before it. Each face also has its
	// font file as a second source, which the docs server gives in place of
	// the bytes to a reader who has the file (`src/docs/plugin/font-files.ts`).
	it('holds the basic font faces in the critical CSS, and loads no font file before the first paint', () => {
		const html = fs.readFileSync(SHELL_PAGE, 'utf8')

		const critical = /<style data-precedence="default" data-href="critical">(.*?)<\/style>/s.exec(
			html,
		)

		expect(critical?.[1]?.match(/url\(data:font\/woff2;base64,/g)).toHaveLength(2)

		const files = [
			...(critical?.[1] ?? '').matchAll(/,url\(\/assets\/(embedded-font-[0-9a-f]{16}\.woff2)\)/g),
		]

		expect(files).toHaveLength(2)

		for (const [, file = ''] of files) expect(fs.existsSync(path.join(ASSETS_DIR, file))).toBe(true)

		expect(html).not.toMatch(/<link[^>]+(?:as="font"|\.woff2)/)
	})

	// The rules of the page are in a stylesheet that the head links, and the
	// `<style>` holds only the font faces. A large `<style>` used most of the
	// first slice of the parser, so Chrome painted the sidebar with no main
	// content (`writeCriticalCss`).
	it('links the rules of the page from a stylesheet, and holds only the font faces in the HTML', () => {
		const html = fs.readFileSync(SHELL_PAGE, 'utf8')

		const critical = /<style data-precedence="default" data-href="critical">(.*?)<\/style>/s.exec(
			html,
		)

		expect(critical?.[1]?.replace(FONT_FACE, '')).toBe('')

		const file =
			/<link rel="stylesheet" href="\/assets\/(critical-[0-9a-f]{16}\.css)" data-precedence="default">/.exec(
				html,
			)?.[1]

		expect(fs.existsSync(path.join(ASSETS_DIR, String(file)))).toBe(true)
	})

	// The `<style>` of the critical CSS stays in the head after hydration and
	// after a route change. Thus the full stylesheet needs no second copy of the
	// `@font-face` rules. The basic faces are `data:` URLs, and gzip cannot make
	// their bytes smaller (`writeCriticalCss`).
	it('keeps the font faces in the critical CSS of each page, and not in the full stylesheet', () => {
		const [stylesheet, ...others] = fs.globSync('app-*.css', { cwd: ASSETS_DIR })

		expect(others).toEqual([])

		expect(fs.readFileSync(path.join(ASSETS_DIR, String(stylesheet)), 'utf8')).not.toContain(
			'@font-face',
		)

		const faces = (file: string) =>
			fs
				.readFileSync(path.join(CLIENT_DIR, file), 'utf8')
				.match(/<style data-precedence="default" data-href="critical">.*?<\/style>/s)?.[0]
				.match(FONT_FACE)
				?.join('')

		const shell = faces(path.basename(SHELL_PAGE))

		expect(shell).toMatch(/url\(data:font\/woff2;base64,/)

		const missing = fs
			.globSync('**/*.html', { cwd: CLIENT_DIR })
			.filter((file) => faces(file) !== shell)

		expect(missing, 'pages whose critical CSS lacks the font faces').toEqual([])
	})
})
