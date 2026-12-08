import { act } from '@testing-library/react'
import type { JestAxe } from 'jest-axe'
import { configureAxe, toHaveNoViolations } from 'jest-axe'
import { expect } from 'vitest'

// Register `toHaveNoViolations` here, not in `setup/index.ts`. Then axe-core
// loads only for the suites that import `axe` or `axePage` from this module,
// and not for each file of the jsdom setup.
expect.extend(toHaveNoViolations)

// The types of jest-axe add the matcher to `jest.Matchers`, which Vitest 5 does
// not read.
declare module 'vitest' {
	interface Matchers<R, T> {
		toHaveNoViolations(): R
	}
}

/**
 * The two rules that need a real layout engine, off for both jsdom runners.
 * The browser suite asserts them instead, through its own runner.
 */
const GEOMETRY_BLIND = {
	'color-contrast': { enabled: false },
	'target-size': { enabled: false },
} as const

/**
 * Keeps axe from serializing a selector and the source HTML for every node that
 * passes. Only `violations` carries nodes, which is all `toHaveNoViolations`
 * reads, and a passing sweep is where the whole corpus sits.
 */
const RESULT_TYPES: ['violations'] = ['violations']

/**
 * Runs each scan in `act`. A scan takes time, and a timer of the component can
 * fall due before the scan ends (for example, the debounce of the grid status).
 * In `act`, React keeps the update that the timer causes until the scan ends,
 * so the scan reads one stable tree and React logs no `act` warning.
 */
function inAct(run: JestAxe): JestAxe {
	return (html, options) => act(() => run(html, options))
}

/**
 * axe-core runner for the jsdom test environment.
 *
 * jsdom has no layout or rendering engine. `color-contrast` (WCAG 1.4.3 /
 * 1.4.11) and `target-size` (2.5.5) require real-browser geometry and are
 * disabled here. Structural rules (roles, names, ARIA validity, label
 * association, list and landmark structure) remain enabled.
 *
 * Pair with the `toHaveNoViolations` matcher (registered above):
 *
 *     expect(await axe(container)).toHaveNoViolations()
 */
export const axe = inAct(
	configureAxe({
		resultTypes: RESULT_TYPES,
		rules: {
			...GEOMETRY_BLIND,
			// `region` fires on every isolated component render (no enclosing landmark).
			// Re-enabled in the page-scoped `axePage` runner below.
			region: { enabled: false },
		},
	}),
)

/**
 * Page/layout-scoped runner. Enables `region` and the landmark rules
 * (`landmark-one-main`, `landmark-unique`, …) for asserting that a full layout
 * composes a correct landmark structure. Run against `document.body`, not an
 * isolated container. Contrast and target-size remain disabled (require a real
 * browser).
 */
export const axePage = inAct(configureAxe({ resultTypes: RESULT_TYPES, rules: GEOMETRY_BLIND }))
