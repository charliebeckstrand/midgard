/**
 * Calls `land` when each transition of `property` that runs in the subtree of
 * `layer` has landed. A cancel lands a transition too, so a transition that a
 * later change replaces does not hold the call.
 *
 * @remarks
 * Read it after the commit that changes the property, so that each transition
 * of the change runs. `getAnimations` computes the styles first, so the
 * transitions of the commit are in the list, also each one that waits out a
 * `transition-delay`. A transition that starts after the read does not hold the
 * call.
 *
 * When no transition runs, the call is at once, in the same task. This is so
 * for a reduced-motion reader, whose `motion-reduce` style removes the
 * transition, for a layer that is not mounted, and in jsdom, which has no
 * `getAnimations`.
 *
 * @param layer - The root of the subtree, or `null` for no layer.
 * @param property - The CSS property of the transitions, for example `fill`. A
 * list gives more than one property, for example the two physical sides of a
 * logical margin.
 * @param land - Called one time, when the transitions have landed.
 * @returns A function that cancels the call. An effect returns it as its cleanup.
 */
export function whenLanded(
	layer: Element | null,
	property: string | readonly string[],
	land: () => void,
): () => void {
	const properties: readonly string[] = typeof property === 'string' ? [property] : property

	const running = (layer?.getAnimations?.({ subtree: true }) ?? []).filter(
		(animation) =>
			'transitionProperty' in animation &&
			properties.some((name) => name === animation.transitionProperty),
	)

	if (running.length === 0) {
		land()

		return () => {}
	}

	let live = true

	void Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
		if (live) land()
	})

	return () => {
		live = false
	}
}
