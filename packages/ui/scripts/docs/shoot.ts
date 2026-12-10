/**
 * Takes screenshots of pages of the docs app, for the browser check of a UI
 * change. The `inspect` skill (`.claude/skills/inspect/SKILL.md`) tells how to
 * use it.
 *
 * The script opens each page at each width, in each theme, with reduced
 * motion. It waits for events of the page, not for a time: hydration, the
 * stylesheet, the fonts, and the end of each CSS transition. It then takes a
 * screenshot of the viewport, or of each element that `--selector` finds. Each
 * line of the console and each error of the page goes into `console.log` in
 * the output directory.
 *
 * ```sh
 * pnpm --filter ui docs:shoot <out dir> --pages /button,/modules/chart
 * pnpm --filter ui docs:shoot <out dir> --pages /sheet --widths 390 --themes dark --debug --steps open-sheet.ts
 * ```
 *
 * Options:
 *
 * - `--origin`: the address of the docs app, `http://localhost:3456` by default:
 *   the port of the dev server and of `docs:preview`.
 *   Give the server of a worktree of `main` to shoot the base.
 * - `--widths 390,1200` and `--themes light,dark`: the defaults.
 * - `--height`: the height of the viewport, 900 by default. The docs scroll in
 *   a box, not in the window, so a tall viewport shoots a full page.
 * - `--scale`: the `deviceScaleFactor`, 1 by default. Give 2 for a screenshot
 *   that a person reads.
 * - `--selector`: a CSS selector. The script scrolls to each element that
 *   matches and shoots that element, not the viewport. A page with no match
 *   fails.
 * - `--debug`: opens each page with `?debug`, so the console gets each script
 *   call that scrolls or moves the focus, and each change of the viewport
 *   heights. Eruda then shows its button in the screenshots.
 * - `--init <file.js>`: a script that runs in each page before the scripts of
 *   the page, such as a probe that logs to the console.
 * - `--steps <file.ts>`: a module with a default export,
 *   `(page: Page) => Promise<void>`. It runs after the page settles and before
 *   the screenshots, such as to open an overlay. The script waits for the page
 *   to settle again after it.
 *
 * A path that does not exist in the docs still gives a page, the not-found
 * page. Look at the screenshots before you use them.
 */

import { appendFileSync, writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import type { BrowserContext, Page } from 'playwright'
import { chromium } from 'playwright'
import { THEME } from '../../src/providers/appearance/appearance-storage.ts'
import { CONTENT_HYDRATED, HYDRATED, STILL, STYLED } from './probes.ts'

/** The time limit for each wait of a page, in ms. */
const PAGE_TIMEOUT = 30_000

type Theme = 'light' | 'dark'

type Steps = (page: Page) => Promise<void>

type Options = {
	out: string
	origin: string
	pages: string[]
	widths: number[]
	themes: Theme[]
	height: number
	scale: number
	selector?: string
	debug: boolean
	init?: string
	steps?: Steps
}

/** The name of a page in a file name: `/modules/chart` gives `modules_chart`. */
function slug(route: string): string {
	return route.replace(/^\/+|\/+$/g, '').replaceAll('/', '_') || 'index'
}

/** A list of positive integers from a comma list, or the script stops. */
function readNumbers(name: string, value: string): number[] {
	const numbers = value.split(',').map(Number)

	if (numbers.some((number) => !Number.isInteger(number) || number < 1)) {
		throw new Error(`docs:shoot: \`--${name}\` takes positive integers, not \`${value}\`.`)
	}

	return numbers
}

/** Waits until the content of the page hydrated, the page has its styles and fonts, and it runs no transition. */
async function settle(page: Page): Promise<void> {
	await page.waitForFunction(HYDRATED, null, { timeout: PAGE_TIMEOUT })

	await page.waitForFunction(STYLED, null, { timeout: PAGE_TIMEOUT })

	await page.waitForFunction(CONTENT_HYDRATED, null, { timeout: PAGE_TIMEOUT })

	await page.evaluate(() => document.fonts.ready.then(() => undefined))

	// Two frames let an effect of the last commit render, such as a demo that
	// mounts when it scrolls into view.
	await page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			),
	)

	await page.waitForFunction(STILL, null, { timeout: PAGE_TIMEOUT })
}

/** Opens a context for one theme and one width. */
async function openContext(
	browser: Awaited<ReturnType<typeof chromium.launch>>,
	options: Options,
	theme: Theme,
	width: number,
): Promise<BrowserContext> {
	const context = await browser.newContext({
		viewport: { width, height: options.height },
		deviceScaleFactor: options.scale,
		colorScheme: theme,
		reducedMotion: 'reduce',
	})

	await context.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
		key: THEME.key,
		value: theme,
	})

	if (options.init) await context.addInitScript({ path: options.init })

	return context
}

/** Shoots one page in one context, and returns the count of screenshots. */
async function shootPage(page: Page, options: Options, route: string, name: string) {
	const url = new URL(route, options.origin)

	if (options.debug) url.searchParams.set('debug', '')

	await page.goto(url.href)

	await settle(page)

	if (options.steps) {
		await options.steps(page)

		await settle(page)
	}

	if (!options.selector) {
		await page.screenshot({ path: path.join(options.out, `${name}.png`), animations: 'disabled' })

		return 1
	}

	const elements = page.locator(options.selector)

	const count = await elements.count()

	if (count === 0) throw new Error(`no element matches \`${options.selector}\``)

	for (let index = 0; index < count; index++) {
		const element = elements.nth(index)

		await element.scrollIntoViewIfNeeded()

		await settle(page)

		await element.screenshot({
			path: path.join(options.out, `${name}-${String(index).padStart(2, '0')}.png`),
			animations: 'disabled',
		})
	}

	return count
}

async function shoot(options: Options): Promise<number> {
	await mkdir(options.out, { recursive: true })

	const log = path.join(options.out, 'console.log')

	writeFileSync(log, '')

	const browser = await chromium.launch()

	let failures = 0

	try {
		for (const theme of options.themes) {
			for (const width of options.widths) {
				const context = await openContext(browser, options, theme, width)

				const page = await context.newPage()

				let name = ''

				page.on('console', (message) => {
					appendFileSync(log, `[${name}] ${message.type()} ${message.text()}\n`)
				})

				page.on('pageerror', (error) => {
					appendFileSync(log, `[${name}] pageerror ${error.message}\n`)
				})

				for (const route of options.pages) {
					name = `${slug(route)}-${theme}-${width}`

					try {
						const count = await shootPage(page, options, route, name)

						console.log(`${name}: ${count} screenshot${count === 1 ? '' : 's'}`)
					} catch (error) {
						failures++

						console.log(`${name}: failed, ${String(error).split('\n')[0]}`)
					}
				}

				await context.close()
			}
		}
	} finally {
		await browser.close()
	}

	console.log(`Console: ${log}`)

	return failures
}

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: {
		origin: { type: 'string', default: 'http://localhost:3456' },
		pages: { type: 'string' },
		widths: { type: 'string', default: '390,1200' },
		themes: { type: 'string', default: 'light,dark' },
		height: { type: 'string', default: '900' },
		scale: { type: 'string', default: '1' },
		selector: { type: 'string' },
		debug: { type: 'boolean', default: false },
		init: { type: 'string' },
		steps: { type: 'string' },
	},
})

const [out, ...extra] = positionals

if (!out || extra.length > 0 || !values.pages) {
	throw new Error('docs:shoot: give `<out dir> --pages /button,/modules/chart`.')
}

const themes = values.themes.split(',')

if (themes.some((theme) => theme !== 'light' && theme !== 'dark')) {
	throw new Error(
		`docs:shoot: \`--themes\` takes \`light\` and \`dark\`, not \`${values.themes}\`.`,
	)
}

const [height] = readNumbers('height', values.height)

const [scale] = readNumbers('scale', values.scale)

let steps: Steps | undefined

if (values.steps) {
	const module = await import(pathToFileURL(path.resolve(values.steps)).href)

	if (typeof module.default !== 'function') {
		throw new Error(`docs:shoot: \`${values.steps}\` has no default export of a function.`)
	}

	steps = module.default
}

const failures = await shoot({
	out: path.resolve(out),
	origin: values.origin,
	pages: values.pages.split(','),
	widths: readNumbers('widths', values.widths),
	themes: themes as Theme[],
	height: height as number,
	scale: scale as number,
	selector: values.selector,
	debug: values.debug,
	init: values.init && path.resolve(values.init),
	steps,
})

if (failures > 0) process.exitCode = 1
