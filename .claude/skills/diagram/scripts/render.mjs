#!/usr/bin/env node
/**
 * Renders Mermaid files to PNG in Chromium, so that a person sees a picture
 * and not the source.
 *
 * Usage:
 *   node render.mjs <file.mmd>...
 *
 * Each `<name>.mmd` gives `<name>.png` in the same folder. The script parses
 * each file before it renders, and a file that does not parse prints its
 * error and makes the script exit with 1, so the caller corrects the source.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'

const files = process.argv.slice(2)

if (files.length === 0) {
	console.error('Usage: node render.mjs <file.mmd>...')
	process.exit(2)
}

const mermaidPath = createRequire(import.meta.url).resolve('mermaid/dist/mermaid.min.js')

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 1200 } })

await page.setContent('<!doctype html><body style="margin:0;background:#fff"><div id="out"></div></body>')
await page.addScriptTag({ path: mermaidPath })
await page.evaluate(() => {
	window.mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict' })
})

let failed = 0

for (const file of files) {
	const source = readFileSync(file, 'utf8')

	const error = await page.evaluate(async (text) => {
		try {
			const { svg } = await window.mermaid.render('diagram', text)

			document.getElementById('out').innerHTML = svg

			return null
		} catch (cause) {
			return String(cause?.message ?? cause)
		}
	}, source)

	if (error) {
		failed++
		console.error(`${file}: does not parse.\n${error}`)
		continue
	}

	const png = file.replace(/\.mmd$/, '') + '.png'

	await page.locator('#out svg').screenshot({ path: png })
	console.log(png)
}

await browser.close()

process.exit(failed ? 1 : 0)
