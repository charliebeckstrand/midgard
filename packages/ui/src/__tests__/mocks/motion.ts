import type { AnimationPlaybackControls } from 'motion'
import { vi } from 'vitest'

/**
 * `motion` mock applied globally via `setup/module-mocks.ts`.
 *
 * Wraps only the imperative `animate` and `animateValue` in spies that call
 * through to the real implementation; everything else passes through untouched.
 * Call-through keeps Odometer's RAF tween genuine. A suite stubs the return via
 * `vi.mocked(animate)` or `vi.mocked(animateValue)` to observe an animation
 * without running it. `animateValue` runs the number animations of
 * `animateNumber` (`utilities/animate-number.ts`).
 *
 * Global, not per-file (see setup/module-mocks.ts): a per-file
 * `vi.mock('motion')` would reach whichever files `sequence.shuffle` schedules
 * after it, intermittently leaving `animate` un-wrapped.
 */
const actual = await vi.importActual<typeof import('motion')>('motion')

/** Each animation that the spies started since the last {@link completeAnimations}. */
const started = new Set<AnimationPlaybackControls>()

/** Keeps `animation` for {@link completeAnimations}, and gives it back. */
function track<T extends AnimationPlaybackControls>(animation: T): T {
	started.add(animation)

	return animation
}

/**
 * Takes each animation that the spies started, and that still runs or is
 * paused, to its end. The jsdom setup calls this after the unmount of each case
 * (`setup/index.ts`).
 *
 * An animation does not stop when its element unmounts. It runs on the frames
 * of jsdom, which jsdom schedules on the global timers, and it reads the real
 * time. When a later case fakes the timers, each frame of the animation is a
 * fake timer, and the real time does not move between two of them. The run of
 * the timers that are left then never ends, and jsdom runs no frame again on
 * the shared window. A completed animation ends in its next frame, on either
 * clock.
 */
export function completeAnimations(): void {
	for (const animation of started) {
		if (animation.state === 'running' || animation.state === 'paused') animation.complete()
	}

	started.clear()
}

// Annotated, not inferred, so the default-export type names the `motion` module
// instead of inlining its private internals (TS4082/TS4094).
const mockedMotion: typeof import('motion') = {
	...actual,
	animate: vi.fn((...args: Parameters<typeof actual.animate>) =>
		track(actual.animate(...args)),
	) as unknown as typeof actual.animate,
	animateValue: vi.fn((...args: Parameters<typeof actual.animateValue>) =>
		track(actual.animateValue(...args)),
	) as unknown as typeof actual.animateValue,
}

export default mockedMotion
