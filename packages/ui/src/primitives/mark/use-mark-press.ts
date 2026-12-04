'use client'

import { useAnimate } from 'motion/react'
import { useCallback } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { k } from '../../recipes/kata/mark'
import { useMarkAnimate } from './context'

/**
 * Wires the press feedback of the host of a mark.
 *
 * @returns A `ref` for the {@link Mark}, and `tapHandlers` (pointer down, up,
 * and leave) for the host. A press dips the mark to `0.99` scale and releases
 * it back to `1` on the trailing spring of the travel. A mark that travels
 * takes no dip, because the travel writes its transform. Under reduced motion,
 * in a {@link MarkScope} with `animate` off, or under an `AppearanceProvider`
 * with `markMotion` off, the mark takes no dip.
 * @see {@link Mark}
 *
 * @internal
 */
export function useMarkPress() {
	const [scope, animate] = useAnimate<HTMLSpanElement>()

	const reduce = usePrefersReducedMotionReader()

	const moves = useMarkAnimate()

	const press = useCallback(
		(scale: number) => {
			const marker = scope.current

			if (!marker || !moves || marker.dataset.traveling !== undefined || reduce()) return

			animate(marker, { scale }, k.travel.trail)
		},
		[animate, moves, scope, reduce],
	)

	const onPointerDown = useCallback(() => press(0.99), [press])

	const onPointerUp = useCallback(() => press(1), [press])

	return {
		ref: scope,
		tapHandlers: { onPointerDown, onPointerUp, onPointerLeave: onPointerUp },
	}
}
