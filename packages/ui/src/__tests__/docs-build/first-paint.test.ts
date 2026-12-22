import type { Page } from 'playwright'
import type { TestContext } from 'vitest'
import { describe, inject, it } from 'vitest'
import { CONTENT_HYDRATED, STYLED } from '../../../scripts/docs/probes'
import { launchChromium } from './helpers/chromium'

// The first paint of the docs has the current item of the sidebar in view. The
// current row is the initial scroll target of the sidebar (`SidebarItem`), so
// in Chromium the paint of the server markup, with the bundled module scripts
// blocked, shows the same scroll as the page after hydration. The current tab
// is likewise the initial scroll target of its row (`Tab`), and the hydration
// does not scroll the row (`useTabSelectScroll`).

/** A page near the top of the sidebar, one in the middle, and one at the end. */
const PAGES = ['/badge', '/modules/grid', '/structure/stack']

/** Tabs in the middle and at the end of a tab row that overflows on a phone. */
const TABS = ['/modules/grid/editing', '/modules/grid/virtualization']

/** The module scripts of the build. The fonts are not scripts, so a page without the modules keeps them. */
const MODULE_SCRIPT = /\/assets\/.+\.js$/

const origin = inject('docsOrigin')

const launch = launchChromium()

/**
 * Opens a tab that is `width` wide. The stale-chunk guard of the docs sees a
 * recent reload, so a page with no module script does not reload. The tab
 * closes after the case. The cases run side by side, so the hook comes from
 * the context of the case.
 */
async function openTab(context: TestContext, width: number): Promise<Page> {
	const tab = await launch({ viewport: { width, height: 720 } }, context)

	await tab.addInitScript(() => sessionStorage.setItem('docs:stale-reload', String(Date.now())))

	return tab
}

/**
 * Reads the state of `path` in the server markup alone, and then after
 * hydration. `read` is the source of a function that runs in the page. Each
 * tab sends `cookies` with its requests. `waitForPage` waits for the hydration
 * of a page whose server markup already links the full stylesheet.
 */
async function readBoth<T>(
	context: TestContext,
	path: string,
	width: number,
	read: string,
	cookies: { name: string; value: string }[] = [],
	waitForPage?: (tab: Page) => Promise<void>,
) {
	const server = await openTab(context, width)

	await server.context().addCookies(cookies.map((cookie) => ({ ...cookie, url: origin })))

	await server.route(MODULE_SCRIPT, (route) => route.abort())

	await server.goto(`${origin}${path}`)

	const painted = await server.evaluate<T>(read)

	context.signal.throwIfAborted()

	const hydrated = await openTab(context, width)

	await hydrated.context().addCookies(cookies.map((cookie) => ({ ...cookie, url: origin })))

	await hydrated.goto(`${origin}${path}`)

	await hydrated.waitForFunction(STYLED)

	await hydrated.waitForFunction(CONTENT_HYDRATED)

	await waitForPage?.(hydrated)

	return { painted, hydrated: await hydrated.evaluate<T>(read) }
}

/** The scroll of the sidebar body, and whether the whole current item is in view. */
type SidebarState = { scrollTop: number; inView: boolean }

/** Reads the {@link SidebarState} of the page. */
const READ_SIDEBAR = `(() => {
	const panel = document.querySelector('[data-slot="sidebar-panel"]')
	const body = panel.querySelector('[data-slot="sidebar-body"]')
	const item = body.querySelector('[data-current]').closest('[data-slot="sidebar-item"]')
	const view = body.getBoundingClientRect()
	const row = item.getBoundingClientRect()
	return {
		scrollTop: body.scrollTop,
		inView: row.top >= view.top && row.bottom <= view.bottom,
	}
})()`

// Each case opens its own tabs, so the pages load side by side.
describe.concurrent('the sidebar of the docs build', () => {
	it.for(PAGES)('%s paints its final scroll before hydration', async (path, context) => {
		const { expect } = context

		// The width of a desktop, where the sidebar is in the page.
		const { painted, hydrated } = await readBoth<SidebarState>(context, path, 1280, READ_SIDEBAR)

		expect(painted.inView).toBe(true)

		expect(hydrated).toEqual(painted)
	})
})

// The rule of a closed section hides the letters of the rail in its own copy
// of the sidebar only. The copy in the page is hidden on a phone, and it keeps
// the section closed. The letters of the copy in the drawer show when the reader
// opens the section there.
describe('the letters of the index rail of the docs build', () => {
	it('show when the reader opens a closed section in the drawer', async (context) => {
		const { expect } = context

		const tab = await openTab(context, 430)

		await tab
			.context()
			.addCookies([{ name: 'docs-section-components', value: 'closed', url: origin }])

		await tab.goto(`${origin}/modules/grid`)

		await tab.waitForFunction(STYLED)

		await tab.getByRole('button', { name: 'Open navigation' }).click()

		const drawer = tab.getByRole('dialog')

		await drawer.getByRole('button', { name: 'Components' }).click()

		await expect
			.poll(() =>
				drawer.locator('[data-mark="components/B"]').evaluate((mark) => mark.checkVisibility()),
			)
			.toBe(true)
	})
})

/** The scroll of the tab row, whether it overflows, and the scroll of the page. */
type TabRowState = { scrollLeft: number; overflows: boolean; pageY: number }

/** Reads the {@link TabRowState} of the page. */
const READ_TAB_ROW = `(() => {
	const scroller = document.querySelector('[data-slot="tab-list-scroll"]')
	return {
		scrollLeft: scroller.scrollLeft,
		overflows: scroller.scrollWidth > scroller.clientWidth,
		pageY: window.scrollY,
	}
})()`

describe.concurrent('the tab row of the docs build', () => {
	it.for(TABS)('%s paints its final scroll before hydration', async (path, context) => {
		const { expect } = context

		// The width of a phone, where the row overflows.
		const { painted, hydrated } = await readBoth<TabRowState>(context, path, 390, READ_TAB_ROW)

		// The row overflows and paints with the current tab in view, and the page
		// does not scroll.
		expect(painted).toEqual({ scrollLeft: expect.any(Number), overflows: true, pageY: 0 })

		expect(painted.scrollLeft).toBeGreaterThan(0)

		expect(hydrated).toEqual(painted)
	})
})

/** The text of each field of the playground, and the look of its instance. */
type PlaygroundState = { fields: string[]; instance: { background: string; width: number } }

/** Reads the {@link PlaygroundState} of the Badge page. */
const READ_PLAYGROUND = `(() => {
	const fields = [...document.querySelectorAll('[data-docs-fields] button')]
	const badge = document.querySelector('[data-slot="breakpoint-frame"] [data-slot="badge"]')
	return {
		fields: fields.map((field) => field.textContent),
		instance: {
			background: getComputedStyle(badge).backgroundColor,
			width: badge.getBoundingClientRect().width,
		},
	}
})()`

/** The link of the full stylesheet (`app.css`) in the HTML of a page. */
const FULL_STYLESHEET = /<link rel="stylesheet" href="\/assets\/app-[^"]+\.css"/

// The docs server renders a page with the picks of its address. The critical CSS
// has the classes of the page with no picks. Thus the server links the full
// stylesheet, which delays the first paint, only for picks with a new class.
describe('a playground with picks in its address', () => {
	it.for([
		{ picks: 'with a new class', path: '/badge?color=red', linked: true },
		{ picks: 'with no new class', path: '/button?variant=outline', linked: false },
	])(
		'links the full stylesheet for picks $picks: $linked',
		async ({ path, linked }, { expect }) => {
			const read = async () => (await fetch(`${origin}${path}`)).text()

			// The server sends the page of the build while its worker starts.
			await expect.poll(read).toContain('docs-picks')

			expect(FULL_STYLESHEET.test(await read())).toBe(linked)
		},
	)

	it('links no full stylesheet with no picks', async ({ expect }) => {
		expect(await (await fetch(`${origin}/badge`)).text()).not.toMatch(FULL_STYLESHEET)
	})

	it('paints the picks before hydration', async (context) => {
		const { expect } = context

		const path = '/badge?color=red&variant=solid&size=lg'

		// The server sends the page of the build while its worker starts.
		await expect.poll(async () => (await fetch(`${origin}${path}`)).text()).toContain('docs-picks')

		context.signal.throwIfAborted()

		const { painted, hydrated } = await readBoth<PlaygroundState>(
			context,
			path,
			1280,
			READ_PLAYGROUND,
			[],
			async (tab) => {
				const field = tab.getByRole('combobox', { name: 'Color' })

				// Only the hydrated page opens the field, and a click before that has no effect.
				await expect
					.poll(async () => {
						if ((await field.getAttribute('aria-expanded')) !== 'true') await field.click()

						return field.getAttribute('aria-expanded')
					})
					.toBe('true')
			},
		)

		expect(painted.fields).toEqual(
			expect.arrayContaining([
				expect.stringContaining('Red'),
				expect.stringContaining('Solid'),
				expect.stringContaining('Large'),
			]),
		)

		expect(painted.instance.background).not.toBe('rgba(0, 0, 0, 0)')

		expect(hydrated).toEqual(painted)
	})
})

/** The scroll of the page, and the top of the element of the hash in the viewport. */
type HashState = { scrollTop: number; top: number }

/** Reads the {@link HashState} of the page. */
const READ_HASH = `(() => {
	const target = document.getElementById(location.hash.slice(1))
	return { scrollTop: window.scrollY, top: target.getBoundingClientRect().top }
})()`

// The element of the hash is the initial scroll target of the page of the
// docs (`root.tsx`). Thus the server markup of a load and of a reload paints at
// the hash, and no script scrolls the page (`useNavigationScroll`).
describe('the hash of the docs build', () => {
	it('paints at its element on a reload as on a load, before hydration', async (context) => {
		const { expect } = context

		const tab = await openTab(context, 1280)

		await tab.route(MODULE_SCRIPT, (route) => route.abort())

		await tab.goto(`${origin}/button#as-link`)

		const loaded = await tab.evaluate<HashState>(READ_HASH)

		await tab.reload()

		// Each browser goes to the hash at a new load, and the reload paints the
		// same scroll.
		expect(loaded.scrollTop).toBeGreaterThan(0)

		expect(await tab.evaluate<HashState>(READ_HASH)).toEqual(loaded)
	})
})

/** Whether the chart pane of the map-and-chart example of the chat is below its map pane. */
type PanesState = { stacked: boolean }

/** Reads the {@link PanesState} of the page. */
const READ_PANES = `(() => {
	const handle = document.querySelector('[aria-label="Resize the map and the chart"]')
	const [map, chart] = handle.parentElement.querySelectorAll(':scope > [data-slot="resizable-panel"] > *')
	return { stacked: chart.getBoundingClientRect().top >= map.getBoundingClientRect().bottom }
})()`

// The panes of the example stack in a frame that is narrower than `@lg`, by a
// container query, so the server paints the layout of the width, and the
// hydration keeps it. A panel of a stack has no box, so the case reads the
// boxes of the panes.
describe.concurrent('the map-and-chart example of the chat in the docs build', () => {
	it.for([
		{ width: 390, stacked: true },
		{ width: 1280, stacked: false },
	])('paints its panes at $width px before hydration', async ({ width, stacked }, context) => {
		const { expect } = context

		const { painted, hydrated } = await readBoth<PanesState>(
			context,
			'/modules/chat/citations',
			width,
			READ_PANES,
		)

		expect(painted.stacked).toBe(stacked)

		expect(hydrated).toEqual(painted)
	})
})

// Before hydration, the browser submits a `Form` itself. The form posts, so the
// values do not go in the URL, and the server sends the page again.
describe('a Form of the docs build before hydration', () => {
	it('posts its values to its page, not in the URL', async (context) => {
		const { expect } = context

		const tab = await openTab(context, 1280)

		await tab.route(MODULE_SCRIPT, (route) => route.abort())

		await tab.goto(`${origin}/modules/form`)

		const field = tab.locator('form[data-slot="form"] input[name="username"]').first()

		await field.fill('wade')

		const [response] = await Promise.all([
			tab.waitForResponse((answer) => answer.request().isNavigationRequest()),
			field.press('Enter'),
		])

		expect(response.request().method()).toBe('POST')

		expect(response.url()).toBe(`${origin}/modules/form`)

		expect(response.status()).toBe(200)
	})
})

/** Whether each "Edit layout" button of the page shows. */
const READ_EDIT_BUTTONS = `[...document.querySelectorAll('button')]
	.filter((button) => button.textContent === 'Edit layout')
	.map((button) => button.checkVisibility())`

// On a phone, each board paints its re-pack. Edit mode reorders the tiles of
// the re-pack, so the demos keep their edit control after the board measures.
describe('the dashboard demos of the docs build', () => {
	it('keep their edit control after each board measures', async (context) => {
		const { expect } = context

		const server = await openTab(context, 390)

		await server.route(MODULE_SCRIPT, (route) => route.abort())

		await server.goto(`${origin}/modules/dashboard`)

		const painted = await server.evaluate<boolean[]>(READ_EDIT_BUTTONS)

		expect(painted).toEqual([true, true])

		context.signal.throwIfAborted()

		const hydrated = await openTab(context, 390)

		await hydrated.goto(`${origin}/modules/dashboard`)

		await hydrated.waitForFunction(STYLED)

		// A board reports its re-pack in the commit after its measure.
		await hydrated.waitForFunction(() =>
			[...document.querySelectorAll('[data-slot="dashboard-canvas"]')].every((canvas) =>
				canvas.hasAttribute('data-measured'),
			),
		)

		await hydrated.evaluate(
			() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
		)

		expect(await hydrated.evaluate<boolean[]>(READ_EDIT_BUTTONS)).toEqual(painted)
	})
})
