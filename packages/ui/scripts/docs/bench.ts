/**
 * Measures the load of the docs app. The turbo task `docs:bench` builds the
 * app first.
 *
 * The script serves the build over HTTP/2 with TLS and brotli, as a CDN does,
 * with the paths, the status, and the cache headers of `server.ts`. It also
 * sends the responses in the order of their priority, as a CDN does
 * ({@link createDownlink}). Chromium
 * opens `/button` cold at 390 px, with the CPU four times slower and the
 * network of Lighthouse "Slow 4G". The table gives the median of each value:
 *
 * - FCP and LCP, from the paint entries of the page.
 * - TBT: the time over 50 ms of each long task, from the start of the
 *   navigation to 3 s after hydration.
 * - JS and requests: the brotli size of the scripts and the count of the
 *   requests, the document included, that start before hydration.
 * - Page switch: from a click on the Accordion link in the navigation to the
 *   frame that shows the heading of the new page.
 * - Page switch (tap): from the touchstart of a tap on the Alert link to the
 *   frame that shows the heading. The finger stays down for {@link HOLD} ms,
 *   as a real tap does.
 * - Page switch (search): from the Enter key that picks the first result of
 *   the search `spinner` to the frame that shows the heading. The bench types
 *   one key each {@link KEY_GAP} ms. It moves to the first result with the
 *   down arrow {@link READ} ms after the last key, and then presses Enter.
 * - FCP of a warm load: the FCP of `/button` again, after the page switches.
 *   Each file of the first load is in the cache, and the HTML is not. A
 *   reader who opens a page from a link loads it so.
 *
 * ```sh
 * pnpm turbo run docs:bench --filter=ui                    # 9 runs
 * pnpm turbo run docs:bench --filter=ui -- 15 samples.json # 15 runs, and each sample in a file
 * ```
 *
 * A count that is not a positive integer, a third argument, or an option stops
 * the script before the first run.
 */

import { X509Certificate, createHash, generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import type { Http2ServerResponse, SecureServerOptions } from 'node:http2'
import { createSecureServer } from 'node:http2'
import { parseArgs } from 'node:util'
import type { Browser, CDPSession, Locator, Page } from 'playwright'
import { chromium } from 'playwright'
import {
	CLIENT_DIR,
	NO_MARKS,
	fileHeaders,
	isFallback,
	listen,
	pickEncoding,
	preloadHeader,
	readBody,
	readerFonts,
	resolveFile,
} from './build.ts'
import { HYDRATED } from './probes.ts'

const PAGE = '/button'

/** The budget of the docs app on `/button`, from its first pull request. */
const BUDGET = { fcp: 700, requests: 16 }

/** The download rate of the "Slow 4G" network of Lighthouse, in bytes per second. */
const DOWNLOAD_RATE = (1.6 * 1024 * 1024) / 8

/**
 * The "Slow 4G" network of Lighthouse, as the measurements of the plan use it.
 * Chromium adds the latency and limits the upload. The server limits the
 * download ({@link createDownlink}), so `-1` turns off the download limit of
 * Chromium.
 */
const SLOW_4G = {
	offline: false,
	latency: 150,
	downloadThroughput: -1,
	uploadThroughput: (750 * 1024) / 8,
}

/** How often the downlink sends the bytes of its rate, in ms. */
const DOWNLINK_TICK = 5

/**
 * The bytes that a CDN has in flight on the network: one round trip at
 * {@link DOWNLOAD_RATE}. The CDN commits them before it reads the priority of
 * a later request.
 */
const IN_FLIGHT = (DOWNLOAD_RATE * SLOW_4G.latency) / 1000

/** The largest data frame of HTTP/2 with the default settings, in bytes. */
const FRAME_SIZE = 16_384

/** The urgency of a request with no `priority` header (RFC 9218). */
const DEFAULT_URGENCY = 3

/** A response body that waits for the downlink. */
type Transfer = {
	urgency: number
	incremental: boolean
	response: Http2ServerResponse
	body: Buffer
}

/** A part of a body that the downlink committed, and the flag of the last part. */
type Frame = { response: Http2ServerResponse; data: Buffer; last: boolean }

/**
 * Reads the urgency and the incremental flag of a `priority` header, such as
 * `u=1` or `u=0, i` (RFC 9218).
 */
function parsePriority(header: string | string[] | undefined): {
	urgency: number
	incremental: boolean
} {
	const fields = String(header ?? '')
		.split(',')
		.map((field) => field.trim())

	const urgency = Number(fields.find((field) => field.startsWith('u='))?.slice(2))

	return {
		urgency: Number.isInteger(urgency) ? urgency : DEFAULT_URGENCY,
		incremental: fields.includes('i'),
	}
}

/**
 * Sends response bodies at {@link DOWNLOAD_RATE}, in the order of their
 * priority, as a CDN does (RFC 9218). The lowest urgency goes first. Of one
 * urgency, a body that is not incremental goes whole, in the order of the
 * requests, and incremental bodies take frames in turns. The downlink keeps
 * {@link IN_FLIGHT} bytes committed, so a later request waits for them,
 * whatever its priority.
 *
 * The download limit of Chromium shares the rate among the requests, and it
 * ignores their priority. Thus a change to the priority of a request does not
 * change the measurements of that limit.
 */
function createDownlink(rate: number): {
	send: (transfer: Transfer) => void
	close: () => void
} {
	let waiting: Transfer[] = []

	const frames: Frame[] = []

	let committed = 0

	let credit = 0

	let prevTick = performance.now()

	// Commits the next frame of the body with the highest priority.
	const commit = () => {
		const urgency = Math.min(...waiting.map((transfer) => transfer.urgency))

		const top = waiting.filter((transfer) => transfer.urgency === urgency)

		const whole = top.filter((transfer) => !transfer.incremental)

		const transfer =
			whole.length > 0
				? whole.reduce((a, b) =>
						(a.response.stream.id ?? 0) < (b.response.stream.id ?? 0) ? a : b,
					)
				: (top[0] as Transfer)

		const data = transfer.body.subarray(0, FRAME_SIZE)

		transfer.body = transfer.body.subarray(data.length)

		frames.push({ response: transfer.response, data, last: transfer.body.length === 0 })

		committed += data.length

		// A body with more frames goes to the end, so incremental bodies take frames in turns.
		waiting = waiting.filter((other) => other !== transfer)

		if (transfer.body.length > 0) waiting.push(transfer)
	}

	// Sends the committed frames, in order, for as many bytes as the credit holds.
	const transmit = () => {
		while (credit >= 1 && frames.length > 0) {
			const frame = frames[0] as Frame

			const data = frame.data.subarray(0, Math.floor(credit))

			const open = !frame.response.stream.closed

			if (open) frame.response.write(data)

			frame.data = frame.data.subarray(data.length)

			credit -= data.length

			committed -= data.length

			if (frame.data.length > 0) continue

			frames.shift()

			if (open && frame.last) frame.response.end()
		}
	}

	const tick = () => {
		const now = performance.now()

		credit += ((now - prevTick) / 1000) * rate

		prevTick = now

		waiting = waiting.filter((transfer) => !transfer.response.stream.closed)

		while (committed < IN_FLIGHT && waiting.length > 0) commit()

		// A link with nothing to send does not keep its rate for later.
		if (frames.length === 0) credit = 0

		transmit()
	}

	const timer = setInterval(tick, DOWNLINK_TICK)

	return {
		send: (transfer) => {
			waiting.push(transfer)
		},
		close: () => clearInterval(timer),
	}
}

/** How long the finger stays down in a tap. A real tap lasts about this long. */
const HOLD = 100

/** The time between two keys of the search, as a fast reader types. */
const KEY_GAP = 120

/** The time that the reader takes to read a short list of results before a pick. */
const READ = 600

type Sample = {
	fcp: number
	lcp: number
	tbt: number
	js: number
	requests: number
	switch: number
	tap: number
	search: number
	warm: number
}

type Metric = keyof Sample

/** The readings that the page collects for the bench. */
type Readings = {
	lcp: number
	longTasks: [start: number, duration: number][]
	hydrated?: number
	switchStart?: number
	switchEnd?: number
}

declare global {
	interface Window {
		__bench: Readings
	}
}

/** A DER element: the tag, the length of the content, and the content. */
function der(tag: number, ...content: Buffer[]): Buffer {
	const body = Buffer.concat(content)

	const bytes: number[] = []

	for (let rest = body.length; rest > 0; rest >>= 8) bytes.unshift(rest & 0xff)

	// A length below 128 is one byte. A longer length gives the count of its bytes first.
	const length = body.length < 0x80 ? [body.length] : [0x80 | bytes.length, ...bytes]

	return Buffer.concat([Buffer.of(tag, ...length), body])
}

/** A UTC time of X.509, such as `261004120000Z`. */
function utcTime(date: Date): Buffer {
	return der(0x17, Buffer.from(`${date.toISOString().slice(2, 19).replace(/[-T:]/g, '')}Z`))
}

/**
 * A certificate for `localhost` that signs itself, with an ECDSA P-256 key,
 * and the hash of its public key. Chromium needs TLS for HTTP/2. Chromium
 * keeps nothing in its cache from a response with a certificate error. The
 * bench thus gives Chromium the hash of the key, and Chromium trusts the
 * certificate (`--ignore-certificate-errors-spki-list`).
 */
function createCertificate(): { tls: SecureServerOptions; spki: string } {
	const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })

	// ecdsa-with-SHA256 (1.2.840.10045.4.3.2).
	const algorithm = der(0x30, der(0x06, Buffer.of(0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02)))

	// CN=localhost: the common name is 2.5.4.3.
	const name = der(
		0x30,
		der(
			0x31,
			der(0x30, der(0x06, Buffer.of(0x55, 0x04, 0x03)), der(0x0c, Buffer.from('localhost'))),
		),
	)

	const now = Date.now()

	const certificate = der(
		0x30,
		der(0xa0, der(0x02, Buffer.of(2))),
		der(0x02, Buffer.of(1)),
		algorithm,
		name,
		der(0x30, utcTime(new Date(now - 60_000)), utcTime(new Date(now + 86_400_000))),
		name,
		publicKey.export({ type: 'spki', format: 'der' }),
	)

	const signature = sign('sha256', certificate, privateKey)

	const body = der(0x30, certificate, algorithm, der(0x03, Buffer.of(0), signature))

	const spki = createHash('sha256')
		.update(publicKey.export({ type: 'spki', format: 'der' }))
		.digest('base64')

	return {
		tls: {
			key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
			cert: new X509Certificate(body).toString(),
		},
		spki,
	}
}

/** Serves the docs build over HTTP/2 through a downlink of "Slow 4G", and gives its origin. */
async function serve(tls: SecureServerOptions): Promise<{ origin: string; close: () => void }> {
	if (!existsSync(CLIENT_DIR)) {
		throw new Error(`Build the docs app first: no build is at ${CLIENT_DIR}.`)
	}

	const downlink = createDownlink(DOWNLOAD_RATE)

	const server = createSecureServer(tls, async (request, response) => {
		const file = await resolveFile(CLIENT_DIR, request.url)

		if (file === undefined) {
			response.writeHead(400).end()

			return
		}

		// The server of the docs keeps each compressed file, as a CDN does.
		const encoding = pickEncoding(file, request.headers['accept-encoding'])

		const fonts = await readerFonts(file, request.headers.cookie)

		const body = await readBody(file, encoding, NO_MARKS, fonts)

		const link = await preloadHeader(file)

		// The browser closes the streams of a run that ends.
		if (response.stream.closed) return

		response.writeHead(isFallback(file) ? 404 : 200, {
			...(link && { link }),
			...fileHeaders(file, encoding),
		})

		downlink.send({
			...parsePriority(request.headers.priority),
			response,
			body,
		})
	})

	return {
		origin: `https://localhost:${await listen(server, 0, 'localhost')}`,
		close: () => {
			downlink.close()

			server.close()
		},
	}
}

// The code below runs in the page, and it is text: the TypeScript runner of
// the bench wraps each named function in a helper that the page does not have.

/** Runs before the scripts of the page, and collects the readings in `window.__bench`. */
const OBSERVE = `{
	const readings = { lcp: 0, longTasks: [] }

	window.__bench = readings

	new PerformanceObserver((list) => {
		for (const task of list.getEntries()) readings.longTasks.push([task.startTime, task.duration])
	}).observe({ type: 'longtask', buffered: true })

	new PerformanceObserver((list) => {
		for (const paint of list.getEntries()) readings.lcp = paint.startTime
	}).observe({ type: 'largest-contentful-paint', buffered: true })

	const watch = () => {
		if (${HYDRATED}) readings.hydrated = performance.now()
		else requestAnimationFrame(watch)
	}

	requestAnimationFrame(watch)
}`

/**
 * Marks the next event of the type `trigger`, and the frame after it that
 * shows the heading `heading`.
 */
function watchSwitch(trigger: string, heading: string): string {
	return `{
	const readings = window.__bench

	readings.switchEnd = undefined

	const watch = (time) => {
		if (document.querySelector('h1')?.textContent?.trim() === ${JSON.stringify(heading)}) readings.switchEnd = time
		else requestAnimationFrame(watch)
	}

	document.addEventListener(
		${JSON.stringify(trigger)},
		() => {
			readings.switchStart = performance.now()

			requestAnimationFrame(watch)
		},
		{ capture: true, once: true },
	)
}`
}

/** Reads the load values of the page. */
function readLoad(): Omit<Sample, 'switch' | 'tap' | 'search' | 'warm'> {
	const { lcp, longTasks, hydrated = 0 } = window.__bench

	const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0

	const early = performance
		.getEntriesByType('resource')
		.filter((entry) => entry.startTime < hydrated) as PerformanceResourceTiming[]

	const js = early
		.filter((entry) => new URL(entry.name).pathname.endsWith('.js'))
		.reduce((sum, entry) => sum + entry.transferSize, 0)

	const tbt = longTasks
		.filter(([start]) => start < hydrated + 3000)
		.reduce((sum, [, duration]) => sum + Math.max(0, duration - 50), 0)

	return { fcp, lcp, tbt, js: js / 1024, requests: early.length + 1 }
}

/** Waits for the page switch that {@link watchSwitch} marks, and gives its time. */
async function switchTime(page: Page): Promise<number> {
	await page.waitForFunction(() => window.__bench.switchEnd !== undefined, null, {
		timeout: 60_000,
	})

	const { switchStart = 0, switchEnd = 0 } = await page.evaluate(() => window.__bench)

	return switchEnd - switchStart
}

/**
 * Taps the center of `target` with one finger through CDP. The finger stays
 * down for {@link HOLD} ms, so the touch events have the timing of a real tap.
 */
async function tap(page: Page, cdp: CDPSession, target: Locator): Promise<void> {
	// The checks of a tap, with no tap: the target is visible, stable, and gets the events.
	await target.tap({ trial: true })

	const box = await target.boundingBox()

	if (!box) throw new Error('docs:bench: the tap target has no box.')

	const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }

	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })

	await page.waitForTimeout(HOLD)

	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/**
 * One cold run: the load of the page, and then a page switch with a click,
 * one with a tap, and one with a pick in the search. Then a warm load of the
 * page, with the files of the first load in the cache.
 */
async function run(browser: Browser, origin: string): Promise<Sample> {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
		ignoreHTTPSErrors: true,
	})

	try {
		const page = await context.newPage()

		await page.addInitScript(OBSERVE)

		const cdp = await context.newCDPSession(page)

		await cdp.send('Network.enable')

		await cdp.send('Network.emulateNetworkConditions', SLOW_4G)

		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })

		await page.goto(`${origin}${PAGE}`)

		await page.waitForFunction(() => window.__bench.hydrated !== undefined, null, {
			timeout: 60_000,
		})

		await page.waitForLoadState('networkidle')

		await page.waitForTimeout(3000)

		const load = await page.evaluate(readLoad)

		const openNavigation = page.getByRole('button', { name: 'Open navigation' })

		await openNavigation.click()

		const link = page.getByRole('link', { name: 'Accordion', exact: true })

		await link.waitFor()

		await page.evaluate(watchSwitch('click', 'Accordion'))

		await link.click()

		const click = await switchTime(page)

		await tap(page, cdp, openNavigation)

		const alert = page.getByRole('link', { name: 'Alert', exact: true })

		await alert.waitFor()

		await page.evaluate(watchSwitch('touchstart', 'Alert'))

		await tap(page, cdp, alert)

		const touch = await switchTime(page)

		await tap(page, cdp, openNavigation)

		await tap(page, cdp, page.getByRole('button', { name: 'Search', exact: true }))

		await page.getByRole('combobox').waitFor()

		await page.keyboard.type('spinner', { delay: KEY_GAP })

		await page.waitForTimeout(READ)

		await page.keyboard.press('ArrowDown')

		await page.evaluate(watchSwitch('keydown', 'Loading'))

		await page.keyboard.press('Enter')

		const search = await switchTime(page)

		// The page again, with each file of the first load in the cache, as for
		// a reader who opens a page from a link. The bench server sends the HTML
		// again, as for a page that is not in the cache.
		await page.goto(`${origin}${PAGE}`)

		await page.waitForFunction(() => window.__bench.hydrated !== undefined, null, {
			timeout: 60_000,
		})

		const { fcp: warm } = await page.evaluate(readLoad)

		return { ...load, switch: click, tap: touch, search, warm }
	} finally {
		await context.close()
	}
}

function median(values: readonly number[]): number {
	const sorted = values.toSorted((a, b) => a - b)

	const middle = sorted.length >> 1

	return sorted.length % 2
		? (sorted[middle] ?? 0)
		: ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

/** The table of medians, in Markdown. */
function table(samples: readonly Sample[]): string {
	const rows: [label: string, metric: Metric, unit: string, budget: string][] = [
		['FCP', 'fcp', 'ms', `< ${BUDGET.fcp} ms`],
		['LCP', 'lcp', 'ms', ''],
		['TBT', 'tbt', 'ms', ''],
		['JS to hydration (brotli)', 'js', 'KB', ''],
		['Requests to hydration', 'requests', '', `< ${BUDGET.requests}`],
		['Page switch', 'switch', 'ms', ''],
		['Page switch (tap)', 'tap', 'ms', ''],
		['Page switch (search)', 'search', 'ms', ''],
		['FCP of a warm load', 'warm', 'ms', ''],
	]

	const lines = rows.map(([label, metric, unit, budget]) => {
		const value = Math.round(median(samples.map((sample) => sample[metric])))

		return `| ${label} | ${value}${unit ? ` ${unit}` : ''} | ${budget} |`
	})

	return ['| `/button` | Median | Budget |', '|---|---|---|', ...lines].join('\n')
}

const { positionals } = parseArgs({ allowPositionals: true })

const [count = '9', out, ...extra] = positionals

const runs = Number(count)

if (!Number.isInteger(runs) || runs < 1 || extra.length > 0) {
	throw new Error(
		`docs:bench: give a count of runs and an output file, such as \`15 samples.json\`, not \`${positionals.join(' ')}\`.`,
	)
}

const { tls, spki } = createCertificate()

const { origin, close } = await serve(tls)

const browser = await chromium.launch({ args: [`--ignore-certificate-errors-spki-list=${spki}`] })

const samples: Sample[] = []

try {
	for (let index = 0; index < runs; index++) {
		const sample = await run(browser, origin)

		samples.push(sample)

		console.log(JSON.stringify(sample))
	}
} finally {
	await browser.close()

	close()
}

console.log(`\n${table(samples)}\n\n${runs} cold runs, medians.`)

if (out) writeFileSync(out, `${JSON.stringify(samples, null, '\t')}\n`)
