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
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const files = process.argv.slice(2)

if (files.length === 0) {
	console.error('Usage: node render.mjs <file.mmd>...')
	process.exit(2)
}

const FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif'

/**
 * One look for each diagram: neutral ink on white, one accent for the
 * subject, and red only for a flaw. The colors are the zinc, indigo, and red
 * steps of Tailwind.
 */
const CONFIG = {
	startOnLoad: false,
	securityLevel: 'strict',
	theme: 'base',
	fontFamily: FONT,
	flowchart: { curve: 'basis', padding: 16, nodeSpacing: 40, rankSpacing: 56, htmlLabels: true },
	sequence: { actorMargin: 64, boxMargin: 12, noteMargin: 12, mirrorActors: false },
	er: { layoutDirection: 'TB', minEntityWidth: 120 },
	themeVariables: {
		fontFamily: FONT,
		fontSize: '15px',
		background: '#ffffff',
		primaryColor: '#ffffff',
		primaryTextColor: '#18181b',
		primaryBorderColor: '#d4d4d8',
		secondaryColor: '#f4f4f5',
		tertiaryColor: '#fafafa',
		lineColor: '#a1a1aa',
		textColor: '#3f3f46',
		clusterBkg: '#ffffff',
		clusterBorder: '#e4e4e7',
		edgeLabelBackground: '#ffffff',
		actorBkg: '#ffffff',
		actorBorder: '#d4d4d8',
		actorLineColor: '#d4d4d8',
		signalColor: '#71717a',
		noteBkgColor: '#fef2f2',
		noteBorderColor: '#fca5a5',
		noteTextColor: '#7f1d1d',
		attributeBackgroundColorOdd: '#ffffff',
		attributeBackgroundColorEven: '#fafafa',
	},
	themeCSS: `
		.node rect, .node polygon, .actor, .labelBox { rx: 10px; ry: 10px; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.06)); }
		.cluster rect { rx: 14px; ry: 14px; stroke-dasharray: 5 4; stroke-width: 1.25px; }
		.cluster-label, .cluster .nodeLabel { font-weight: 600; color: #71717a; fill: #71717a; font-size: 13px; letter-spacing: 0.02em; text-transform: uppercase; }
		.edgeLabel, .edgeLabel p { font-size: 13px; color: #52525b; }
		.edgeLabel, .edgeLabel p, .edgeLabel span, .labelBkg { background-color: #ffffff !important; padding: 1px 4px; border-radius: 4px; }
		.actor + text, text.actor, .actor-box text { font-weight: 600; }
		.node.flaw rect, .node.flaw polygon { fill: #fef2f2 !important; stroke: #dc2626 !important; stroke-width: 2px !important; }
		.node.flaw .nodeLabel { color: #991b1b; font-weight: 600; }
		.flowchart-link { stroke-width: 1.5px; }
		.marker { fill: #a1a1aa; stroke: #a1a1aa; }
	`,
}

const mermaidPath = fileURLToPath(import.meta.resolve('mermaid/dist/mermaid.min.js'))

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 1200 } })

await page.setContent(
	'<!doctype html><body style="margin:0;background:#fff"><div id="out" style="display:inline-block;padding:32px;background:#fff"></div></body>',
)
await page.addScriptTag({ path: mermaidPath })
await page.evaluate((config) => {
	window.mermaid.initialize(config)
}, CONFIG)

let failed = 0

for (const file of files) {
	const source = readFileSync(file, 'utf8')

	const error = await page.evaluate(async (text) => {
		try {
			const { svg } = await window.mermaid.render('diagram', text)

			const out = document.getElementById('out')

			out.innerHTML = svg

			// Mermaid scales the SVG to its box; draw it at its own size.
			const element = out.querySelector('svg')
			const [, , width, height] = element.getAttribute('viewBox').split(' ').map(Number)

			element.style.maxWidth = 'none'
			element.setAttribute('width', String(width))
			element.setAttribute('height', String(height))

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

	await page.locator('#out').screenshot({ path: png })
	console.log(png)
}

await browser.close()

process.exit(failed ? 1 : 0)
