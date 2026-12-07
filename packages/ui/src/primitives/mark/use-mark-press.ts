'use client'

import type { AnimationPlaybackControls } from 'motion'
import { useCallback, useEffect, useRef } from 'react'
import { k } from '../../recipes/kata/mark'
import { animateNumber } from '../../utilities/animate-number'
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
 * It writes the `scale` property, not `transform`, because the travel owns the
 * `transform` of the mark. A new press starts from the scale that the last one
 * left, and the scale goes back to the CSS when the mark rests at `1`.
 * @see {@link Mark}
 *
 * @internal
 */
export function useMarkPress() {
	const ref = useRef<HTMLSpanElement>(null)

	const dip = useRef<AnimationPlaybackControls | null>(null)

	const motion = useMarkMotionReader()

	const speed = useMarkSpeed()

	const press = useCallback(
		(scale: number) => {
			const marker = ref.current

			if (!marker || marker.dataset.traveling !== undefined || motion() !== 'default') return

			dip.current?.stop()

			const from = Number.parseFloat(marker.style.scale) || 1

			const controls = animateNumber(from, scale, {
				...k.travel,
				onUpdate: (value) => {
					marker.style.scale = String(value)
				},
				onComplete: () => {
					if (scale === 1) marker.style.removeProperty('scale')
				},
			})

			controls.speed = speed

			dip.current = controls
		},
		[motion, speed],
	)

	// A dip stops with the host, as the animations of `useAnimate` do.
	useEffect(() => () => dip.current?.stop(), [])

	const onPointerDown = useCallback(() => press(0.99), [press])

	const onPointerUp = useCallback(() => press(1), [press])

	return {
		ref,
		tapHandlers: { onPointerDown, onPointerUp, onPointerLeave: onPointerUp },
	}
}
