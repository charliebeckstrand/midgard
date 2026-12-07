import { vi } from 'vitest'

/**
 * `motion` mock applied globally via `setup/module-mocks.ts`.
 *
 * Wraps only the imperative `animate` and `animateValue` in spies that call
 * through to the real implementation; everything else passes through untouched.
 * Call-through keeps Odometer's RAF tween genuine. A suite stubs the return via
 * `vi.mocked(animate)` or `vi.mocked(animateValue)` to observe an animation
 * without running it. `animateValue` runs the number animations of
 * `animateNumber` (`primitives/motion/animate-number.ts`).
 *
 * Global, not per-file (see setup/module-mocks.ts): a per-file
 * `vi.mock('motion')` would reach whichever files `sequence.shuffle` schedules
 * after it, intermittently leaving `animate` un-wrapped.
 */
const actual = await vi.importActual<typeof import('motion')>('motion')

// Annotated, not inferred, so the default-export type names the `motion` module
// instead of inlining its private internals (TS4082/TS4094).
const mockedMotion: typeof import('motion') = {
	...actual,
	animate: vi.fn(actual.animate) as unknown as typeof actual.animate,
	animateValue: vi.fn(actual.animateValue) as unknown as typeof actual.animateValue,
}

export default mockedMotion
