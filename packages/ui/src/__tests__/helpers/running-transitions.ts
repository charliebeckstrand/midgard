import { act } from '@testing-library/react'
import { onTestFinished } from 'vitest'
import { deferred } from './deferred'

/** The control of {@link stubRunningTransitions}. */
export type RunningTransitions = {
	/** Lands each transition, and lets the updates that wait for it commit. */
	land: () => Promise<void>
}

/**
 * Gives each element a running CSS transition of `property` until the case
 * lands it.
 *
 * @remarks
 * jsdom runs no transitions and has no `getAnimations`, so a hook that waits
 * for a transition to land does not wait there. This stub puts a
 * `getAnimations` on each element. Until {@link RunningTransitions.land}, it
 * gives one transition of `property`, whose `finished` is pending. After the
 * land, it gives none. The stub goes when the case ends.
 *
 * @param property - The CSS property of the transition, for example `fill`.
 * @returns The control that lands the transition.
 */
export function stubRunningTransitions(property: string): RunningTransitions {
	const finished = deferred<Animation>()

	let running = true

	const transition = { transitionProperty: property, finished: finished.promise }

	Object.defineProperty(Element.prototype, 'getAnimations', {
		configurable: true,
		writable: true,
		value: () => (running ? [transition] : []),
	})

	onTestFinished(() => {
		Reflect.deleteProperty(Element.prototype, 'getAnimations')
	})

	return {
		land: async () => {
			running = false

			await act(async () => {
				finished.resolve(transition as unknown as Animation)
			})
		},
	}
}
