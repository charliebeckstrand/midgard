'use client'

import { useAnimate } from 'motion/react'
import { useCallback } from 'react'
import { k } from '../../recipes/kata/mark'
import { useMarkMotionReader, useMarkSpeed } from './context'

/**
 * Wires the press feedback of the host of a mark.
 *
 * @returns A `ref` for the {@link Mark}, and `tapHandlers` (pointer down, up,
 * and leave) for the host. A press dips the mark to `0.99` scale and releases
 * it back to `1` on the spring of the travel (`k.travel`). A mark that travels
 * takes no dip, because the travel writes its transform. The mark dips only
 * with the `'default'` motion ({@link useMarkMotionReader}): not under reduced
 * motion, in a `MarkScope` with `animate` off, or with the Mark motion setting
 * `'reduced'` or `'none'`. The dip plays at the speed of `MarkSpeedContext`.
 * @see {@link Mark}
 *
 * @internal
 */
export function useMarkPress() {
	const [scope, animate] = useAnimate<HTMLSpanElement>()

	const motion = useMarkMotionReader()

	const speed = useMarkSpeed()

	const press = useCallback(
		(scale: number) => {
			const marker = scope.current

			if (!marker || marker.dataset.traveling !== undefined || motion() !== 'default') return

			animate(marker, { scale }, k.travel).speed = speed
		},
		[animate, motion, scope, speed],
	)

	const onPointerDown = useCallback(() => press(0.99), [press])

	const onPointerUp = useCallback(() => press(1), [press])

	return {
		ref: scope,
		tapHandlers: { onPointerDown, onPointerUp, onPointerLeave: onPointerUp },
	}
}
