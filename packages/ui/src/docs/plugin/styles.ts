import { createHash } from 'node:crypto'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { compile, optimize } from '@tailwindcss/node'
import { Scanner } from '@tailwindcss/oxide'
import { Piscina } from 'piscina'
import { noop } from '../../utilities/noop.ts'
import { unwrapSelectors } from './selectors.ts'

// A `@font-face` rule of a minified stylesheet. The rule holds no nested block.
const FONT_FACE = /@font-face\{[^}]*\}/g

// The path of the built copy of `stylesheet` in `clientDir`.
function builtStylesheet(clientDir: string, stylesheet: string): string {
	const [built, ...others] = globSync(`assets/${path.basename(stylesheet, '.css')}-*.css`, {
		cwd: clientDir,
	})

	if (!built || others.length > 0) throw new Error(`docs: no single built copy of ${stylesheet}`)

	return path.join(clientDir, built)
}

// The characters that React escapes in the HTML that it renders, by reference.
const REFERENCES: Readonly<Record<string, string>> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#x27;': "'",
}

const REFERENCE = /&(?:amp|lt|gt|quot|#x27);/g

/**
 * Returns the class candidates in the HTML of a page. React writes `&`, `<`,
 * `>`, `"`, and `'` in an attribute as a character reference, and the scanner
 * reads the reference as text. The scanner thus reads the HTML with each
 * reference changed back to its character. Otherwise it does not find a class
 * such as `[:root[data-theme]_&]:contents` or `has-[>:disabled]:opacity-50`.
 */
export function scanClasses(html: string): string[] {
	const text = html.replace(REFERENCE, (reference) => REFERENCES[reference] ?? reference)

	return new Scanner({}).scanFiles([{ content: text, extension: 'html' }])
}

// A comment of a stylesheet.
const COMMENT = /\/\*[\s\S]*?\*\//g

// The list of a `@source inline(...)` rule. A `@source not inline(...)` rule does not match.
const SOURCE_INLINE = /@source\s+inline\(\s*(['"])(.*?)\1\s*\)/g

// An `@import` of a stylesheet by a relative path.
const RELATIVE_IMPORT = /@import\s+(['"])(\.{1,2}\/[^'"]+\.css)\1/g

/**
 * Expands the braces of a class of `@source inline(...)`, as Tailwind does.
 * `{one,two}-{a,b}` gives `one-a`, `one-b`, `two-a`, and `two-b`. A brace can
 * hold a brace. A range, such as `{1..6}`, stays as it is. The docs
 * stylesheet scans this folder, so the examples are not Tailwind classes.
 */
export function expandBraces(pattern: string): string[] {
	const open = pattern.indexOf('{')

	if (open < 0) return [pattern]

	const options: string[] = []

	let depth = 0

	let start = open + 1

	for (let index = open; index < pattern.length; index++) {
		const char = pattern[index]

		if (char === '{') depth++
		else if (char === ',' && depth === 1) {
			options.push(pattern.slice(start, index))

			start = index + 1
		} else if (char === '}' && --depth === 0) {
			options.push(pattern.slice(start, index))

			const [head, tail] = [pattern.slice(0, open), pattern.slice(index + 1)]

			if (options.length === 1)
				return expandBraces(tail).map((rest) => `${head}{${options[0]}}${rest}`)

			return options.flatMap((option) => expandBraces(`${head}${option}${tail}`))
		}
	}

	return [pattern]
}

/**
 * Returns each class that a `@source inline(...)` rule adds, in `stylesheet`
 * and in each stylesheet that it imports by a relative path.
 */
export function inlineClasses(stylesheet: string): string[] {
	const classes = new Set<string>()

	const read = new Set<string>()

	const visit = (file: string) => {
		if (read.has(file)) return

		read.add(file)

		const text = readFileSync(file, 'utf8').replace(COMMENT, '')

		for (const [, , list = ''] of text.matchAll(SOURCE_INLINE)) {
			for (const pattern of list.split(/\s+/).filter(Boolean)) {
				for (const name of expandBraces(pattern)) classes.add(name)
			}
		}

		for (const [, , relative = ''] of text.matchAll(RELATIVE_IMPORT)) {
			visit(path.resolve(path.dirname(file), relative))
		}
	}

	visit(stylesheet)

	return [...classes]
}

/**
 * Compiles `source` for a page whose HTML holds `classes`, minifies the
 * result, and removes the `:is()` that starts a selector where it can
 * ({@link unwrapSelectors}). `base` is the folder of `source`, and `inline`
 * holds the classes of its `@source inline(...)` rules ({@link inlineClasses}).
 *
 * Tailwind builds each class of `@source inline(...)` in each compile. The
 * HTML holds each class that the page uses, so the compile leaves out the
 * others. A class with a quote cannot go in the rule, so it stays.
 */
export async function compilePage(
	source: string,
	base: string,
	inline: readonly string[],
	classes: string[],
): Promise<string> {
	const used = new Set(classes)

	const unused = inline.filter((name) => !used.has(name) && !/['"]/.test(name))

	const input = unused.length > 0 ? `${source}\n@source not inline('${unused.join(' ')}');` : source

	// A compiler keeps each class that it builds, so each page gets its own.
	const compiler = await compile(input, { base, onDependency: noop })

	return unwrapSelectors(optimize(compiler.build(classes), { minify: true }).code)
}

/** What each worker of {@link writeCriticalCss} needs for each page. */
export type CriticalCssData = {
	clientDir: string
	/** The path of the site, such as `/` or `/docs/`, which starts the URL of each file in `assets/`. */
	base: string
	stylesheet: string
	/** The text of `stylesheet`. The build reads it one time, and not one time for each page. */
	source: string
	/** The `@font-face` rules of the built stylesheet. */
	fontFaces: string
	/** The classes of the `@source inline(...)` rules of `stylesheet` ({@link inlineClasses}). */
	inline: string[]
}

/** The name of the stylesheet in `assets/` with `css`, from the hash of `css`. */
function pageCssName(css: string): string {
	return `critical-${createHash('sha256').update(css).digest('hex').slice(0, 16)}.css`
}

/**
 * Writes the critical CSS of `pages`, and links it from the head of each HTML
 * file. Each page is a path of an HTML file relative to `clientDir`, and the
 * pages are the copies of one page in each locale ({@link writeCriticalCss}).
 * Each worker of {@link writeCriticalCss} runs this function (`styles-worker.ts`).
 */
export async function writePageCss(
	{ clientDir, base, stylesheet, source, fontFaces, inline }: CriticalCssData,
	pages: readonly string[],
): Promise<void> {
	const files = pages.map((page) => {
		const file = path.join(clientDir, page)

		return { file, html: readFileSync(file, 'utf8') }
	})

	const classes = files.flatMap(({ html }) => scanClasses(html))

	const compiled = await compilePage(source, path.dirname(stylesheet), inline, classes)

	const css = compiled.replace(FONT_FACE, '')

	const name = pageCssName(css)

	writeFileSync(path.join(clientDir, 'assets', name), css)

	const style = `<style data-precedence="default" data-href="critical">${fontFaces}</style><link rel="stylesheet" href="${base}assets/${name}" data-precedence="default">`

	for (const { file, html } of files) {
		// A function gives the text as it is: a string reads `$&` and `$'` as patterns.
		writeFileSync(
			file,
			html.replace('</head>', () => `${style}</head>`),
		)
	}
}

/**
 * The HTML files in `clientDir` in groups: each page with its copies in the
 * other locales, as `copies` gives them.
 */
function pageGroups(clientDir: string, copies: (page: string) => string[]): string[][] {
	const files = new Set(globSync('**/*.html', { cwd: clientDir }))

	const groups = [...files].map((file): [string, ...string[]] => [
		file,
		...copies(file).filter((copy) => files.has(copy)),
	])

	const grouped = new Set(groups.flatMap(([, ...others]) => others))

	return groups.filter(([file]) => !grouped.has(file))
}

/**
 * Writes the critical CSS of each prerendered page: a stylesheet in `assets/`
 * with the rules of the page, and a `<style>` with the `@font-face` rules. The
 * head of the HTML holds the `<style>` and a link to the stylesheet.
 *
 * Tailwind's `Scanner` finds the classes in the HTML of the page, and
 * Tailwind compiles `stylesheet` for those classes only. The `dark:` variant
 * of a class comes with it, and each page gets the base rules of the density
 * scopes. So each appearance and each density step paints correctly before
 * the full stylesheet loads. The full stylesheet loads after hydration
 * (`app/root.tsx`).
 *
 * The rules of the page are in a file, and not in the HTML. Chrome parses the
 * HTML in slices of about 10 ms, and it can paint between two slices. A
 * `<style>` of 100 KB used most of the first slice, so the slice stopped in the
 * sidebar, and a frame showed the sidebar with no main content. The browser
 * parses a linked stylesheet outside the slices of the HTML. The stylesheet
 * blocks the first paint until it loads. Its name has the hash of its content,
 * so it stays in the cache of the browser, and the docs server sends a
 * preload of it in the headers of the page (`scripts/docs/build.ts`). The
 * copies of a page in each locale, and each page with the same rules, use one
 * file.
 *
 * The `<style>` and the link take the `default` precedence of React, so React
 * puts the full stylesheet after them, and a rule of the full stylesheet wins
 * over the same rule of the page. Only Vite knows the hashed URL of a font
 * file, so the `@font-face` rules come from the built stylesheet, and then
 * leave it.
 *
 * The `@source inline(...)` rules of `ui` add the breakpoint classes that a
 * structure unit makes at run time. The full stylesheet needs each of them,
 * but the CSS of a page needs only those in its HTML. With the others, the
 * CSS of the Button page was 497 KB, and without them it was 176 KB.
 *
 * The variants of Tailwind put a `:is()` at the start of some selectors. The
 * critical CSS and the full stylesheet do not keep it ({@link unwrapSelectors}).
 * Thus the browser can skip such a rule when the class and the ancestors of
 * the rule do not match an element, and each page calculates its style faster.
 *
 * A pool with one thread for each core writes the pages
 * (`styles-worker.ts`). On the main thread, the step was the longest part of
 * the build.
 *
 * `copies` gives the paths of the copies of a page in the other locales. The
 * copies of a page show the same structure, so they get one compile, for the
 * classes of all the copies. A copy gets a rule only when the classes of
 * another copy need it.
 */
export async function writeCriticalCss(
	clientDir: string,
	base: string,
	stylesheet: string,
	copies: (page: string) => string[],
): Promise<void> {
	const built = builtStylesheet(clientDir, stylesheet)

	const builtCss = readFileSync(built, 'utf8')

	const fontFaces = builtCss.match(FONT_FACE)?.join('') ?? ''

	if (fontFaces.includes('</')) throw new Error('docs: the font faces can close their <style>')

	const threads = availableParallelism()

	const pool = new Piscina<readonly string[], void>({
		filename: new URL('./styles-worker.ts', import.meta.url).href,
		name: 'run',
		workerData: {
			clientDir,
			base,
			stylesheet,
			source: readFileSync(stylesheet, 'utf8'),
			fontFaces,
			inline: inlineClasses(stylesheet),
		} satisfies CriticalCssData,
		minThreads: threads,
		maxThreads: threads,
	})

	try {
		await Promise.all(pageGroups(clientDir, copies).map((pages) => pool.run(pages)))
	} finally {
		await pool.destroy()
	}

	// The critical CSS of each page holds the `@font-face` rules. Its `<style>`
	// stays in the head, so the full stylesheet needs no copy of them. The basic
	// faces are `data:` URLs, and gzip cannot make their bytes smaller. The full
	// stylesheet gets the selectors of the critical CSS (`compilePage`).
	writeFileSync(built, unwrapSelectors(builtCss.replace(FONT_FACE, '')))
}
