'use client'

import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'

/**
 * Gives `value` one frame after the commit that changes it: when the browser has
 * painted the frame of that commit. Use it to start an animation that must not
 * run during the work of that frame.
 *
 * A frame runs its callbacks before it paints. The first callback is thus in the
 * frame of the commit, and the second one is after its paint. The hook renders in
 * the second callback, so the animation starts in that frame. A value that
 * changes back before that gives no render.
 *
 * @param value - The value to follow.
 * @param initial - The value until the first paint.
 * @internal
 */
export function usePainted(value: boolean, initial: boolean | null): boolean | null {
	const [painted, setPainted] = useState(initial)

	useLayoutEffect(() => {
		if (painted === value) return

		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => {
				flushSync(() => setPainted(value))
			})
		})

		return () => cancelAnimationFrame(frame)
	}, [value, painted])

	return painted
}
