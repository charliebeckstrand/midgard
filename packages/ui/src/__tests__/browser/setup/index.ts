import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, inject } from 'vitest'
import { commands } from 'vitest/browser'
import { loadListDnd } from '../../../components/list/use-list-dnd'
import { loadGridDataDialogs } from '../../../modules/grid/grid-data-dialogs'
import { loadQueryBuilderDnd } from '../../../modules/query/query-builder/use-query-builder-dnd'
import { clearHash } from '../../helpers/clear-hash'
import { installSingletonResets } from '../../helpers/reset-singletons'
import { installResidueGuard } from '../../helpers/residue'
import { restoreTestState } from '../../helpers/restore-test-state'
import { cleanupRoots } from '../../helpers/unmount-at-cleanup'
import '../../helpers/axe'
import '../../setup/aria'
import '../../setup/geometry'
import { pageState } from './forensics'
import './tailwind.css'
import { settleViewport } from './viewport'

// Browser-suite setup. Registers the axe, jest-dom, and geometry matchers, sets the
// waitFor/findBy budget, and tears down the DOM between cases. No `matchMedia`
// / `ResizeObserver` stubs; the real engine provides them.

// The budget is provided by vitest.browser.config.ts, which owns the CI
// wall-clock headroom policy alongside testTimeout. Without this the suite that
// does real layout ran at RTL's own 1s default on every machine, while the
// jsdom projects took 4s on CI.
declare module 'vitest' {
	interface ProvidedContext {
		budgetFactor: number
	}
}

declare module 'vitest/browser' {
	interface BrowserCommands {
		/** Moves the real mouse off the tester iframe. `vitest.browser.config.ts` defines it. */
		parkPointer: () => Promise<void>
		/** Puts the focus of the page in the tester iframe. `vitest.browser.config.ts` defines it. */
		focusFrame: () => Promise<void>
		/** Holds the real primary button down over the element that `selector` matches, at its center or at the fraction `at` of its box. `vitest.browser.config.ts` defines it. */
		pressPointer: (selector: string, at?: { x: number; y: number }) => Promise<void>
		/** Releases the real primary button, over the element that `selector` matches when one is given. `vitest.browser.config.ts` defines it. */
		releasePointer: (selector?: string) => Promise<void>
		/** Taps a real finger at the center of the element that `selector` matches, or at the fraction `at` of its box, through whatever covers it. `vitest.browser.config.ts` defines it. */
		tapPointer: (selector: string, at?: { x: number; y: number }) => Promise<void>
		/** Drags a real finger across the element that `selector` matches, from `from` through each point of `path`, as fractions of its box, and lifts it at rest, with no fling. `vitest.browser.config.ts` defines it. */
		swipeTouch: (
			selector: string,
			from: { x: number; y: number },
			path: { x: number; y: number }[],
		) => Promise<void>
	}
}

configure({ asyncUtilTimeout: inject('asyncUtilTimeout') })

// `tailwind.css` gives the fonts of ui (`src/fonts/fonts.css`). The browser loads a
// font face only when text first needs it, and then it swaps the font in. A
// case that reads a text box at that moment reads the fallback face, and a
// later case reads the font. Each file thus loads the sans and the mono font
// before its first case, so each case measures the same face. A load gets only
// the faces whose `unicode-range` holds a character of its text, so the text
// holds a character of the basic face and one of the latin face.
const FACE_TEXT = 'aé'

beforeAll(async () => {
	await Promise.all([
		document.fonts.load('1em "Google Sans Flex"', FACE_TEXT),
		document.fonts.load('1em "Google Sans Code"', FACE_TEXT),
	])
})

// `@testing-library/user-event` puts a clipboard stub on `navigator`, and its
// `afterAll` removes the stub at the end of the first file that loads it. To
// remove the stub, it restores the own `clipboard` property that it found. In a
// browser, `clipboard` is a getter on `Navigator.prototype` and not an own
// property, so user-event writes an own `clipboard` property of `undefined`.
// Under `isolate: false` that property stays on the page. Each later file then
// reads `navigator.clipboard` as `undefined` until a user-event call adds a new
// stub. CI put `color-picker-press-focus` in that gap on #2023 and #2033.
//
// Each case starts with the browser's own clipboard, so the text that a case
// copies into a stub does not reach the next case. The next user-event call
// adds its stub again.
beforeEach(() => {
	Reflect.deleteProperty(navigator, 'clipboard')
})

installResidueGuard()

// Registered before the `afterEach` below, whose `cleanup` then runs first.
installSingletonResets()

// A case starts with the cursor off the page, whatever the case before it
// hovered. See `parkPointer` in `vitest.browser.config.ts`. It runs before the
// case renders, so a case that failed or timed out still hands on a clean page.
beforeEach(() => commands.parkPointer())

// A case starts with the focus in its own document, whatever the case before it
// tabbed out of. See `focusFrame` in `vitest.browser.config.ts`.
beforeEach(() => commands.focusFrame())

// A case starts with no hash in the URL, whatever link the case before it
// followed. `grid-filter-sheet` read the hash of a link that a case of
// `close-press-focus` followed.
beforeEach(clearHash)

// A case starts after the browser reports the size of its window, whatever
// size the file before it or a `beforeAll` of its own set. See
// `settleViewport` in `viewport.ts`.
beforeEach(() => settleViewport())

afterEach((ctx) => {
	// Read before cleanup, so the dump describes the page the failing test left,
	// and only when there is a failure to explain: the runner sets the result
	// state before it calls this hook, so the green tests of a clean run pay
	// nothing. A dump built for every test would force a layout flush on the
	// largest tree in the suite for each test, and discard all but one.
	if (ctx.task.result?.state === 'fail') console.error(`page state at failure:\n  ${pageState()}`)

	// The spies, the stubs, and a fake clock that a case times out with come off
	// before `cleanup`. The jsdom setup removes the clock after `cleanup`,
	// because jsdom schedules on the timers that a case fakes.
	restoreTestState()

	cleanup()

	cleanupRoots()
})

// A reorderable `List` loads its dnd-kit parts after it mounts, and the rows
// mount again when they arrive. A case that drags a row at once would then
// depend on the order of the cases. The load before each file gives each case
// the state of a page that already loaded the parts.
// `list-reorder-hydration.test.tsx` checks a list that hydrates.
beforeAll(() => loadListDnd())

// A `QueryBuilder` that reorders loads its pointer drag after it mounts, and its
// tree mounts again when the drag arrives. The load before each file gives each
// case the state of a page that already loaded the drag.
beforeAll(() => loadQueryBuilderDnd())

// The grid loads its dialogs on the first open. Under load, that import took
// longer than the budget of a `findByRole` that waits for a dialog, so the
// first case on a page to open one failed at random. The load before each file
// gives each case the state of a page that already loaded them, as
// `setup/grid-modules.ts` does for the jsdom suites.
beforeAll(() => loadGridDataDialogs())

// An editable grid renders from a chunk of its own, and suspends until the chunk
// is loaded. The load before each file gives each case the state of a page that
// already loaded it, so an editable grid renders in its first pass. The import
// waits for this hook, as the import of the tooltip loader below does. A static
// import here would load the grid before the module mocks of the instance, and
// the grid would then hold the real modules.
beforeAll(async () => {
	const { loadGridEditing } = await import('../../../modules/grid/grid-data')

	await loadGridEditing()
})

// A tooltip loads the module of its panel after it mounts. The first load in a
// page also transforms the module, and a slow runner can take more than two
// frames for it. A case that reads an open panel can then read before the panel
// is there, and a case that counts commits can see the handover to the loaded
// state. The order of the files decides which case loads first. The load
// before each file gives each case the state of a page that already loaded the
// module. It runs in each instance, also in the density instances, which load
// no module mock. The import waits for this hook, so a project that mocks the
// loader gets its mock. `tooltip-first-intent.test.tsx` holds the load in each
// case, and thus tests the state before the load.
beforeAll(async () => {
	const { tooltipBody } = await import('../../../components/tooltip/tooltip-body-loader')

	await tooltipBody.load()
})
