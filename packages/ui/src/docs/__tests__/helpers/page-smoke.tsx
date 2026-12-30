import { join } from 'node:path'
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { RunOptions } from 'axe-core'
import axeCore from 'axe-core'
import type { ComponentType } from 'react'
import { useEffect } from 'react'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { Heading } from 'ui/heading'
import { SidebarLayout } from 'ui/layouts'
import type { LinkProps } from 'ui/primitives/link'
import { AppearanceProvider } from 'ui/providers/appearance'
import { LocaleProvider } from 'ui/providers/locale'
import { UIProvider } from 'ui/providers/ui'
import { Sidebar } from 'ui/sidebar'
import { TestRunner, describe, expect, it, vi } from 'vitest'
import { CI } from '../../../../vitest.base.ts'
import { trackedAct } from '../../../__tests__/helpers/pending-act.ts'
import { getOrCompute } from '../../../utilities/get-or-compute.ts'
import type { Page } from '../../plugin/pages.ts'
import { findPages } from '../../plugin/pages.ts'
import { restoreRootAfterCase } from './restore-root.ts'

// The smoke test of each page of the docs. Several test files run it, and each
// file gives it one part of the pages (`smokeParts`). A file runs on one
// worker, so a part that holds most of the pages sets the wall clock of the
// whole `docs` project. Small parts spread the pages over the workers and over
// the test shards of CI.
//
// The test renders each page module at its path, as the routes of the docs app
// give it, and it opens each tab. That is each tab of the page, which is a
// route of its own, and each tab that an example shows. A page fails when it
// throws, or when it writes to `console.error` or `console.warn`. It also fails
// when a curated set of axe rules finds a violation in a state that it shows.
// It fails too when two elements of a state have the same id, or when a state
// shows no example, so each page and each tab shows its unit in an example or
// a playground.
// `page-coverage-boundary.test.ts` asks whether a page exists, and this test asks
// whether the page works.
//
// The rules (`AXE_RULES`) are the structural ones that a page breaks most.
// They find a button with no name, and a role that lacks its required
// children. They also find two landmarks with the same name, a form control
// with no label, a heading that skips a level, and a second main landmark or
// one inside another. The test renders the `h1` of the page, as the header of
// the shell does, so the headings of the page start under it. It renders the
// page in the main landmark of a layout, next to a navigation landmark, as the
// shell does, so the rules see the landmarks of the shell with those of the
// page. jsdom has no layout, so the rules of geometry stay with the browser
// suite.
//
// The pages import the virtual modules of the docs plugin, so the `docs`
// project loads the plugin (`vitest.docs.config.ts`).

/** The module of each page and each tab, keyed by module path. */
const modules = import.meta.glob<ComponentType>(
	['../../pages/*/*/page.ts', '../../pages/*/*/*/page.ts'],
	{ import: 'default' },
)

/** Each page module and each tab module, as its module path, in name order. */
export const pageModules: readonly string[] = Object.keys(modules).toSorted()

/** The locale of each render. */
const LOCALE = 'en-US'

/**
 * The module path of the page or the tab in `folder`. The folder is relative
 * to `pages/`, such as `modules/grid/sorting`.
 */
export function toPath(folder: string): string {
	return `../../pages/${folder}/page.ts`
}

/** Each page of the docs, in the order of the sidebar. */
export const docsPages: readonly Page[] = await findPages(join(import.meta.dirname, '../..'))

/** The pages of `modules/`. */
const modulePages = docsPages.filter(({ folder }) => folder.startsWith('modules/'))

/** The pages that are not in `modules/`. */
const otherPages = docsPages.filter(({ folder }) => !folder.startsWith('modules/'))

/** The grid page, the slowest page by far. */
const GRID = '/modules/grid'

/** The number of parts that the pages outside `modules/` go into. */
const OTHER_PARTS = 4

/**
 * The part of the pages that each smoke file runs, by the name of the file.
 * The parts take about the same time on one worker. The pages outside
 * `modules/` go into {@link OTHER_PARTS} parts in turn. The grid page alone
 * takes as long as a part, so it has a part of its own.
 */
export const smokeParts: Readonly<Record<string, readonly Page[]>> = {
	...Object.fromEntries(
		Array.from({ length: OTHER_PARTS }, (_, part) => [
			part === 0 ? 'page-smoke' : `page-smoke-${part + 1}`,
			otherPages.filter((_, index) => index % OTHER_PARTS === part),
		]),
	),
	'page-smoke-modules': modulePages.filter(({ path }) => path !== GRID),
	'page-smoke-grid': modulePages.filter(({ path }) => path === GRID),
}

/** The rules that the smoke test asks axe to run. The head of this file tells why. */
const AXE_RULES = [
	'button-name',
	'aria-required-children',
	'landmark-unique',
	'label',
	'heading-order',
	'landmark-no-duplicate-main',
	'landmark-main-is-top-level',
]

// No rule of `AXE_RULES` reads the stylesheets or the media of the page, so
// axe does not load them before it runs. That makes each run about three
// times faster.
const AXE_OPTIONS = {
	resultTypes: ['violations'],
	runOnly: { type: 'rule', values: AXE_RULES },
	preload: false,
} satisfies RunOptions

/** The link of ui, as the docs app gives it: a link of the router. */
function RouterLink({ href, ...props }: LinkProps) {
	return <Link to={href} {...props} />
}

/** Adds each path that the router shows to `visited`. */
function VisitedPaths({ visited, at }: { visited: Set<string>; at: { path: string } }) {
	const { pathname } = useLocation()

	useEffect(() => {
		visited.add(pathname)

		at.path = pathname
	}, [visited, at, pathname])

	return null
}

/**
 * The id of each example in the document: the id of its heading, which is the
 * anchor of the example (`kit/example/example.tsx`).
 */
function exampleIds(): Set<string> {
	return new Set(
		[...document.body.querySelectorAll('[data-slot="example"] > * > h2[id]')].map(({ id }) => id),
	)
}

/** Finds the examples that a path of a page shows only after a tab of the path opens. */
type Examples = {
	/** The path that the router shows. The render of the walk writes it ({@link renderPage}). */
	at: { path: string }
	/** Records the id of each example in the document at `at`. The walk calls it in each state. */
	read: () => void
	/** Each example that a path shows only after a tab of the path opens, as `path#id`. */
	hidden: () => string[]
}

/** Makes an empty {@link Examples} for the walk of one page. */
function createExamples(): Examples {
	// The ids of the examples that each path shows when the router opens it,
	// and the ids that it shows after a tab of the path opens.
	const opened = new Map<string, Set<string>>()

	const shown = new Map<string, Set<string>>()

	const at = { path: '' }

	let last = ''

	return {
		at,
		read() {
			const into = at.path === last ? shown : opened

			for (const id of exampleIds()) getOrCompute(into, at.path, () => new Set()).add(id)

			last = at.path
		},
		// An example that a path shows only after a tab opens is hidden: a link to
		// the path, as a result of the search gives it, does not find its anchor.
		hidden: () =>
			[...shown].flatMap(([path, ids]) =>
				[...ids].filter((id) => !opened.get(path)?.has(id)).map((id) => `${path}#${id}`),
			),
	}
}

/** The label of a tab, qualified by its tablist, so two lists with a tab `A` stay apart. */
function tabKey(tab: Element): string {
	const list = tab.closest('[role="tablist"]')

	const siblings = [...(list?.querySelectorAll('[role="tab"]') ?? [])].map(
		(sibling) => sibling.textContent,
	)

	return `${siblings.join('|')}::${tab.textContent}`
}

/** Whether a reader can open a tab. */
function isOpenable(tab: Element): boolean {
	return !tab.hasAttribute('disabled') && tab.getAttribute('aria-disabled') !== 'true'
}

/**
 * Calls `visit` on the first render of a page, and again after it opens each
 * tab. It opens each tab that it finds, also a tab that a panel shows, until
 * no tab stays closed. A disabled tab stays closed. It opens the last closed
 * tab in the document first. A tab that a panel shows comes after the tab of
 * its panel, so the walk opens it before it leaves the panel.
 */
export async function visitTabs(
	mount: () => Element,
	visit: () => Promise<void>,
	signal: AbortSignal | undefined,
): Promise<void> {
	signal?.throwIfAborted()

	const container = mount()

	const seen = new Set<string>()

	for (;;) {
		await visit()

		signal?.throwIfAborted()

		const next = [...container.querySelectorAll('[role="tab"]')].findLast(
			(tab) => !seen.has(tabKey(tab)) && isOpenable(tab),
		)

		if (!next) break

		seen.add(tabKey(next))

		await trackedAct(async () => {
			fireEvent.click(next)
		})

		signal?.throwIfAborted()
	}
}

/** Collects what `console.error` and `console.warn` write during the case, and keeps it off the output. */
function captureConsole(): string[] {
	const logged: string[] = []

	for (const level of ['error', 'warn'] as const) {
		vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
			logged.push(`console.${level}: ${args.map(String).join(' ')}`)
		})
	}

	return logged
}

/**
 * Each id that more than one element of the document has. An example heading
 * and an entry of the API reference take their ids from names, so two of them
 * can collide, and a link to the page then goes to the first.
 */
function duplicateIds(): string[] {
	const seen = new Set<string>()

	const twice = new Set<string>()

	for (const { id } of document.body.querySelectorAll('[id]')) {
		if (seen.has(id)) twice.add(id)

		seen.add(id)
	}

	return [...twice]
}

/** What one walk of a page found. */
type Walk = {
	/** What `console.error` and `console.warn` wrote. */
	logged: readonly string[]
	/** Each node that breaks an axe rule, as `rule: selector`. */
	violations: readonly string[]
	/** Each id that two elements had in a state. */
	duplicates: readonly string[]
	/** The number of states that showed no example or playground. */
	bare: number
	/** Each path that the router showed. */
	visited: ReadonlySet<string>
	/** Each example that a path shows only after a tab of the path opens, as `path#id` ({@link exampleIds}). */
	hidden: readonly string[]
}

/** Loads the module of the page or the tab in `folder`. */
async function load(folder: string): Promise<ComponentType> {
	const loader = modules[toPath(folder)]

	if (!loader) throw new Error(`docs: no module at ${toPath(folder)}`)

	return loader()
}

/** The module of a page and the module of each of its tabs, by tab. */
type Loaded = readonly [ComponentType, readonly (readonly [string, ComponentType])[]]

/** Loads the module of a page and of each of its tabs. */
function loadPage(page: Page): Promise<Loaded> {
	return Promise.all([
		load(page.folder),
		Promise.all(page.tabs.map(async (tab) => [tab, await load(`${page.folder}/${tab}`)] as const)),
	])
}

/**
 * Renders a page at its path, with a child route for each tab, as
 * the routes of the docs app give it. The providers and the `SidebarLayout`
 * are those of the shell of the docs app, and the `h1` of the page is the
 * heading of the header of the shell. The heading shows the name of a
 * component, which is code.
 *
 * The render is synchronous, so the first visit of the page goes into `act`
 * before an update of the page that waits for a microtask. `at` holds the path
 * that the router shows.
 */
function renderPage(
	page: Page,
	[Page, tabs]: Loaded,
	visited: Set<string>,
	at: { path: string },
): Element {
	return render(
		<MemoryRouter initialEntries={[page.path]}>
			<LocaleProvider locale={LOCALE}>
				<UIProvider link={RouterLink}>
					<AppearanceProvider>
						<VisitedPaths visited={visited} at={at} />
						<SidebarLayout
							sidebar={<Sidebar />}
							header={<Heading translate="no">{page.name}</Heading>}
						>
							<Routes>
								<Route path={page.path} element={<Page />}>
									{tabs.map(([tab, Tab]) => (
										<Route key={tab} path={tab} element={<Tab />} />
									))}
								</Route>
							</Routes>
						</SidebarLayout>
					</AppearanceProvider>
				</UIProvider>
			</LocaleProvider>
		</MemoryRouter>,
	).container
}

/**
 * Renders a page and opens each tab. In each state, it reads the ids, finds
 * the examples, runs axe, and records the id of each example.
 */
async function walk(page: Page): Promise<Walk> {
	restoreRootAfterCase()

	const logged = captureConsole()

	const visited = new Set<string>()

	const examples = createExamples()

	const violations = new Set<string>()

	const duplicates = new Set<string>()

	let bare = 0

	// A timed-out walk must not mount a page or start the next scan.
	const signal = TestRunner.getCurrentTest()?.context.signal

	const loaded = await loadPage(page)

	const mount = () => renderPage(page, loaded, visited, examples.at)

	await visitTabs(
		mount,
		async () => {
			for (const id of duplicateIds()) duplicates.add(id)

			// The frame of an example and of a playground (`kit/example/example.tsx`).
			if (!document.body.querySelector('[data-slot="example"]')) bare++

			// A page is live. Its timers and effects update it while axe runs, so the
			// run goes inside `act`.
			const results = await trackedAct(() => axeCore.run(document.body, AXE_OPTIONS))

			for (const { id, nodes } of results.violations) {
				for (const node of nodes) violations.add(`${id}: ${node.target.join(' ')}`)
			}

			examples.read()
		},
		signal,
	)

	cleanup()

	return {
		logged: [...logged],
		violations: [...violations],
		duplicates: [...duplicates],
		bare,
		visited,
		hidden: examples.hidden(),
	}
}

/** Registers a smoke case for each page of `part`. */
export function describePageSmoke(part: readonly Page[]): void {
	describe('page smoke', () => {
		it.each(part.map((page) => [page.path, page] as const))(
			'%s renders each tab with no console output and no rule violation',
			// The grid page is the slowest. It has 20 tabs, its examples show more
			// tabs, and axe runs in each state, so the case is the longest of the
			// suite. The limit scales on CI by the factor of the suite `testTimeout`.
			{ timeout: CI ? 180_000 : 60_000 },
			async (_path, page) => {
				const { logged, violations, duplicates, bare, visited, hidden } = await walk(page)

				expect(logged).toEqual([])

				expect(violations).toEqual([])

				expect(duplicates, 'two elements of a state have these ids').toEqual([])

				expect(bare, 'states that show no example or playground').toBe(0)

				const closed = page.tabs
					.map((tab) => `${page.path}/${tab}`)
					.filter((path) => !visited.has(path))

				expect(closed, 'the walk did not open these tabs of the page').toEqual([])

				expect(hidden, 'examples that show only after a tab of the route opens').toEqual([])
			},
		)
	})
}
