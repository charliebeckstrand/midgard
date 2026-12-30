// @vitest-environment node
import type { ChildProcess } from 'node:child_process'
import { tracingChannel } from 'node:diagnostics_channel'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setInterval } from 'node:timers/promises'
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createPageRenderer } from '../../../scripts/docs/page-renderer.ts'
import { readPagePicks, withRenderedBody } from '../../../scripts/docs/picks.ts'
import { serveDocs } from '../../../scripts/docs/server.ts'

// The docs server renders a page with the picks of its address, so the first
// paint shows them. An address can ask for any page. Thus a render that fails, is
// slow, or is large gives the page of the build, and the server continues.

const POLL = { timeout: 10_000 }

/** The time of one render on the clock of the test. */
const TIME = 1000

vi.setConfig({ testTimeout: 30_000 })

/** The page of the build: each field is at its start, and the head has the critical CSS. */
const PAGE =
	'<html lang="en"><head><link rel="stylesheet" href="/critical.css"></head><body><div data-docs-fields="variant size label count">start</div></body></html>'

/**
 * A server bundle whose page shows its address. The `label` of the address
 * makes the render fail in a given way.
 */
const BUNDLE = `
import { writeFileSync } from 'node:fs'
let renders = 0
let late = 0
const handle = async (request) => {
	renders++
	const { pathname, search, searchParams } = new URL(request.url)
	const label = searchParams.get('label')
	if (label === 'late') await new Promise((resolve) => setTimeout(resolve, 1500))
	if (label === 'end') process.exit(1)
	if (label === 'hold') {
		writeFileSync(new URL('rendering', import.meta.url), String(process.pid))
		await new Promise(() => {})
	}
	if (label === 'renders') return new Response('<html><body>' + renders + '</body></html>')
	if (label === 'error') return new Response('<html><body>error</body></html>', { status: 500 })
	const count = label === 'late' ? ' ' + (++late === 1 ? 'once' : 'again') : ''
	const text = label === 'large' ? 'x'.repeat(5_000_000) : pathname + search.replaceAll('&', ' ') + count
	return new Response('<html><head><link rel="stylesheet" href="/app.css"/></head><body>' + text + '</body></html>')
}
const route = { id: 'root', path: '/button', module: { default: () => null } }
export const entry = { module: { default: handle } }
export const routes = { root: route }
export const assets = { entry: {}, routes: {}, url: '', version: '' }
export const basename = '/'
export const publicPath = '/'
export const assetsBuildDirectory = ''
export const future = {}
export const isSpaMode = false
export const prerender = ['/button']
export const routeDiscovery = { mode: 'initial' }
export const ssr = false
`

let folder = ''

// The docs server caches the rendered pages by file path across requests.
// A separate client directory gives each server its own cache entries.
async function createClient() {
	const root = await mkdtemp(path.join(folder, 'client-'))

	await mkdir(path.join(root, 'button'))

	await writeFile(path.join(root, 'button', 'index.html'), PAGE)

	return root
}

/** The server bundle of the build. */
const bundle = () => path.join(folder, 'server', 'index.js')

/**
 * Listen before the renderer forks. Its worker sends 'ready' after the first
 * render. Keep the child process so the test can wait for the parent to see
 * the disconnect. The time limit of the test bounds the wait for the message.
 */
function nextWorker(): Promise<ChildProcess> {
	const channel = tracingChannel<{ process: ChildProcess }>('child_process.spawn')

	return new Promise((resolve) => {
		const listener = {
			start({ process: child }: { process: ChildProcess }) {
				if (!child.spawnargs.includes(bundle())) return

				channel.unsubscribe(listener)

				child.once('message', (message) => {
					if (message === 'ready') resolve(child)
				})
			},
		}

		channel.subscribe(listener)

		onTestFinished(() => channel.unsubscribe(listener))
	})
}

/** Wait for the worker before a request starts its own clock. */
async function readyRenderer(time?: number) {
	const ready = nextWorker()

	const renderer = createPageRenderer(bundle(), time)

	onTestFinished(() => renderer.close())

	return { renderer, worker: await ready }
}

/**
 * Wait for the handler on a real interval. Each retry of expect.poll would
 * move the fake clock before the worker starts the render. Use the same
 * interval as expect.poll. The signal stops the wait if the test ends.
 */
async function waitForRender(worker: ChildProcess, signal: AbortSignal) {
	const marker = path.join(folder, 'server', 'rendering')

	for await (const file of setInterval(50, marker, { signal })) {
		if ((await readFile(file, 'utf8')) === String(worker.pid)) return
	}
}

beforeAll(async () => {
	folder = await mkdtemp(path.join(tmpdir(), 'docs-picks-'))

	await mkdir(path.dirname(bundle()))

	await writeFile(path.join(folder, 'package.json'), '{"type":"module"}')

	await writeFile(bundle(), BUNDLE)

	await writeFile(path.join(folder, 'server', 'rendering'), '')
})

afterAll(() => rm(folder, { recursive: true, force: true }))

describe('readPagePicks', () => {
	let file = ''

	beforeAll(async () => {
		file = path.join(await createClient(), 'button', 'index.html')
	})

	it.each([
		['/button', ''],
		['/button?', ''],
		['/button?debug&page=2', ''],
		['/button?size=lg&debug&variant=outline#playground', '?variant=outline&size=lg'],
		['/button?size=lg&size=sm', '?size=lg'],
		['/button?label=', '?label='],
		['/button?count=10000', '?count=10000'],
		['/button?count=10001', ''],
		['/button?variant=outline&count=-1e9', ''],
	])('reads the picks of %s as "%s"', async (target, picks) => {
		expect(await readPagePicks(file, target)).toBe(picks)
	})
})

describe('withRenderedBody', () => {
	const built = PAGE.replace('start', '<i class="p-1 m-1"></i>')

	const makeRendered = (body: string) =>
		`<html><head><title>x</title><link rel="stylesheet" href="/app.css"/></head><body>${body}</body></html>`

	it('keeps the head of the build when the critical CSS has each class of the picks', () => {
		const body = '<i class="m-1"></i>$& pick'

		expect(withRenderedBody(built, makeRendered(body))).toBe(
			`<html lang="en"><head><link rel="stylesheet" href="/critical.css"></head><body>${body}</body></html>`,
		)
	})

	it('adds the stylesheet of the render at the end of the head for a new class', () => {
		const body = '<i class="m-1 m-2"></i>'

		expect(withRenderedBody(built, makeRendered(body))).toBe(
			`<html lang="en"><head><link rel="stylesheet" href="/critical.css"><link rel="stylesheet" href="/app.css"/></head><body>${body}</body></html>`,
		)
	})
})

describe('createPageRenderer', () => {
	// The renderer logs each worker that ends.
	beforeEach(() => {
		vi.spyOn(console, 'warn').mockReturnValue()
	})

	it.each([
		{ label: 'end', ends: 1 },
		{ label: 'error', ends: 0 },
		{ label: 'large', ends: 0 },
	])(
		'gives no page for a render that is "$label", logs $ends ended workers, and renders the next page',
		async ({ label, ends }) => {
			const { renderer } = await readyRenderer()

			const page = () => renderer.renderPage('/button?size=lg')

			expect(await page()).toContain('/button?size=lg')

			const replacement = ends ? nextWorker() : undefined

			expect(await renderer.renderPage(`/button?label=${label}`)).toBeUndefined()

			expect(console.warn).toHaveBeenCalledTimes(ends)

			await replacement

			expect(await page()).toContain('/button?size=lg')
		},
	)

	it('stops a hung render at its limit and renders the next page', async ({ signal }) => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		const { renderer, worker } = await readyRenderer(TIME)

		expect(await renderer.renderPage('/button')).toContain('<body>/button</body>')

		const replacement = nextWorker()
		const exited = once(worker, 'exit')
		const page = renderer.renderPage('/button?label=hold')

		await waitForRender(worker, signal)
		signal.throwIfAborted()
		await vi.advanceTimersByTimeAsync(TIME - 1)

		expect(console.warn).not.toHaveBeenCalled()

		expect(worker.killed).toBe(false)

		signal.throwIfAborted()
		await vi.advanceTimersByTimeAsync(1)

		expect(worker.killed).toBe(true)

		expect(await page).toBeUndefined()

		expect(console.warn).toHaveBeenCalledTimes(1)

		await exited
		await replacement

		expect(await renderer.renderPage('/button?size=lg')).toContain('/button?size=lg')
	})

	it('renders one page before the first request', async () => {
		const { renderer } = await readyRenderer(POLL.timeout)

		expect(await renderer.renderPage('/button?label=renders')).toContain('<body>2</body>')
	})

	it('gives no page to a request that waits longer than the time of one render', async ({
		signal,
	}) => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		const { renderer, worker } = await readyRenderer(TIME)

		expect(await renderer.renderPage('/button')).toBeDefined()

		// The wait of the next page starts before the render of the slow page, so it ends first.
		const ended: string[] = []
		const pages = Promise.all([
			renderer.renderPage('/button?label=hold').finally(() => ended.push('slow')),
			renderer.renderPage('/button?size=lg').finally(() => ended.push('next')),
		])

		await waitForRender(worker, signal)
		signal.throwIfAborted()
		await vi.advanceTimersByTimeAsync(TIME - 1)

		expect(ended).toEqual([])

		signal.throwIfAborted()
		await vi.advanceTimersByTimeAsync(1)

		expect(ended).toEqual(['next', 'slow'])

		expect(await pages).toEqual([undefined, undefined])
	})

	it('logs no ended worker when it closes during a render', async ({ signal }) => {
		const { renderer, worker } = await readyRenderer(POLL.timeout)

		const page = renderer.renderPage('/button?label=hold')

		await waitForRender(worker, signal)

		renderer.close()

		expect(await page).toBeUndefined()

		expect(console.warn).not.toHaveBeenCalled()
	})

	it('starts the next worker when one ends, before the next request', async () => {
		const { renderer, worker } = await readyRenderer(POLL.timeout)

		const replacement = nextWorker()

		expect(await renderer.renderPage('/button?label=end')).toBeUndefined()

		expect(await replacement).not.toBe(worker)
	})

	it('does not wait for a worker that ended between two requests', async () => {
		// A wait for the ended worker is longer than the case.
		const { renderer, worker } = await readyRenderer(60_000)

		expect(await renderer.renderPage('/button')).toContain('<body>/button</body>')

		const ended = Promise.all([once(worker, 'disconnect'), once(worker, 'exit')])

		worker.kill('SIGKILL')

		await ended

		expect(await renderer.renderPage('/button')).toBeUndefined()

		expect(await renderer.renderPage('/button')).toContain('<body>/button</body>')
	})

	it('gives no page past its limit of pages', async () => {
		const { renderer } = await readyRenderer()

		expect(await renderer.renderPage('/button')).toBeDefined()

		const pages = await Promise.all(
			Array.from({ length: 9 }, (_, index) => renderer.renderPage(`/button?count=${index}`)),
		)

		expect(pages.slice(0, 8)).toEqual(
			Array.from({ length: 8 }, (_, index) => expect.stringContaining(`count=${index}`)),
		)

		expect(pages[8]).toBeUndefined()
	})
})

describe('a page with picks', () => {
	/** Serves the build, and gives a function that reads a target with `headers`. */
	async function serve() {
		const ready = nextWorker()

		const { origin, server } = await serveDocs(0, 'localhost', await createClient())

		onTestFinished(() => {
			server.close()

			server.closeAllConnections()
		})

		await ready

		return async (target: string, headers: Record<string, string> = {}) => {
			const response = await fetch(`${origin}${target}`, {
				// An Apple platform adds no class to the root.
				headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', ...headers },
			})

			return {
				status: response.status,
				etag: response.headers.get('etag'),
				html: await response.text(),
			}
		}
	}

	it('comes with the picks, the mark of the root, and an entity tag of the picks', async () => {
		const read = await serve()

		const first = await read('/button?variant=outline&debug')

		expect(first.html).toContain('<body>/button?variant=outline</body>')

		const outline = await read('/button?variant=outline', { cookie: 'theme=dark' })

		expect(outline.html).toMatch(/<html lang="en" class="dark docs-picks">/)

		const soft = await read('/button?variant=soft')

		expect(soft.html).toContain('<body>/button?variant=soft</body>')

		expect(soft.etag).not.toBe((await read('/button?variant=outline')).etag)

		expect(await read('/button?variant=soft', { 'if-none-match': soft.etag ?? '' })).toEqual({
			status: 304,
			etag: soft.etag,
			html: '',
		})

		expect((await read('/button')).html).toBe(PAGE)
	})

	it('that renders too late for one reader comes at a later request', async () => {
		const read = await serve()

		expect(await read('/button?label=late')).toEqual({ status: 200, etag: null, html: PAGE })

		// The late page renders one time. The next request has another cookie, as
		// after a font file, and it gets that render.

		await expect
			.poll(async () => (await read('/button?label=late', { cookie: 'theme=dark' })).html, POLL)
			.toContain('<body>/button?label=late once</body>')
	})

	it('is the page of the build, with no mark and no entity tag, when the render fails', async () => {
		const read = await serve()

		expect(await read('/button?label=error')).toEqual({ status: 200, etag: null, html: PAGE })
	})
})
