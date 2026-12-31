import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, inject, vi } from 'vitest'
import { DEFAULT_FOOTER_SELECTOR } from '../../core/panel/base'
import { releaseIntersection } from '../helpers/intersection-stub'
import { settleAct, trackedAct } from '../helpers/pending-act'
import { installSingletonResets } from '../helpers/reset-singletons'
import { installResidueGuard } from '../helpers/residue'
import { restoreClock, restoreDoubles } from '../helpers/restore-test-state'
import { cleanupRoots } from '../helpers/unmount-at-cleanup'
import { completeAnimations } from '../mocks/motion'

import './aria'
import './geometry'
import './jsdom-stubs'
import './locale-guard'
import { clearCookies } from '../helpers/clear-cookies'
import { clearHash } from '../helpers/clear-hash'

declare module 'vitest' {
	interface ProvidedContext {
		asyncUtilTimeout: number
	}

	// The DOM matchers of Vitest 5 browser mode type `toHaveTextContent` with a
	// string only. Both setups register the matchers of jest-dom, which also
	// take a RegExp, and these replace the built-in ones at run time.
	interface Matchers<R, T> {
		toHaveTextContent(text: string | number | RegExp, options?: { normalizeWhitespace: boolean }): R
	}
}

// The waitFor/findBy budget is provided by vitest.config.ts, which owns the
// CI wall-clock headroom policy alongside testTimeout.
configure({ asyncUtilTimeout: inject('asyncUtilTimeout') })

// The `unit` project shares one jsdom window across every file a worker runs,
// which is the condition the browser suite's residue guard was written for.
// `cleanup()` removes the containers React owns and nothing else, so a node a
// case appended to the body outlives it. See `helpers/residue.ts` for the
// placement this registration depends on.
installResidueGuard()

// RTL sets `IS_REACT_ACT_ENVIRONMENT` in a `beforeAll` that it registers when
// its module loads, and it restores the old value in an `afterAll`. Under
// `isolate: false`, the module loads one time for each worker. Thus only the
// first file of a worker gets the hook, and each file after it runs with the
// flag that the `afterAll` restored. A direct `act()` from `react` then logs
// "The current testing environment is not configured to support act(...)".
// This file runs again for each file, so this hook sets the flag for each file.
beforeAll(async () => {
	// The last cleanup of the previous file can time out before this file renders.
	await settleAct()

	globalThis.IS_REACT_ACT_ENVIRONMENT = true
})

// Vitest keeps the doubles of `module-mocks.ts` in a registry for each file. It
// clears the registry when a file ends, and the setup of the next file fills it
// again. A module that loads between the two binds the real module, not the
// double, and keeps that binding for each later file of the worker. A load that
// a hook starts after the last case can land there. The wait at the end of each
// file keeps each load in the file that started it.
afterAll(() => vi.dynamicImportSettled())

// jsdom loads no Tailwind, but a panel needs one base style of `ui/tailwind.css`
// to hide its default footer when it has its own. Without the style, each panel
// with a Footer shows two, and a query for its Close button finds the hidden one.
if (!document.querySelector('style[data-default-footer-style]')) {
	const style = document.createElement('style')

	style.setAttribute('data-default-footer-style', '')

	style.textContent = `${DEFAULT_FOOTER_SELECTOR} { display: none !important }`

	document.head.append(style)
}

// Registered before the `afterEach` below, whose `cleanup` then runs first.
installSingletonResets()

/** Runs each timer that is left on a fake clock, also the timers that these timers start. */
function runLeftTimers(): void {
	if (vi.isFakeTimers()) vi.runAllTimers()
}

// When the import wait exceeds the hook timeout, Vitest skips the rest of
// the cleanup hooks. Wait before a new case can render on the same queue.
beforeEach(settleAct)

afterEach(async ({ signal }) => {
	// A timeout ends the test before an axe scan or the cleanup between
	// property examples has left act. An unmount opens another act scope.
	if (signal.aborted) await settleAct()

	// Before `cleanup`, so a timer spy cannot outlive the fake clock it wraps.
	restoreDoubles()

	// A fake clock comes off only when it holds no timer. `useRealTimers` does
	// not run the timers that are left, and their owners do not know. jsdom is
	// such an owner: it schedules its rendering update and its tasks on the
	// global timers, which are the timers that a case fakes. After a timer that
	// never fires, it runs no frame again on the shared window. Thus the setup
	// runs each timer that is left, after the unmount, which stops the timers
	// of the tree. A timer that repeats and that a case leaves fails here,
	// because it never ends. A Motion animation that the case left also runs on
	// these timers, so it ends first (`mocks/motion.ts`).
	//
	// Each step runs also when a step before it throws, so an unmount that
	// throws leaves no timer and no fake clock to the next case. The first error
	// fails the case.
	const errors: unknown[] = []

	for (const step of [
		cleanup,
		cleanupRoots,
		completeAnimations,
		runLeftTimers,
		restoreClock,
		releaseIntersection,
	]) {
		try {
			step()
		} catch (error) {
			errors.push(error)
		}
	}

	if (errors.length > 0) throw errors[0]

	// A case can start a load and not wait for it. An example is the idle load
	// of the code module of a docs example, which starts after the frame of the
	// example mounts. The first load of a module transforms it, so the
	// load can end in a later case. Its readers then render outside `act` there.
	// This wait keeps each load in the case that started it. The wait is in
	// `act`, because a root that a case makes and unmounts itself can still be
	// mounted when its case failed.
	await trackedAct(() => vi.dynamicImportSettled())

	// `userEvent.setup()` puts a clipboard stub on the navigator. user-event
	// registers the hooks that reset and remove the stub when its module loads,
	// thus only in the first file of a worker. Without this removal, the stub and
	// the text that a case copies stay for each later case and file.
	Reflect.deleteProperty(navigator, 'clipboard')

	// The locale provider writes a cookie, and the window keeps it for each later
	// case and file of the worker.
	clearCookies()

	// jsdom follows a link to a hash, and the window keeps the hash for each later
	// case and file of the worker. jsdom follows the link in a task after the
	// click, and that task runs before the wait above ends.
	clearHash()

	// The appearance and locale providers store each choice in web storage, and
	// the window keeps it for each later case and file of the worker.
	localStorage.clear()
})
