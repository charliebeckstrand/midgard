/**
 * What one keystroke on an open dropdown costs in a real engine.
 *
 * The jsdom suite (`../menu.bench.tsx`) reads a high cost per arrow press. It
 * puts nearly all of that on the scroll-ancestor walk in `moveTo`, which calls
 * `getComputedStyle` at each level from the row up to `<html>`. The jsdom
 * engine resolves style in JavaScript, so it prices that walk far above what a
 * browser charges. This bench is the honest number.
 *
 * Each rung runs twice, capped and uncapped. A capped panel has a real
 * scroller, so the walk stops at the first ancestor. An uncapped panel (the
 * default) has no cap of its own. When its rows fit, the walk finds no
 * scroller and stops below `<body>`, and the gap between the pair is the cost
 * of that fruitless walk. The fit cap of the floating layer (`fitHeight` in
 * `useMenuRoot`) gives a taller panel a scroller too. In the bench viewport,
 * the 24-row and 64-row uncapped panels have one, so only the 8-row pair
 * prices the fruitless walk.
 *
 * `dispatch only` is the floor to subtract: the same event on the same row,
 * carrying a key no handler acts on. What remains above it is the rove. It
 * takes a menu of its own, so the rove rungs keep their own cursor.
 */

import type { Bench } from 'vitest'
import { vi } from 'vitest'
import { compareBenches } from '../compare'
import { WINDOW } from './harness'
import type { Probe } from './menu-probe'
import { MENU_ROWS, keyTarget, openDropdown, pressKey } from './menu-probe'

/** One row count, mounted both ways, so the pair prices the walk at that size. */
type Rung = { count: number; uncapped: Probe; capped: Probe }

const rungs: Rung[] = []

for (const count of MENU_ROWS) {
	rungs.push({
		count,
		uncapped: await openDropdown(count, false, `menu-key-plain-${count}`),
		capped: await openDropdown(count, true, `menu-key-capped-${count}`),
	})
}

const FLOOR_ROWS = 24

const floor = await openDropdown(FLOOR_ROWS, false, 'menu-key-floor')

/** Registers one press bench per rung, against the panel `pick` names. */
function pressBenches(bench: Bench, pick: (rung: Rung) => Probe, key: string, label: string) {
	for (const rung of rungs) {
		bench(`${rung.count} rows · ${label}`, () => {
			pressKey(keyTarget(pick(rung)), key)
		})
	}
}

compareBenches(
	'menu · keystroke floor',
	(bench) => {
		// A key the panel's handler reads and passes over: React's own dispatch,
		// the composed handlers, and nothing else.
		bench(`${FLOOR_ROWS} rows · dispatch only`, () => {
			pressKey(keyTarget(floor), 'F9')
		})
	},
	WINDOW.settled,
)

compareBenches(
	'menu · keyboard rove · uncapped panel (the default)',
	(bench) => {
		pressBenches(bench, (rung) => rung.uncapped, 'ArrowDown', 'ArrowDown')
	},
	WINDOW.settled,
)

compareBenches(
	'menu · keyboard rove · capped panel (a real scroller)',
	(bench) => {
		pressBenches(bench, (rung) => rung.capped, 'ArrowDown', 'ArrowDown')
	},
	WINDOW.settled,
)

/**
 * A fake clock for the type-ahead buffer's timer alone, set up around each
 * rung's warmup and run. The reset runs inside the timed region, and the floor
 * rung below prices it.
 */
const FAKE_CLOCK = {
	beforeAll: () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
	},
	afterAll: () => {
		vi.useRealTimers()
	},
}

compareBenches(
	'menu · typeahead · uncapped panel',
	(bench) => {
		// The buffer clears after an idle window, and each press restarts that timer.
		// A bench presses far faster than the window, so on a real clock the query
		// gains one letter on each iteration, and the match walks the whole of it.
		// Each press here fires the reset after it, so every press starts from an
		// empty buffer.
		for (const rung of rungs) {
			bench(`${rung.count} rows · one letter`, FAKE_CLOCK, () => {
				pressKey(keyTarget(rung.uncapped), 'o')

				vi.runOnlyPendingTimers()
			})
		}

		// What the reset adds to each rung above: one fake timer, scheduled and fired.
		bench('fake clock · one timer, scheduled and fired', FAKE_CLOCK, () => {
			setTimeout(() => {}, 500)

			vi.runOnlyPendingTimers()
		})
	},
	WINDOW.settled,
)
