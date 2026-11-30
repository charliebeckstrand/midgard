import type { Page } from 'playwright'
import { describe, inject, it, type TestContext } from 'vitest'
import { STYLED } from '../../../scripts/docs/probes'
import { launchChromium } from './helpers/chromium'

// The first paint of the docs has the current item of the sidebar in view. The
// current row is the initial scroll target of the sidebar (`SidebarItem`), so
// in Chromium the paint of the server markup, with the bundled module scripts
// blocked, shows the same scroll as the page after hydration. The tab row
// paints at its start, and the hydration does not scroll it
// (`useTabListScroll`).

/** A page near the top of the sidebar, one in the middle, and one at the end. */
const PAGES = ['/badge', '/modules/grid', '/structure/stack']

/** Tabs in the middle and at the end of a tab row that overflows on a phone. */
const TABS = ['/modules/grid/editing', '/modules/grid/virtualization']

/**
 * The module scripts of the build. The script of the latin face of the font
 * (`google-sans-flex-latin`) is also in the assets, and it runs before the
 * first paint, so a page without the modules keeps it. Without the face, the
 * text paints in a fallback face of a different width.
 */
const MODULE_SCRIPT = /\/assets\/(?!google-sans-flex-).+\.js$/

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
 * tab sends `cookies` with its requests.
 */
async function readBoth<T>(
	context: TestContext,
	path: string,
	width: number,
	read: string,
	cookies: { name: string; value: string }[] = [],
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

/** The key of the active mark of the index rail, or `null` when no mark is active. */
const READ_RAIL = `document.querySelector('[data-slot="index-rail"] [data-active]')?.dataset.mark ?? null`

// The rail paints the mark of the current page before hydration, and the
// hydration keeps it: the letter of the page in its section.
describe.concurrent('the index rail of the docs build', () => {
	it.for([
		['/badge', 'components/B'],
		['/tree', 'components/T'],
		['/modules/grid', 'modules/G'],
	] as const)('%s paints its mark before hydration', async ([path, letter], context) => {
		const { expect } = context

		const { painted, hydrated } = await readBoth<string | null>(context, path, 1280, READ_RAIL)

		expect(painted).toBe(letter)

		expect(hydrated).toBe(painted)
	})
})

/** The active mark of the rail, and the distance from its center to the center of the dot of the current letter, in px. */
type RailDot = { mark: string | undefined; offset: number } | null

/** Reads the {@link RailDot} of the page, or `null` when the current letter has no dot. */
const READ_RAIL_DOT = `(() => {
	const mark = document.querySelector('[data-slot="index-rail"] [data-active]')
	const dot = mark?.querySelector('[data-slot="index-rail-dot"]')
	if (!dot) return null
	const box = mark.getBoundingClientRect()
	const disc = dot.getBoundingClientRect()
	return {
		mark: mark.dataset.mark,
		offset: Math.round(disc.top + disc.height / 2 - (box.top + box.height / 2)) || 0,
	}
})()`

// The root hides the letters of a closed section before hydration
// (`sectionRules`). The dot of the current letter is in its mark, so the rail
// paints it on the mark of a page below such a section too.
describe('the dot of the index rail of the docs build', () => {
	it('paints on the current letter below a closed section', async (context) => {
		const { expect } = context

		const { painted, hydrated } = await readBoth<RailDot>(
			context,
			'/modules/grid',
			1280,
			READ_RAIL_DOT,
			[{ name: 'docs-section-components', value: 'closed' }],
		)

		expect(painted).toEqual({ mark: 'modules/G', offset: 0 })

		expect(hydrated).toEqual(painted)
	})

	// Button is the last of four pages with B, so the server paints the dot in the
	// last quarter of the mark, below its center. The dot stays there until the
	// body scrolls.
	it('stays at the share of the current page after hydration', async (context) => {
		const { expect } = context

		const { painted, hydrated } = await readBoth<RailDot>(context, '/button', 1280, READ_RAIL_DOT)

		expect(painted?.mark).toBe('components/B')

		expect(painted?.offset).toBeGreaterThan(0)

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
		// The page scrolls in the content column of the layout, around the main landmark.
		pageY: document.querySelector('[data-slot="sidebar-content"]').parentElement.scrollTop,
	}
})()`

describe.concurrent('the tab row of the docs build', () => {
	it.for(TABS)('%s paints its final scroll before hydration', async (path, context) => {
		const { expect } = context

		// The width of a phone, where the row overflows.
		const { painted, hydrated } = await readBoth<TabRowState>(context, path, 390, READ_TAB_ROW)

		// The row overflows and paints at its start, and the page does not scroll.
		expect(painted).toEqual({ scrollLeft: 0, overflows: true, pageY: 0 })

		expect(hydrated).toEqual(painted)
	})
})

/** The height of the document and of the viewport. */
type DocumentState = { height: number; viewport: number }

/** Reads the {@link DocumentState} of the page. */
const READ_DOCUMENT = `(() => ({
	height: document.documentElement.scrollHeight,
	viewport: window.innerHeight,
}))()`

// Chrome on iOS collapses its toolbars only on a document that is taller than
// the screen. On a load of such a document, it draws the old page under the
// toolbar for a frame. The page scrolls in the content column of the layout,
// so the document is never taller than the viewport, from the first paint on.
describe.concurrent('the document of the docs build', () => {
	it.for(TABS)('%s is as tall as the viewport', async (path, context) => {
		const { expect } = context

		// The width of a phone. The page is much taller than the viewport.
		const { painted, hydrated } = await readBoth<DocumentState>(context, path, 390, READ_DOCUMENT)

		expect(painted.height).toBe(painted.viewport)

		expect(hydrated).toEqual(painted)
	})
})
