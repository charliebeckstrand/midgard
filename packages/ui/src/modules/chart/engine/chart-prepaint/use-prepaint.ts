import { useState } from 'react'

/**
 * Holds the prepaint of a chart for the mount: what `build` gives on the first
 * render, until the box has a width, and `null` from then on.
 *
 * The server render and the hydration render each build it from the same
 * props, so the markup agrees. A render before the measure, such as the render
 * of a legend toggle, builds nothing again, so the step search runs once. A box
 * that later goes back to no width, such as a hidden panel, does not build it
 * again.
 *
 * @param width - The measured width of the box, or 0 before the measure.
 * @param build - The prepaint, or `null` where the mount takes none.
 * @internal
 */
export function usePrepaint<Prepaint>(
	width: number,
	build: () => Prepaint | null,
): Prepaint | null {
	const [prepaint, setPrepaint] = useState(build)

	if (prepaint !== null && width > 0) setPrepaint(null)

	return width > 0 ? null : prepaint
}
