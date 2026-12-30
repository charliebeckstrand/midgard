import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { optimize } from '@tailwindcss/node'
import tailwindcss from '@tailwindcss/vite'
import { playwright } from '@vitest/browser-playwright'
import type { Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import type { BrowserCommand, BrowserCommandContext } from 'vitest/node'
import { splitSequencer } from './src/__tests__/setup/split-sequencer.ts'
import { CI, assertions, budgets, cleanup, coverage, reporters, sequence } from './vitest.base.ts'

/**
 * Whether the run measures coverage (`COVERAGE`). Turn coverage on with this
 * variable, not with `--coverage`, so that the budgets below scale with it.
 * V8 coverage needs Chromium, so do not set it with `ALL_ENGINES`.
 */
const COVERAGE = Boolean(process.env.COVERAGE)

/**
 * The factor by which each budget of the suite scales when the run measures
 * coverage. V8 counts each block that runs. With coverage, the cases that
 * place a map of 12,000 stops took 2.6 to 2.8 times as long.
 */
const COVERAGE_FACTOR = COVERAGE ? 3 : 1

/**
 * The factor by which a wall-clock budget of the browser suite scales on CI
 * and under coverage: the time limit of a case and of a hook, and each
 * `budget()` wait.
 */
const BUDGET_FACTOR = (CI ? 2 : 1) * COVERAGE_FACTOR

/**
 * The budget of the `waitFor` and `findBy` of Testing Library, and of
 * `expect.poll`: the budget of the jsdom suite (`budgets` in
 * `vitest.shared.mts`), scaled under coverage.
 */
const ASYNC_UTIL_TIMEOUT = budgets.provide.asyncUtilTimeout * COVERAGE_FACTOR

/**
 * Whether the browser suite adds the instances in Firefox and WebKit: the
 * density instances (`DENSITY_FILES`), the press instances (`PRESS_FILES`),
 * the Wysiwyg instances (`WYSIWYG_WEBKIT`), the floating exit instance
 * (`FLOATING_EXIT_FILES`), the first paint instances (`FIRST_PAINT_FILES`), and
 * the layout instance (`LAYOUT_FILES`). Playwright must have Firefox and
 * WebKit installed.
 */
const ALL_ENGINES = Boolean(process.env.ALL_ENGINES)

/**
 * The files whose subject is the density mechanism: the step of a scope, a
 * slot, and the root, and the boxes that each step gives. The density
 * instances run these files in Firefox and in WebKit, with no module mock.
 * In CI, the factories of `setup/module-mocks.ts` failed in those engines
 * before the first test ran. No density file needs a mock: each one passes in
 * Chromium with no mock.
 */
const DENSITY_FILES = [
	'src/__tests__/browser/density-contract.test.tsx',
	'src/__tests__/browser/density-scope.test.tsx',
	'src/__tests__/browser/item-row-density.test.tsx',
	'src/__tests__/browser/switch-density-settle.test.tsx',
	'src/__tests__/browser/geometry/*-density.test.tsx',
	'src/__tests__/browser/geometry/size-steps.test.tsx',
	'src/__tests__/browser/geometry/drawer-fit-aspect.test.tsx',
]

/**
 * The files whose subject is the order of the events of a press, and the
 * default actions of those events, in each engine. The element that the
 * default action of a `mousedown` focuses differs between Blink, Gecko, and
 * WebKit, and so does the text that a drag selects at a point with no text. So
 * does the scroll of the page to the element that a key press focuses. The
 * instances `press-firefox` and `press-webkit` run these files with no module
 * mock, as the density instances do.
 */
const PRESS_FILES = [
	'src/__tests__/browser/floating-ui/overlay-open-press-focus.test.tsx',
	'src/__tests__/browser/floating-ui/close-press-focus.test.tsx',
	'src/__tests__/browser/grid-select-shift-press.test.tsx',
	'src/__tests__/browser/floating-ui/blur-press.test.tsx',
	'src/__tests__/browser/floating-ui/listbox-key-open-scroll.test.tsx',
	'src/__tests__/browser/pdf-viewer-text-layer.test.tsx',
]

/**
 * The files whose subject is the position of a floating panel while it
 * animates out. The panel holds its size, and it follows and hides with its
 * reference on a scroll.
 * iOS Safari uses WebKit, and a Listbox that moved during its exit was seen
 * there. The instance `floating-exit-webkit` runs these files with the module
 * mocks of `floating-motion`, whose folder holds them.
 */
const FLOATING_EXIT_FILES = [
	'src/__tests__/browser/floating-motion/listbox-panel-exit.test.tsx',
	'src/__tests__/browser/floating-motion/floating-closed-hold.test.tsx',
]

/**
 * The files whose subject is a first paint that only CSS opens at its place:
 * the server paint of a chat transcript opens at its end in each browser, with
 * no `scroll-initial-target`. The instances `first-paint-firefox` and
 * `first-paint-webkit` run these files with no module mock.
 */
const FIRST_PAINT_FILES = ['src/__tests__/browser/chat-transcript-first-paint.test.tsx']

/**
 * The files whose subject is a layout that WebKit computes apart from
 * Chromium, so a fix that passes in Chromium can fail on an iPhone. WebKit
 * breaks a line after an icon by the `white-space` of the next text, and
 * Chromium does not. WebKit can give a flex item with a height an automatic
 * smallest height that is its full height, so the item does not shrink. The
 * instance `layout-webkit` runs these files with no module mock.
 */
const LAYOUT_FILES = [
	'src/__tests__/browser/chat-activity-wrap.test.tsx',
	'src/__tests__/browser/motion/index-rail-shrink.test.tsx',
]

/**
 * The Firefox preferences of `density-firefox` and `press-firefox`. Vitest sets
 * `dom.multiple_import_maps.enabled` to `true`, but Firefox 157 ships with the
 * value `false`. With `true`, the import map probe of the Vitest orchestrator
 * page makes Firefox reset the module preloads of that page. If a preloaded
 * module is linked at that time, a release assertion stops the content process
 * (`MOZ_RELEASE_ASSERT(!ModuleIsLinked(module))` in `JS::ResetPreloadedModule`,
 * signal 11). The order of the preload and of the import sets if the module is
 * linked, so the crash occurs only in some runs. With `false`, Firefox rejects
 * the late import map and does not reset the preloads. The suite does not use
 * the import map: Vitest mocks a module with an import map only when `isolate`
 * is `true`.
 */
const FIREFOX_PREFS = { 'dom.multiple_import_maps.enabled': false }

/**
 * The locale and the time zone of each page, the same as in the jsdom suite.
 * Without them, the browser takes the zone and the locale of the process that
 * starts it. An instance that sets its own `provider` replaces the provider of
 * the suite, so each `playwright()` call gives this value.
 * `setup/locale-guard.ts` fails a page that does not get it.
 */
const CONTEXT_OPTIONS = { locale: 'en-US', timezoneId: 'UTC' }

/**
 * The options of the page of the `coarse` instance: the options of each page,
 * and a touch screen. With `hasTouch`, Chromium matches `(pointer: coarse)`,
 * `(any-pointer: coarse)`, and `(hover: none)`, in the tester iframe too. The
 * option belongs to the browser context, so it holds for each file of the
 * instance, and no other instance gets it. A CDP touch emulation on the shared
 * page cannot do this: when it stops, `hover: hover` and `pointer: fine` do not
 * come back, and each later file loses its `hover:` variants.
 */
const COARSE_CONTEXT_OPTIONS = { ...CONTEXT_OPTIONS, hasTouch: true }

/**
 * The options of the pages of the `forced-light` and the `forced-dark`
 * instances: the options of each page, forced colors, and the color scheme that
 * sets the forced palette. Chromium then matches `(forced-colors: active)`, in
 * the tester iframe too, and gives each system color the value of that
 * palette. The options belong to the browser context, so they hold for each
 * file of the instance, and no other instance gets them.
 *
 * A CDP media emulation on the shared page cannot do this cleanly. Each call
 * replaces each emulated feature, a file that stops before its restore hands
 * forced colors to each later file, and one file cannot change the palette
 * between its cases with no restore by hand. Each forced case runs in the two
 * instances, so it reads the two palettes.
 */
const FORCED_CONTEXT_OPTIONS = {
	light: { ...CONTEXT_OPTIONS, forcedColors: 'active', colorScheme: 'light' },
	dark: { ...CONTEXT_OPTIONS, forcedColors: 'active', colorScheme: 'dark' },
} as const

/**
 * The options of the page of the `reduced-motion` instance: the options of each
 * page, and a reader who asks for reduced motion. With `reducedMotion`, the page
 * matches `(prefers-reduced-motion: reduce)`, in the tester iframe too. Thus
 * three readers of the setting agree: `usePrefersReducedMotion`, the
 * `motion-reduce:` and `motion-safe:` rules of the CSS, and Motion under
 * `reducedMotion: 'user'`. A `matchMedia` stub cannot do this. It reaches only
 * the hook. The CSS reads the real media query, and Motion reads the query one
 * time for each page and keeps the value.
 */
const REDUCED_MOTION_CONTEXT_OPTIONS = { ...CONTEXT_OPTIONS, reducedMotion: 'reduce' as const }

/**
 * The instances in WebKit for the files of Wysiwyg and of the formatted field of
 * ChatPrompt: the typing, the input before the load, the citations, the
 * picker, and the link dialog. A contenteditable field, its selection, and its
 * input events differ between Blink and WebKit, and iOS Safari uses WebKit.
 * Playwright WebKit is not iOS Safari, but it shows a WebKit difference
 * before a check on a phone does.
 *
 * Each instance loads the module mocks of the Chromium instance whose folder
 * holds its files, so a file runs with the same doubles in the two engines.
 * The files that read the accessibility tree of Chromium or drive an input
 * method composition use CDP, which WebKit does not have, so no instance here
 * runs them.
 */
const WYSIWYG_WEBKIT = [
	{
		name: 'wysiwyg-webkit',
		mocks: 'src/__tests__/browser/setup/module-mocks.ts',
		include: [
			'src/__tests__/browser/wysiwyg-typing.test.tsx',
			'src/__tests__/browser/wysiwyg-early-input.test.tsx',
			'src/__tests__/browser/wysiwyg-toolbar-gap-press.test.tsx',
			'src/__tests__/browser/wysiwyg-heading-toggle.test.tsx',
			'src/__tests__/browser/wysiwyg-toolbar-more.test.tsx',
			'src/__tests__/browser/chat-prompt-wysiwyg-citations.test.tsx',
		],
	},
	{
		name: 'wysiwyg-floating-ui-webkit',
		mocks: 'src/__tests__/browser/floating-ui/setup/module-mocks.ts',
		include: [
			'src/__tests__/browser/floating-ui/wysiwyg-link-focus.test.tsx',
			'src/__tests__/browser/floating-ui/chat-prompt-picker.test.tsx',
		],
	},
	{
		name: 'wysiwyg-floating-motion-webkit',
		mocks: 'src/__tests__/browser/floating-motion/setup/module-mocks.ts',
		include: ['src/__tests__/browser/floating-motion/wysiwyg-link-dialog.test.tsx'],
	},
]

/** The CSS of this package, and not the CSS of a dependency. */
const PACKAGE_CSS = /^(?!.*[\\/]node_modules[\\/]).*\.css(?:\?(?!.*\b(?:raw|url)\b).*)?$/

/**
 * Tailwind for the browser suites, with the served CSS lowered as a build
 * lowers it.
 *
 * @remarks
 * `@tailwindcss/vite` runs Lightning CSS (`optimize`) in `build` only. In
 * `serve`, which Vitest browser mode uses, the CSS keeps its native nesting. A
 * variant such as `**:data-[slot=label]:font-medium` then reaches the browser as
 * `.x { :is(& *) { &[data-slot=label] { … } } }`. Chromium matches that form
 * much more slowly than the flat selector that a build ships. Each grid cell
 * carries `data-slot`, so each style recalculation paid for these rules. A
 * restyle of plain cells took more than twice as long with the nested CSS as
 * with the flat CSS.
 *
 * The last plugin runs the same `optimize` step on the CSS of this package
 * after Tailwind generates it. The suites therefore read the CSS that an app
 * ships, and a benchmark times the style cost of that CSS. The CSS of a
 * dependency stays as it ships.
 */
export function servedTailwind(): Plugin[] {
	return [
		...tailwindcss(),
		{
			name: 'ui:flatten-served-css',
			apply: 'serve',
			enforce: 'pre',
			transform: {
				filter: { id: PACKAGE_CSS },
				handler(code) {
					return { code: optimize(code, { minify: false }).code, map: null }
				},
			},
		},
	]
}

/**
 * Moves the real mouse off the tester iframe, past the edge of the page.
 *
 * The CDP cursor is page state, and one page serves every file an instance
 * runs. A `userEvent.hover` leaves it where it pointed. The next case that
 * renders a hover-driven element under that point opens it with no hover of
 * its own. `grid-cell-truncate-tooltip` did exactly that: the case before it
 * left the cursor over the same cell, and under load the tooltip opened after
 * its 250ms delay and before the case's own hover.
 *
 * A point inside the iframe can end up under whatever a later case renders.
 * A point outside it cannot. Since Vitest 5, a headless run sizes the page to
 * the iframe, so no point of the page lies outside the iframe. The cursor thus
 * parks on the corner just past the bottom-right edge of the page. The browser
 * finds no element there, so the element under the old point gets its leave
 * events.
 */
const parkPointer: BrowserCommand<[]> = async (context) => {
	const viewport = context.page.viewportSize()

	if (!viewport) throw new Error('parkPointer: the page has no viewport')

	await context.page.mouse.move(viewport.width, viewport.height)
}

/**
 * Puts the focus of the page in the tester iframe.
 *
 * The focused frame is page state too. A Tab from the last stop of the tester
 * document moves the focus out of the iframe: to the document of the runner, or
 * out of the page. The focus stays there in each later case and file, and a
 * later `userEvent.tab` or `userEvent.keyboard` then goes to the runner and not
 * to the case. `forced-colors-indicators` read `body` as the focus after a
 * case of another file tabbed past its grid.
 *
 * The focus of the iframe element moves the focus into its document. When the
 * focus left the page, the iframe is still the active element of the runner,
 * and a focus of the active element does nothing. Thus the iframe gets a blur
 * first. When the tester document has the focus, the command changes nothing,
 * so a case gets no focus or blur event of the window.
 */
const focusFrame: BrowserCommand<[]> = async (context) => {
	await context.iframe.owner().evaluate((frame: HTMLIFrameElement) => {
		if (frame.contentDocument?.hasFocus()) return

		frame.blur()

		frame.focus()
	})
}

/**
 * Moves the real mouse to the center of the element that `selector` matches in the tester
 * iframe, and holds the primary button down there. An `at` moves the mouse to that fraction of
 * the box of the element instead, from its top-left corner: `{ x: 0.95, y: 0.5 }` is near the
 * right edge, half way down.
 *
 * `at` is a fraction because a run with the UI scales the tester iframe. The box of the element is in page
 * pixels, and a CSS length of the element is not.
 *
 * `userEvent.click` sends `mousedown` and `mouseup` as one step. A case that reads the page
 * between the two (the focus during a press) needs the halves apart.
 */
const pressPointer: BrowserCommand<[selector: string, at?: { x: number; y: number }]> = async (
	context,
	selector,
	at,
) => {
	const target = context.iframe.locator(selector)

	if (at) {
		// A hover goes to the center, which another element can cover, such as a
		// dialog panel over its backdrop. The point of `at` is the target.
		const box = await target.boundingBox()

		if (!box) throw new Error(`pressPointer: ${selector} has no box`)

		await context.page.mouse.move(box.x + box.width * at.x, box.y + box.height * at.y)
	} else {
		await target.hover()
	}

	await context.page.mouse.down()
}

/**
 * A touch event that a touch command sends: its type, and the points that touch the screen after
 * it. A `touchEnd` lifts each finger, so its list is empty.
 */
type TouchStep = (
	type: 'touchStart' | 'touchMove' | 'touchEnd',
	touchPoints: { x: number; y: number }[],
) => Promise<void>

/**
 * Runs `gesture` on a CDP session of the page. `touch` sends each touch event of the gesture
 * through the input pipeline of Chromium. Each touch command sends its events here.
 *
 * When the gesture fails after a touch start and before its touch end, the finger stays down.
 * One page serves each file of the instance. Thus the next touch command of any file starts a
 * touch while that finger is down. Chromium then sends a new `pointerdown`, with no `pointerup`
 * or `pointercancel` of the old pointer before it. To prevent this, a failure sends a
 * `touchCancel`, and then gives the error to the case. A cancel lifts the finger with a
 * `pointercancel`, as on a phone, and does not click. When the cancel fails too, the finger
 * can stay down, and the case gets the two errors.
 */
async function withTouch(
	context: BrowserCommandContext,
	gesture: (touch: TouchStep) => Promise<void>,
) {
	const cdp = await context.page.context().newCDPSession(context.page)

	let down = false

	const touch: TouchStep = async (type, touchPoints) => {
		await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })

		down = type !== 'touchEnd'
	}

	try {
		await gesture(touch)
	} catch (error) {
		if (down) {
			await cdp
				.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
				.catch((cancelError: unknown) => {
					throw new AggregateError(
						[error, cancelError],
						'The touch failed, and its finger stays down',
					)
				})
		}

		throw error
	} finally {
		await cdp.detach()
	}
}

/**
 * Taps a real finger at the center of the element that `selector` matches in the tester iframe:
 * a touch start and a touch end at one point, through the input pipeline of Chromium. The
 * browser then makes the pointer events, the `mousedown`, and the click of a tap, and runs
 * their default actions. A `mousedown` that a test dispatches has no default action, so a case
 * that reads where a tap moves the focus needs a real one. The tap lands on whatever covers the
 * element at that point, such as a backdrop that opened over it. Chromium also moves the tap to
 * a near element that takes a press, as it does on a phone. An `at` taps at that fraction of
 * the box instead, as in {@link pressPointer}. A fraction under 0 or over 1 is outside the box.
 */
const tapPointer: BrowserCommand<[selector: string, at?: { x: number; y: number }]> = async (
	context,
	selector,
	at = { x: 0.5, y: 0.5 },
) => {
	const box = await context.iframe.locator(selector).boundingBox()

	if (!box) throw new Error(`tapPointer: ${selector} has no box`)

	const point = { x: box.x + box.width * at.x, y: box.y + box.height * at.y }

	await withTouch(context, async (touch) => {
		await touch('touchStart', [point])

		await touch('touchEnd', [])
	})
}

/**
 * The time that the finger of a {@link swipeTouch} rests at its last point before it lifts.
 * Chromium takes a finger that does not move for more than 80 ms before it lifts as a finger
 * at rest, with no velocity, so the lift starts no fling.
 */
const SWIPE_REST_MS = 100

/**
 * Drags a real finger across the element that `selector` matches in the tester iframe, through
 * the input pipeline of Chromium: a touch start at `from`, a touch move to each point of `path`,
 * and a touch end. Each point is a fraction of the box of the element, as in {@link pressPointer}.
 * The browser then decides, from `touch-action`, whether the touch pans the page or a scroller
 * and cancels the pointer, as it does on a phone. A pointer event that a test dispatches has no
 * such default action.
 *
 * The finger rests at its last point for {@link SWIPE_REST_MS} before it lifts, so the swipe
 * starts no fling and cannot test a flick. The moves come a few milliseconds apart, and Chromium
 * reads them as a fast finger. With no rest, the lift started a fling. A touch that stops a fling
 * does not tap on a phone, so Chromium suppressed the next tap on the shared page of the
 * instance: its touch and pointer events came, but its `mousedown` and its `click` did not. The
 * rest is a real time, not a timestamp on the events, so each event keeps the clock of the
 * browser, as the events of the other commands do. A slow machine can only make it longer.
 */
const swipeTouch: BrowserCommand<
	[selector: string, from: { x: number; y: number }, path: { x: number; y: number }[]]
> = async (context, selector, from, path) => {
	const box = await context.iframe.locator(selector).boundingBox()

	if (!box) throw new Error(`swipeTouch: ${selector} has no box`)

	const point = (at: { x: number; y: number }) => ({
		x: box.x + box.width * at.x,
		y: box.y + box.height * at.y,
	})

	await withTouch(context, async (touch) => {
		await touch('touchStart', [point(from)])

		for (const at of path) {
			await touch('touchMove', [point(at)])
		}

		await sleep(SWIPE_REST_MS)

		await touch('touchEnd', [])
	})
}

/**
 * Releases the primary button that {@link pressPointer} holds. With a `selector`, it first moves
 * the real mouse to the center of the element that the selector matches in the tester iframe.
 */
const releasePointer: BrowserCommand<[selector?: string]> = async (context, selector) => {
	if (selector) await context.iframe.locator(selector).hover()

	await context.page.mouse.up()
}

/**
 * Real-browser test suite (Vitest browser mode, Playwright: Chromium, and
 * Firefox and WebKit for the density, press, Wysiwyg, and floating exit files), split
 * into instances along the `@floating-ui/react` mock boundary (the mock is a
 * setup-file `vi.mock`, so it can only toggle per instance, not per file)
 * along the scrollbar mode of the browser, and along the geometry category:
 *
 * - `browser`: the layout, scroll, and computed style the jsdom suite can't
 *   see, when the subject is not layout geometry: react-virtual windowing,
 *   which renders zero rows under jsdom's zero-size viewport, scroll anchors,
 *   and hover color. `@floating-ui/react` is mocked
 *   (browser/setup/module-mocks.ts) so overlay panels render inline and
 *   settled.
 *
 * - `floating-ui` (browser/floating-ui/): the cases that need the live
 *   floating engine, modal focus containment (WCAG 2.4.3 / 2.1.2) and
 *   portal/ARIA wiring through a real `FloatingFocusManager`, with a setup
 *   variant that leaves `@floating-ui/react` real (motion stays mocked for
 *   determinism).
 *
 * - `motion` (browser/motion/): the cases that read the result of a real
 *   animation, such as the layers of a crossfade after it lands. This instance
 *   leaves `motion/react` real and mocks `@floating-ui/react` as `browser` does.
 *
 * - `geometry` (browser/geometry/): the cases whose subject is layout
 *   geometry (the boxes, hit areas, clipping, alignment, and RTL edges of a
 *   real layout) and the target-size and color-contrast axe rules. Its mocks
 *   are the ones `browser` uses, so a file moves between the two with no
 *   change. The `geometry` project of `vitest.config.ts` holds the
 *   computational half, and `pnpm test:geometry` runs the two.
 *
 * - `scrollbars` (browser/scrollbars/): the cases that measure a scroll range.
 *   Playwright starts headless Chromium with `--hide-scrollbars`. In that mode a
 *   `scrollbar-gutter: stable` scroller reserves the gutter, but it computes
 *   the scroll range as if the scrollbar had no width, so the range is 15 px
 *   short. This instance drops the flag, so its scrollers have real scrollbars.
 *   Its mocks are the ones `browser` uses.
 *
 * - `coarse` (browser/coarse/): the cases whose subject is a coarse pointer,
 *   such as the 44px floor of a hit area, the touch pitch, and a part that
 *   shows only to a finger. The page has a touch screen
 *   (`COARSE_CONTEXT_OPTIONS`), so the real `(pointer: coarse)` rules of the
 *   CSS apply, and `coarse/setup/coarse-guard.ts` fails a page that does not
 *   match them. Its mocks are the ones `browser` uses. `pnpm test:coarse` runs
 *   it, and `coarse/README.md` tells how to add a case.
 *
 * - `forced-light` and `forced-dark` (browser/forced/): the cases whose
 *   subject is forced colors, such as the outline that replaces a ring and the
 *   system color of a state. The page has forced colors and the light or the
 *   dark forced palette (`FORCED_CONTEXT_OPTIONS`), and
 *   `forced/setup/forced-guard.ts` fails a page that does not have them. The
 *   two instances run each file, so each case reads the two palettes. Their
 *   mocks are the ones `browser` uses. `pnpm test:forced` runs them, and
 *   `forced/README.md` tells how to add a case.
 *
 * - `reduced-motion` (browser/reduced-motion/): the cases whose subject is
 *   the result for a reader who asks for reduced motion. The page asks for
 *   reduced motion (`REDUCED_MOTION_CONTEXT_OPTIONS`), and Motion is real.
 *   `reduced-motion/setup/reduced-motion-guard.ts` fails a page that does not
 *   ask, or whose root has the Motion setting class. Its mocks are the ones
 *   `motion` uses. `pnpm test:reduced-motion` runs it, and
 *   `reduced-motion/README.md` tells how to add a case.
 *
 * - `floating-motion` (browser/floating-motion/): the cases that read the exit
 *   of a floating surface, such as the focus and the input of a menu panel
 *   while it animates out. This instance leaves `@floating-ui/react` and
 *   `motion/react` real. The `floating-ui` project mocks Motion, and the
 *   `motion` project mocks floating-ui, so neither of them has such an exit.
 *   It keeps the tooltip body loader mock of `floating-ui`.
 *
 * - `density-firefox` and `density-webkit`: the files whose subject is the
 *   density mechanism (`DENSITY_FILES`), in Firefox and in WebKit. A stepped
 *   value is a computed `calc()` of custom properties, and each engine can
 *   resolve it differently. A case that does not apply to an engine, such as
 *   a case that reads a WebKit-only pseudo-element, calls `ctx.skip` with the
 *   reason when `server.browser` names that engine. They load no module mock.
 *
 * - `press-firefox` and `press-webkit`: the files whose subject is the events
 *   of a press (`PRESS_FILES`), in Firefox and in WebKit, with no module mock.
 *
 * - `wysiwyg-webkit`, `wysiwyg-floating-ui-webkit`, and
 *   `wysiwyg-floating-motion-webkit`: the Wysiwyg files of `browser`,
 *   `floating-ui`, and `floating-motion`, in WebKit (`WYSIWYG_WEBKIT`).
 *
 * - `floating-exit-webkit`: the files whose subject is the position of a
 *   floating panel during its exit (`FLOATING_EXIT_FILES`), in WebKit.
 *
 * - `first-paint-firefox` and `first-paint-webkit`: the files whose subject is
 *   a first paint that only CSS opens at its place (`FIRST_PAINT_FILES`).
 *
 * - `layout-webkit`: the files whose subject is a layout that WebKit
 *   computes apart from Chromium (`LAYOUT_FILES`), in WebKit.
 *
 * The instances in Firefox and WebKit exist only when `ALL_ENGINES` is set,
 * because a dev machine often holds only Chromium. The `engines` job of
 * `ci.yml` sets it. `pnpm test:browser` runs the Chromium instances, and each
 * instance with `ALL_ENGINES=1`. `--project <name>` scopes to one.
 *
 * Instance-level `setupFiles` merge additively onto project-level ones
 * (project's run first), so `index.ts`/`act-environment.ts` (shared by both
 * instances) sit at project level as ordinary relative paths; only the
 * per-instance `module-mocks` boundary needs an absolute path, since
 * instance options are merged directly into the already-resolved project
 * config, unlike project-level paths which Vite resolves normally.
 */
export default defineConfig({
	plugins: [servedTailwind()],
	// The floor, not the whole set: the dependency scan finds these on its own,
	// and this list still covers the heavy graph if a later edit breaks the scan.
	// A module that the scan cannot resolve stops it, and Vite then pre-bundles
	// only this list. Each other package arrives one request at a time, and each
	// arrival runs the optimizer again and reloads the page. `@vitest/browser`
	// warns that such a reload can make tests fail or run two times. In CI a
	// reload broke a `vi.mock` factory, and the run failed before its first case.
	optimizeDeps: {
		include: [
			'@dnd-kit/core',
			'@dnd-kit/sortable',
			'@dnd-kit/utilities',
			'@floating-ui/react',
			// A subpath is its own optimizer entry, as `jest-dom/vitest` below is.
			// `use-floating-reference` imports it, and a cache built before that
			// import discovers it lazily and reloads the page mid-run.
			'@floating-ui/react/utils',
			'@internationalized/date',
			'@tanstack/virtual-core',
			'card-validator',
			'lucide-react',
			'motion',
			'motion/react',
			'motion/react-m',
			'pdfjs-dist',
			'pdfjs-dist/legacy/build/pdf.mjs',
			'react',
			'react-dom',
			'react-dom/client',
			// The Shiki worker of `CodeBlock` imports these. The scan does not follow
			// a worker, so its imports are listed here.
			'shiki/core',
			'shiki/engine/javascript',
			'shiki/langs',
			'shiki/themes',
			'tinykeys',
			'axe-core',
			'@testing-library/react',
			'@testing-library/user-event',
			'@testing-library/jest-dom',
			// Subpath imports are separate optimizer entries from their bare
			// package: without this entry, a cold cache discovers the setup's
			// `@testing-library/jest-dom/vitest` import lazily and reloads the
			// page mid-run.
			'@testing-library/jest-dom/vitest',
		],
	},
	test: {
		// The files of the instances, and each instance sets its own
		// `include`. Vitest starts the dependency scan of the browser server from
		// the test files of this level, and the default is each test file of the
		// package. The node suites then enter the scan too, and a module that the
		// optimizer cannot bundle for a browser stops the run, such as the native
		// binding of Tailwind that the tests of the docs build import.
		include: ['src/__tests__/browser/**/*.test.{ts,tsx}'],
		// The source that a run with `COVERAGE` measures (`coverage` in
		// `vitest.base.ts`). `scripts/coverage/merge.ts` merges this report with
		// the reports of the jsdom suite.
		coverage: { ...coverage, enabled: COVERAGE, reportsDirectory: 'coverage/browser' },
		globals: true,
		// The same rule `vitest.config.ts` states: machine speed must change when a
		// test passes, never whether it passes. Both budgets were Vitest's own
		// browser defaults until now (`testTimeout ??= browser.enabled ? 15e3 :
		// 5e3` and `hookTimeout ??= browser.enabled ? 3e4 : 1e4`) so the suite ran
		// to a number no one here chose and a version bump can move. They are
		// declared at those values, which pins what a bump would take away.
		//
		// They scale on CI and under coverage by `BUDGET_FACTOR`, as `budget()`
		// does. Under load, one
		// `userEvent` call took many times longer than on a dev machine, and the
		// first case of `radio-read-only` ran past a flat 15s. A case that is slow
		// but still moves then fails on a slow machine only, which the rule above
		// forbids.
		//
		// `asyncUtilTimeout` is RTL's waitFor/findBy budget, injected by
		// `browser/setup/index.ts`. The browser suite had none, so it ran at RTL's
		// own 1s default on every machine: the one suite that does real layout, on
		// the most loaded page. It scales to 4s on CI now, as the jsdom projects
		// do, and stays at 1s locally. Under coverage, it scales by
		// `COVERAGE_FACTOR` too (`ASYNC_UTIL_TIMEOUT`). It sits far below
		// `testTimeout`, so a stuck wait fails as an RTL timeout carrying the
		// callback's last error rather than as an opaque test timeout.
		testTimeout: 15_000 * BUDGET_FACTOR,
		hookTimeout: 30_000 * BUDGET_FACTOR,
		// A `waitFor` override in a case that needs longer than the budget above
		// scales by the same rule; `browser/helpers/wall-clock.ts` reads this.
		// It governs no real-time hold: a budget costs nothing on a green run,
		// where a hold spends its full value every time.
		provide: {
			...budgets.provide,
			asyncUtilTimeout: ASYNC_UTIL_TIMEOUT,
			budgetFactor: BUDGET_FACTOR,
		},
		// The budget of `expect.poll`, by the same rule. Vitest gives each poll a
		// default of 1s on every machine, and no option above scales it. It is the
		// budget of `asyncUtilTimeout`, so a poll and a `waitFor` fail at one time.
		expect: { ...assertions, poll: { timeout: ASYNC_UTIL_TIMEOUT } },
		// The cleanup of `vitest.shared.mts`, for the shared registry that `isolate`
		// declares below.
		...cleanup,
		// One page per instance, and one module graph across the files it runs. The
		// default re-imports the graph for every file, and import then held most of
		// the wall clock of the suite. With the graph shared, the suite takes a
		// fraction of that time, and every test still passes. The price is the one
		// the jsdom `unit` project has paid since August: a shared window across a
		// page's files. The same residue rules apply: remove appended nodes in
		// `onTestFinished`, and declare no per-file `vi.mock` (the two
		// `module-mocks` setup files are the only doubles, and they toggle per
		// instance).
		isolate: false,
		// One file at a time. With `isolate: false`, Vitest sends the files of
		// each worker to the same page, so the files of three workers ran in one
		// window at the same time. A file then changed the window of the files
		// beside it. For example, the `beforeAll` viewport of `lightbox-corners`
		// changed the width in a case of a layout morph file. Motion starts no
		// layout animation for 250ms after a change of the width, so the morph
		// did not run. The viewport rules of
		// `test-isolation-boundary.test.ts` and `settleViewport` in
		// `browser/setup/viewport.ts` hold only when each page runs one file at a
		// time. The CI job gets more shards to pay for the lost parallelism.
		fileParallelism: false,
		// The shuffle `vitest.config.ts` runs, and for the same reason: an order
		// dependency between files that share a page fails early rather than once
		// a file moves. It could not land while clicks died at random after a
		// drag. Since #1180 closed that, ten seeds pass.
		//
		// The sequencer deals the long files first, then the other files in
		// path order (`split-sequencer.ts`). Each forced file runs twice, once
		// per palette. This order gives each of the four shards three long
		// runs. It puts the two focus sweeps, the chart tiers and the drawer
		// swipe on separate shards. The `browser/` prefix keeps the coarse
		// chart test out of the list.
		//
		// `chart-prepaint` holds more cases than one shard can take beside its
		// other files, so it runs in each shard. There it does only its part of
		// the cases (`inject('shard')`, which `setup/shard.ts` gives).
		globalSetup: ['./src/__tests__/setup/shard.ts'],
		sequence: {
			...sequence,
			sequencer: splitSequencer(
				['browser/chart-prepaint.test.tsx'],
				[
					'browser/forced/focus-sweep.test.tsx',
					'browser/chart-first-paint-tier.test.tsx',
					'browser/motion/drawer-swipe.test.tsx',
					'browser/geometry/drawer-fit-aspect.test.tsx',
					'browser/grid-window-first-paint.test.tsx',
					'browser/motion/panel-travel.test.tsx',
					'browser/forced/forced-colors-indicators.test.tsx',
					'browser/chat-transcript-window.test.tsx',
					'browser/grid-mixed-heights.test.tsx',
					'browser/motion/overlay-keyboard-travel.test.tsx',
				],
			),
		},
		// A run that does not pass prints the command that replays it, with its
		// seed, its shard, and `COVERAGE` (`replayReporter` in `vitest.base.ts`).
		// A replay with the seed alone runs another order, because the sequencer
		// shuffles the files of the shard only.
		reporters,
		setupFiles: [
			'./src/__tests__/setup/locale-guard.ts',
			'./src/__tests__/browser/setup/index.ts',
			'./src/__tests__/setup/console-guard.ts',
			'./src/__tests__/setup/catalogs.ts',
			// `userEvent.setup()` patches HTMLElement.prototype.focus with a
			// getter-only accessor and never restores it. Under `isolate: false` the
			// prototype is shared across the instance's files, so the patch outlives
			// its own file. The jsdom projects have carried this guard since the
			// shared worker landed; this suite shares a page on the same terms and
			// did not. No browser file assigns `el.focus` today, so this is
			// prevention rather than a fix: seven tests hit the leak when files
			// moved into this suite.
			'./src/__tests__/setup/restore-prototype-focus.ts',
			'./src/__tests__/browser/setup/act-environment.ts',
		],
		browser: {
			enabled: true,
			// `browser/setup/index.ts` calls `parkPointer` and `focusFrame` before every case.
			commands: { focusFrame, parkPointer, pressPointer, releasePointer, swipeTouch, tapPointer },
			provider: playwright({ contextOptions: CONTEXT_OPTIONS }),
			headless: true,
			screenshotFailures: false,
			// The size every file arrives at. Vitest resets the iframe to this value
			// before each file, so a file that sets its own size keeps it to itself:
			// measured across a full run, each file arrives here and some depart
			// at a size of their own. A file inherits nothing from the file
			// before it, and needs no restore.
			//
			// 414x896 is the value the suite has always run at, because it is
			// Vitest's own default (`resolved.browser.viewport.width ??= 414`).
			// Declaring it changes nothing today and stops a version bump from
			// moving it. It is also the right end of the range to gate at:
			// `browser/geometry/geometry-invariants.test.tsx` states its contract as no
			// page-level horizontal overflow at the default viewport, which asserts
			// almost nothing at a desktop width. The whole suite passes at 1280x800,
			// so gating wide later costs no edits.
			//
			// `test-isolation-boundary` holds where a file may declare another size.
			viewport: { width: 414, height: 896 },
			instances: [
				{
					browser: 'chromium',
					name: 'browser',
					setupFiles: [resolve(import.meta.dirname, 'src/__tests__/browser/setup/module-mocks.ts')],
					include: ['src/__tests__/browser/**/*.test.{ts,tsx}'],
					exclude: [
						...configDefaults.exclude,
						'src/__tests__/browser/coarse/**',
						'src/__tests__/browser/floating-motion/**',
						'src/__tests__/browser/floating-ui/**',
						'src/__tests__/browser/forced/**',
						'src/__tests__/browser/geometry/**',
						'src/__tests__/browser/motion/**',
						'src/__tests__/browser/reduced-motion/**',
						'src/__tests__/browser/scrollbars/**',
					],
				},
				{
					browser: 'chromium',
					name: 'geometry',
					setupFiles: [resolve(import.meta.dirname, 'src/__tests__/browser/setup/module-mocks.ts')],
					include: ['src/__tests__/browser/geometry/**/*.test.{ts,tsx}'],
				},
				{
					browser: 'chromium',
					name: 'scrollbars',
					provider: playwright({
						contextOptions: CONTEXT_OPTIONS,
						launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
					}),
					setupFiles: [resolve(import.meta.dirname, 'src/__tests__/browser/setup/module-mocks.ts')],
					include: ['src/__tests__/browser/scrollbars/**/*.test.{ts,tsx}'],
				},
				{
					browser: 'chromium',
					name: 'coarse',
					provider: playwright({ contextOptions: COARSE_CONTEXT_OPTIONS }),
					setupFiles: [
						resolve(import.meta.dirname, 'src/__tests__/browser/setup/module-mocks.ts'),
						resolve(import.meta.dirname, 'src/__tests__/browser/coarse/setup/coarse-guard.ts'),
					],
					include: ['src/__tests__/browser/coarse/**/*.test.{ts,tsx}'],
				},
				...(['light', 'dark'] as const).map((scheme) => ({
					browser: 'chromium' as const,
					name: `forced-${scheme}`,
					provider: playwright({ contextOptions: FORCED_CONTEXT_OPTIONS[scheme] }),
					setupFiles: [
						resolve(import.meta.dirname, 'src/__tests__/browser/setup/module-mocks.ts'),
						resolve(import.meta.dirname, 'src/__tests__/browser/forced/setup/forced-guard.ts'),
					],
					include: ['src/__tests__/browser/forced/**/*.test.{ts,tsx}'],
				})),
				{
					browser: 'chromium',
					name: 'floating-ui',
					setupFiles: [
						resolve(import.meta.dirname, 'src/__tests__/browser/floating-ui/setup/module-mocks.ts'),
					],
					include: ['src/__tests__/browser/floating-ui/**/*.test.{ts,tsx}'],
				},
				{
					browser: 'chromium',
					name: 'motion',
					setupFiles: [
						resolve(import.meta.dirname, 'src/__tests__/browser/motion/setup/module-mocks.ts'),
					],
					include: ['src/__tests__/browser/motion/**/*.test.{ts,tsx}'],
				},
				{
					browser: 'chromium',
					name: 'reduced-motion',
					provider: playwright({ contextOptions: REDUCED_MOTION_CONTEXT_OPTIONS }),
					setupFiles: [
						resolve(import.meta.dirname, 'src/__tests__/browser/motion/setup/module-mocks.ts'),
						resolve(
							import.meta.dirname,
							'src/__tests__/browser/reduced-motion/setup/reduced-motion-guard.ts',
						),
					],
					include: ['src/__tests__/browser/reduced-motion/**/*.test.{ts,tsx}'],
				},
				{
					browser: 'chromium',
					name: 'floating-motion',
					setupFiles: [
						resolve(
							import.meta.dirname,
							'src/__tests__/browser/floating-motion/setup/module-mocks.ts',
						),
					],
					include: ['src/__tests__/browser/floating-motion/**/*.test.{ts,tsx}'],
				},
				...(ALL_ENGINES
					? [
							{
								browser: 'firefox' as const,
								name: 'density-firefox',
								provider: playwright({
									contextOptions: CONTEXT_OPTIONS,
									launchOptions: { firefoxUserPrefs: FIREFOX_PREFS },
								}),
								include: DENSITY_FILES,
							},
							{ browser: 'webkit' as const, name: 'density-webkit', include: DENSITY_FILES },
							{
								browser: 'firefox' as const,
								name: 'press-firefox',
								provider: playwright({
									contextOptions: CONTEXT_OPTIONS,
									launchOptions: { firefoxUserPrefs: FIREFOX_PREFS },
								}),
								include: PRESS_FILES,
							},
							{ browser: 'webkit' as const, name: 'press-webkit', include: PRESS_FILES },
							{
								browser: 'webkit' as const,
								name: 'floating-exit-webkit',
								setupFiles: [
									resolve(
										import.meta.dirname,
										'src/__tests__/browser/floating-motion/setup/module-mocks.ts',
									),
								],
								include: FLOATING_EXIT_FILES,
							},
							{
								browser: 'firefox' as const,
								name: 'first-paint-firefox',
								provider: playwright({
									contextOptions: CONTEXT_OPTIONS,
									launchOptions: { firefoxUserPrefs: FIREFOX_PREFS },
								}),
								include: FIRST_PAINT_FILES,
							},
							{
								browser: 'webkit' as const,
								name: 'first-paint-webkit',
								include: FIRST_PAINT_FILES,
							},
							{ browser: 'webkit' as const, name: 'layout-webkit', include: LAYOUT_FILES },
						]
					: []),
				...(ALL_ENGINES
					? WYSIWYG_WEBKIT.map(({ name, mocks, include }) => ({
							browser: 'webkit' as const,
							name,
							setupFiles: [resolve(import.meta.dirname, mocks)],
							include,
						}))
					: []),
			],
		},
	},
})
