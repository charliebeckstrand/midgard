// @vitest-environment jsdom
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { Page } from 'playwright'
import { webkit } from 'playwright'
import { renderToReadableStream } from 'react-dom/server.edge'
import { beforeAll, expect, it } from 'vitest'
import { SETTINGS_COOKIE } from '../../utilities/collection-settings'
import { answer, page, requestCookies } from '../collection-page-fixture'
import { makeRecord } from '../fixtures'
// The List loads the Grid on the first render. Keep the cold import outside the test budget.
import '../../components/record-grid'

let tab: Page

beforeAll(async () => {
	const browser = await webkit.launch()
	tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true })

	return () => browser.close()
})

it('paints the cached phone cover across reloads with the wide Grid still in the page', async () => {
	const image = await readFile('app/icon.png')
	let requests = 0
	let html = ''

	// A Playwright route disables the HTTP cache. Serve the cover once.
	// A second response could fill the empty sleeve before the screenshot.
	await using server = createServer((request, response) => {
		if (request.url === '/') {
			response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
			response.end(html)
		} else if (request.url === '/cover.png') {
			requests++
			if (requests > 1) {
				response.writeHead(503).end()
				return
			}

			response.writeHead(200, {
				'Content-Type': 'image/png',
				'Cache-Control': 'public, max-age=3600',
			})
			response.end(image)
		} else {
			response.writeHead(404).end()
		}
	})

	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	const address = server.address()
	if (!address || typeof address === 'string') throw new Error('No test port')

	const origin = `http://127.0.0.1:${address.port}`
	const cover = { thumbnail: `${origin}/cover.png`, url: `${origin}/wide.png` }
	answer('the owner', { records: [makeRecord({ cover })] })
	requestCookies.set(SETTINGS_COOKIE, { value: '{"view":"list"}' })
	const stream = await renderToReadableStream(await page())
	await stream.allReady

	// Apply the phone layout to the server markup before hydration.
	html = `<!doctype html><meta name="viewport" content="width=device-width">
		<style>
			[data-view="list"] { display: none }
			section[aria-label="Records"] img { position: static !important; width: 40px !important; height: 40px !important }
		</style>${await new Response(stream).text()}`

	await tab.goto(origin)

	expect(await tab.getByRole('grid', { includeHidden: true }).count()).toBe(1)
	const picture = tab.getByRole('region', { name: 'Records' }).locator('img')
	await picture.evaluate((node: HTMLImageElement) => node.decode())
	const painted = await picture.screenshot()
	expect(requests).toBe(1)

	// A screenshot alone can miss the first frame if the cache holds only the file.
	await tab.addInitScript(() => {
		document.addEventListener('DOMContentLoaded', () => {
			requestAnimationFrame(() => {
				const cover = document.querySelector<HTMLImageElement>('section[aria-label="Records"] img')
				if (cover?.complete && cover.naturalWidth) cover.dataset.ready = 'true'
			})
		})
	})

	for (let reload = 0; reload < 2; reload++) {
		await tab.reload()
		const frame = await picture.screenshot()

		expect(frame.equals(painted)).toBe(true)

		expect(await picture.getAttribute('data-ready')).toBe('true')

		expect(requests).toBe(1)
	}
})
