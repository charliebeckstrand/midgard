// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createPageRenderer } from '../../../scripts/docs/page-renderer.ts'
import { readPagePicks, withRenderedBody } from '../../../scripts/docs/picks.ts'
import { serveDocs } from '../../../scripts/docs/server.ts'

// The docs server renders a page with the picks of its address, so the first
// paint shows them. An address can ask for any page. Thus a render that fails, is
// slow, or is large gives the page of the build, and the server continues.

// A poll waits for the start of a worker, which is slow on a busy machine. The
// time of a case holds each of its polls.
const POLL = { timeout: 10_000 }

/** A short limit of the renderer, so a case does not wait for the limit of the server. */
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
import { appendFileSync } from 'node:fs'
const log = (event) => appendFileSync(new URL(event, import.meta.url), '.')
log('starts')
process.on('exit', () => log('ends'))
let renders = 0
let late = 0
const handle = async (request) => {
	renders++
	const { pathname, search, searchParams } = new URL(request.url)
	const label = searchParams.get('label')
	if (label === 'slow') while (true) {}
	if (label === 'late') await new Promise((resolve) => setTimeout(resolve, 1500))
	if (label === 'end') process.exit(1)
	if (label === 'leave') setTimeout(() => process.exit(1), 50)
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

/** The client directory of the build. */
const root = () => path.join(folder, 'client')

/** The server bundle of the build. */
const bundle = () => path.join(folder, 'server', 'index.js')

/** The number of workers that started, or that ended on their own. */
const count = async (event: 'starts' | 'ends') =>
	(await readFile(path.join(folder, 'server', event), 'utf8')).length

/** The page of the build. */
const file = () => path.join(root(), 'button', 'index.html')

beforeAll(async () => {
	folder = await mkdtemp(path.join(tmpdir(), 'docs-picks-'))

	await mkdir(path.dirname(file()), { recursive: true })

	await mkdir(path.dirname(bundle()))

	await writeFile(path.join(folder, 'package.json'), '{"type":"module"}')

	await writeFile(file(), PAGE)

	await writeFile(bundle(), BUNDLE)

	await writeFile(path.join(folder, 'server', 'ends'), '')
})

afterAll(() => rm(folder, { recursive: true, force: true }))

describe('readPagePicks', () => {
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
		expect(await readPagePicks(file(), target)).toBe(picks)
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
		{ label: 'slow', ends: 1 },
		{ label: 'end', ends: 1 },
		{ label: 'error', ends: 0 },
		{ label: 'large', ends: 0 },
	])(
		'gives no page for a render that is "$label", logs $ends ended workers, and renders the next page',
		async ({ label, ends }) => {
			const renderer = createPageRenderer(bundle(), TIME)

			onTestFinished(() => renderer.close())

			const page = () => renderer.renderPage('/button?size=lg')

			// A worker that still starts gives no page, so each poll waits for its start.
			await expect.poll(page, POLL).toContain('/button?size=lg')

			expect(await renderer.renderPage(`/button?label=${label}`)).toBeUndefined()

			expect(console.warn).toHaveBeenCalledTimes(ends)

			await expect.poll(page, POLL).toContain('/button?size=lg')
		},
	)

	it('renders one page before the first request', async () => {
		const renderer = createPageRenderer(bundle(), POLL.timeout)

		onTestFinished(() => renderer.close())

		expect(await renderer.renderPage('/button?label=renders')).toContain('<body>2</body>')
	})

	it('gives no page to a request that waits longer than the time of one render', async () => {
		const renderer = createPageRenderer(bundle(), TIME)

		onTestFinished(() => renderer.close())

		await expect.poll(() => renderer.renderPage('/button'), POLL).toBeDefined()

		// The wait of the next page starts before the render of the slow page, so it ends first.
		const ended: string[] = []

		const [slow, next] = await Promise.all([
			renderer.renderPage('/button?label=slow').finally(() => ended.push('slow')),
			renderer.renderPage('/button?size=lg').finally(() => ended.push('next')),
		])

		expect([slow, next]).toEqual([undefined, undefined])

		expect(ended).toEqual(['next', 'slow'])
	})

	it('logs no ended worker when it closes during a render', async () => {
		const renderer = createPageRenderer(bundle(), POLL.timeout)

		await renderer.renderPage('/button')

		const page = renderer.renderPage('/button?label=slow')

		// The renderer sends the page before the next timer.
		await setTimeout(0)

		renderer.close()

		expect(await page).toBeUndefined()

		expect(console.warn).not.toHaveBeenCalled()
	})

	it('starts the next worker when one ends, before the next request', async () => {
		const renderer = createPageRenderer(bundle(), POLL.timeout)

		onTestFinished(() => renderer.close())

		await renderer.renderPage('/button')

		const before = await count('starts')

		await renderer.renderPage('/button?label=end')

		await expect.poll(() => count('starts'), POLL).toBe(before + 1)
	})

	it('does not wait for a worker that ended between two requests', async () => {
		// A wait for the ended worker is longer than the case.
		const renderer = createPageRenderer(bundle(), 60_000)

		onTestFinished(() => renderer.close())

		const before = await count('ends')

		expect(await renderer.renderPage('/button?label=leave')).toBeDefined()

		await expect.poll(() => count('ends'), POLL).toBe(before + 1)

		// The server reads the end of the process a moment later.
		await setTimeout(200)

		expect(await renderer.renderPage('/button')).toBeUndefined()

		expect(await renderer.renderPage('/button')).toContain('<body>/button</body>')
	})

	it('gives no page past its limit of pages', async () => {
		const renderer = createPageRenderer(bundle(), TIME)

		onTestFinished(() => renderer.close())

		await expect.poll(() => renderer.renderPage('/button'), POLL).toBeDefined()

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
		const { origin, server } = await serveDocs(0, 'localhost', root())

		onTestFinished(() => {
			server.close()

			server.closeAllConnections()
		})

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

		// The worker can still start at the first request, which then gets the page of the build.
		await expect
			.poll(async () => (await read('/button?variant=outline&debug')).html, POLL)
			.toContain('<body>/button?variant=outline</body>')

		const outline = await read('/button?variant=outline', { cookie: 'theme=dark' })

		expect(outline.html).toMatch(/<html lang="en" class="dark docs-picks">/)

		const soft = await read('/button?variant=soft')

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

		await expect
			.poll(async () => (await read('/button?variant=outline')).html, POLL)
			.toContain('/button?variant=outline')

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
