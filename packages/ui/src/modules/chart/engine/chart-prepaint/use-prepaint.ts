import { useState } from 'react'

/**
 * Whether a chart draws its prepaint on this render. The mount takes a
 * prepaint where `prepaints` holds on its first render. The prepaint then
 * shows until the box has a width, and the first width ends it for the mount.
 * A box that later goes back to no width, such as a hidden panel, does not
 * draw the prepaint again.
 *
 * @param width - The measured width of the box, or 0 before the measure.
 * @param prepaints - Whether the mount takes a prepaint. Only the first render
 * reads it.
 * @internal
 */
export function usePrepaint(width: number, prepaints: boolean): boolean {
	const [held, setHeld] = useState(prepaints)

	if (held && width > 0) setHeld(false)

	return held && width === 0
}
