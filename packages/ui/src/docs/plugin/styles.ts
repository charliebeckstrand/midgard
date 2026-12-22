import { createHash } from 'node:crypto'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadModule, optimize } from '@tailwindcss/node'
import { Scanner } from '@tailwindcss/oxide'
import { Piscina } from 'piscina'
import { compile } from 'tailwindcss'
import { getOrCompute } from '../../utilities/get-or-compute.ts'
import { noop } from '../../utilities/noop.ts'
import { writeFontFiles } from './font-files.ts'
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

// A `@source inline(...)` rule. A `@source not inline(...)` rule does not match.
const SOURCE_INLINE = /@source\s+inline\(\s*(['"]).*?\1\s*\);/g

/**
 * Returns the text of the stylesheet `file` with no `@source inline(...)` rule.
 * Tailwind builds each class of such a rule in each compile. The HTML of a page
 * holds each class that the page uses, so a compile for a page needs no rule.
 */
export function readStylesheet(file: string): string {
	return readFileSync(file, 'utf8').replace(SOURCE_INLINE, '')
}

// The plugins that the compiles of a thread loaded, by the folder and the id of
// the `@plugin` rule. `compile` of `@tailwindcss/node` keeps none, so it imports
// each plugin of `ui/tailwind.css` again for each page.
const plugins = new Map<string, ReturnType<typeof loadModule>>()

function loadPlugin(id: string, base: string) {
	return getOrCompute(plugins, `${base}:${id}`, () => loadModule(id, base, noop))
}

/** Loads the import `id` of a stylesheet in `base`: a relative path, or the `index.css` of a package. */
async function loadStylesheet(id: string, base: string) {
	const file = id.startsWith('.')
		? path.resolve(base, id)
		: fileURLToPath(import.meta.resolve(`${id}/index.css`))

	return { path: file, base: path.dirname(file), content: readStylesheet(file) }
}

/**
 * Compiles `source` for a page whose HTML holds `classes`, minifies the
 * result, and removes the `:is()` that starts a selector where it can
 * ({@link unwrapSelectors}). `source` is the text of a stylesheet in the folder
 * `base`, from {@link readStylesheet}.
 */
export async function compilePage(
	source: string,
	base: string,
	classes: string[],
): Promise<string> {
	// A compiler keeps each class that it builds, so each page gets its own.
	const compiler = await compile(source, { base, loadModule: loadPlugin, loadStylesheet })

	return unwrapSelectors(optimize(compiler.build(classes), { minify: true }).code)
}

/** What each worker of {@link writeCriticalCss} needs for each page. */
export type CriticalCssData = {
	clientDir: string
	/** The path of the site, such as `/` or `/docs/`, which starts the URL of each file in `assets/`. */
	base: string
	stylesheet: string
	/** The text of `stylesheet`, from {@link readStylesheet}. The build reads it one time, and not one time for each page. */
	source: string
	/** The `@font-face` rules of the built stylesheet, from {@link writeFontFiles}. */
	fontFaces: string
}

/** The name of the stylesheet in `assets/` with `css`, from the hash of `css`. */
function pageCssName(css: string): string {
	return `critical-${createHash('sha256').update(css).digest('hex').slice(0, 16)}.css`
}

/**
 * Writes the critical CSS of `page`, and links it from the head of its HTML
 * file. The page is the path of an HTML file relative to `clientDir`. Each
 * worker of {@link writeCriticalCss} runs this function (`styles-worker.ts`).
 */
export async function writePageCss(
	{ clientDir, base, stylesheet, source, fontFaces }: CriticalCssData,
	page: string,
): Promise<void> {
	const file = path.join(clientDir, page)

	const html = readFileSync(file, 'utf8')

	const compiled = await compilePage(source, path.dirname(stylesheet), scanClasses(html))

	const css = compiled.replace(FONT_FACE, '')

	const name = pageCssName(css)

	writeFileSync(path.join(clientDir, 'assets', name), css)

	const style = `<style data-precedence="default" data-href="critical">${fontFaces}</style><link rel="stylesheet" href="${base}assets/${name}" data-precedence="default">`

	// A function gives the text as it is: a string reads `$&` and `$'` as patterns.
	writeFileSync(
		file,
		html.replace('</head>', () => `${style}</head>`),
	)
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
 * pages with the same rules use one file.
 *
 * The `<style>` and the link take the `default` precedence of React, so React
 * puts the full stylesheet after them, and a rule of the full stylesheet wins
 * over the same rule of the page. Only Vite knows the hashed URL of a font
 * file, so the `@font-face` rules come from the built stylesheet, and then
 * leave it. Each basic face gets its font file as a second source
 * ({@link writeFontFiles}).
 *
 * The `@source inline(...)` rules of `ui` add the breakpoint classes that a
 * structure unit makes at run time. The full stylesheet needs each of them,
 * but the CSS of a page needs only those in its HTML ({@link readStylesheet}).
 * With the others, the CSS of the Button page was 497 KB, and without them it
 * was 176 KB.
 *
 * The variants of Tailwind put a `:is()` at the start of some selectors. The
 * critical CSS and the full stylesheet do not keep it ({@link unwrapSelectors}).
 * Thus the browser can skip such a rule when the class and the ancestors of
 * the rule do not match an element, and each page calculates its style faster.
 *
 * A pool with one thread for each core writes the pages
 * (`styles-worker.ts`). On the main thread, the step was the longest part of
 * the build.
 */
export async function writeCriticalCss(
	clientDir: string,
	base: string,
	stylesheet: string,
): Promise<void> {
	const built = builtStylesheet(clientDir, stylesheet)

	const builtCss = readFileSync(built, 'utf8')

	const fontFaces = writeFontFiles(builtCss.match(FONT_FACE)?.join('') ?? '', clientDir, base)

	if (fontFaces.includes('</')) throw new Error('docs: the font faces can close their <style>')

	const threads = availableParallelism()

	const pool = new Piscina<string, void>({
		filename: new URL('./styles-worker.ts', import.meta.url).href,
		name: 'run',
		workerData: {
			clientDir,
			base,
			stylesheet,
			source: readStylesheet(stylesheet),
			fontFaces,
		} satisfies CriticalCssData,
		minThreads: threads,
		maxThreads: threads,
	})

	try {
		await Promise.all(globSync('**/*.html', { cwd: clientDir }).map((page) => pool.run(page)))
	} finally {
		await pool.destroy()
	}

	// The critical CSS of each page holds the `@font-face` rules. Its `<style>`
	// stays in the head, so the full stylesheet needs no copy of them. The basic
	// faces are `data:` URLs, and gzip cannot make their bytes smaller. The full
	// stylesheet gets the selectors of the critical CSS (`compilePage`).
	writeFileSync(built, unwrapSelectors(builtCss.replace(FONT_FACE, '')))
}
