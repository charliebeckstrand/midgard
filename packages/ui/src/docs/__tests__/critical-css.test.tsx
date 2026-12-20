// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, onTestFinished } from 'vitest'
import { preloadHeader } from '../../../scripts/docs/build.ts'
import {
	compilePage,
	expandBraces,
	inlineClasses,
	scanClasses,
	writePageCss,
} from '../plugin/styles.ts'

describe('scanClasses', () => {
	it.each([
		'[:root[data-theme]_&]:contents',
		'has-[>:disabled]:opacity-50',
		"after:content-['']",
		'[&>[data-slot=field]+[data-slot]]:mt-2',
	])('finds %s in the HTML that React renders', (name) => {
		const html = renderToStaticMarkup(<span className={`hidden ${name}`} />)

		expect(scanClasses(html)).toEqual(expect.arrayContaining(['hidden', name]))
	})
})

describe('expandBraces', () => {
	it.each([
		['plain', ['plain']],
		['{one,two}-{a,b}', ['one-a', 'one-b', 'two-a', 'two-b']],
		['{one,two-{a,b}}-end', ['one-end', 'two-a-end', 'two-b-end']],
		['token-[1,2]', ['token-[1,2]']],
		['range-{1..6}', ['range-{1..6}']],
	])('expands %s', (pattern, names) => {
		expect(expandBraces(pattern)).toEqual(names)
	})
})

describe('the critical CSS of a page', { timeout: 30_000 }, () => {
	const stylesheet = path.join(import.meta.dirname, '..', 'app', 'app.css')

	const source = readFileSync(stylesheet, 'utf8')

	const base = path.dirname(stylesheet)

	const inline = inlineClasses(stylesheet)

	it('finds the classes of the `@source inline(...)` rules of ui', () => {
		expect(inline).toEqual(expect.arrayContaining(['sm:mt-auto', '2xl:grid-cols-6', 'md:flex-col']))
	})

	// Tailwind expands each rule itself. When the list misses a class of a rule,
	// Tailwind builds that class for a page with no classes.
	it('builds no utility for a page with no classes', async () => {
		expect(await compilePage(source, base, inline, [])).not.toMatch(/@layer utilities\s*\{/)
	})

	it('keeps each class of a rule that the page uses', async () => {
		const css = await compilePage(source, base, inline, ['sm:grid-cols-2'])

		expect(css).toContain('.sm\\:grid-cols-2{')

		expect(css).not.toContain('.sm\\:grid-cols-3{')
	})

	it('removes the `:is()` that the `*:` variant puts at the start of a selector', async () => {
		const css = await compilePage(source, base, inline, ['*:hidden'])

		expect(css).toContain('.\\*\\:hidden>*{')

		expect(css).not.toContain(':is(.\\*\\:hidden')
	})

	// A `<style>` of 100 KB in the head used most of the first slice of the
	// parser, so Chrome painted the sidebar before the main content.
	it('writes the rules of the page to a stylesheet, which the head links and the server preloads', async () => {
		const clientDir = mkdtempSync(path.join(tmpdir(), 'docs-critical-'))

		onTestFinished(() => rmSync(clientDir, { recursive: true, force: true }))

		mkdirSync(path.join(clientDir, 'assets'))

		const file = path.join(clientDir, 'index.html')

		writeFileSync(file, '<html><head></head><body class="hidden"></body></html>')

		const fontFaces = '@font-face{font-family:Basic}'

		await writePageCss({ clientDir, base: '/docs/', stylesheet, source, fontFaces, inline }, [
			'index.html',
		])

		const html = readFileSync(file, 'utf8')

		const href =
			/<link rel="stylesheet" href="\/docs\/(assets\/critical-[0-9a-f]{16}\.css)" data-precedence="default">/.exec(
				html,
			)?.[1]

		expect(href).toBeDefined()

		expect(readFileSync(path.join(clientDir, String(href)), 'utf8')).toContain('.hidden{')

		expect(html).toContain(
			`<style data-precedence="default" data-href="critical">${fontFaces}</style>`,
		)

		expect(html).not.toContain('.hidden{')

		expect(await preloadHeader(file)).toBe(`</docs/${href}>; rel=preload; as=style`)
	})

	// A replacement string reads `$&` as the text of the match.
	it('writes CSS that holds a `$` pattern as it is', async () => {
		const clientDir = mkdtempSync(path.join(tmpdir(), 'docs-critical-'))

		onTestFinished(() => rmSync(clientDir, { recursive: true, force: true }))

		mkdirSync(path.join(clientDir, 'assets'))

		const file = path.join(clientDir, 'index.html')

		writeFileSync(file, `<html><head></head><body class="content-['$&']"></body></html>`)

		await writePageCss(
			{
				clientDir,
				base: '/',
				stylesheet,
				source,
				fontFaces: "@font-face{src:local('$&')}",
				inline,
			},
			['index.html'],
		)

		const html = readFileSync(file, 'utf8')

		expect(html).toContain("@font-face{src:local('$&')}")

		const href = /href="\/(assets\/[^"]+)"/.exec(html)?.[1] ?? ''

		expect(existsSync(path.join(clientDir, href))).toBe(true)

		expect(readFileSync(path.join(clientDir, href), 'utf8')).toContain('--tw-content:"$&"')
	})
})
