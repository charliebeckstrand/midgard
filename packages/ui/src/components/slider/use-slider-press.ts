'use client'

import type { PointerEvent, RefObject } from 'react'
import { useRef } from 'react'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { clamp } from '../../utilities/clamp'

/**
 * The position of `clientX` along a track, from 0 at the inline start to 1 at
 * the inline end. A thumb that stays inside the track has its center at half
 * its width from each end, so the run of its center is the track less that
 * width. A thumb that centers on its value overhangs the track, and its `inset`
 * is 0.
 *
 * @internal
 */
export function trackRatio(clientX: number, rect: DOMRect, rtl: boolean, inset = 0): number {
	// In a right-to-left layout the track starts at its right edge.
	const offset = rtl ? rect.right - clientX : clientX - rect.left

	const run = rect.width - 2 * inset

	if (run <= 0) return 0

	return clamp((offset - inset) / run, 0, 1)
}

/**
 * What a slider does with a press on its track. Each call gets the position of
 * the pointer along the track, as {@link trackRatio} gives it.
 *
 * @internal
 */
export type SliderPressActions = {
	/**
	 * The press takes a thumb. A mouse press and the tap of a finger or a pen
	 * take it at the point where they landed, and `jump` moves the value there.
	 * The drag of a finger or a pen takes it at the point where it landed, with
	 * no `jump`, and its first move then reaches `onDrag`.
	 */
	onGrab: (ratio: number, jump: boolean) => void
	/** A move of a press that took a thumb. */
	onDrag: (ratio: number) => void
	/** A press of a read-only slider. It sets no value, and the press then ends. */
	onFocus: (ratio: number) => void
	/** The end of each press, also of a press that took no thumb. */
	onEnd: () => void
}

/**
 * The press of a pointer on the track of a slider: the press of a one-axis
 * drag ({@link useTouchAxis}) along the inline axis, mapped onto the
 * track. The root of the slider takes `hannou.drag.horizontal`, so a vertical
 * swipe scrolls the page and sets no value. The track mirrors in a
 * right-to-left layout, so the position grows from right to left there.
 *
 * @param options.trackRef - The track that the pointer maps onto.
 * @param options.thumbRef - The thumb of a slider whose thumb stays inside the
 *   track. Without it, the thumb centers on its value. A press on this thumb
 *   takes it where it landed, as a native thumb does: the value does not jump,
 *   and the drag keeps the point of the thumb under the pointer.
 * @returns The pointer handlers and the `ref` of the root of the slider.
 * @internal
 */
export function useSliderPress(
	options: SliderPressActions & {
		disabled: boolean
		readOnly: boolean
		trackRef: RefObject<HTMLElement | null>
		thumbRef?: RefObject<HTMLElement | null>
	},
) {
	const { disabled, readOnly, trackRef, thumbRef, onGrab, onDrag, onFocus, onEnd } = options

	// Whether the track lays out right to left. The press reads it, and it holds
	// for the whole gesture.
	const rtlRef = useRef(false)

	// The distance from the center of the thumb to the point where the press
	// took it, or 0 for a press on the track.
	const grabRef = useRef(0)

	const ratioAt = ({ x }: AxisPoint) => {
		const track = trackRef.current

		if (!track) return 0

		const inset = (thumbRef?.current?.offsetWidth ?? 0) / 2

		return trackRatio(x - grabRef.current, track.getBoundingClientRect(), rtlRef.current, inset)
	}

	/** The distance from the center of the thumb to `point`, or 0 when `point` is off the thumb. */
	const thumbGrab = ({ x, y }: AxisPoint) => {
		const box = thumbRef?.current?.getBoundingClientRect()

		if (!box || x < box.left || x > box.right || y < box.top || y > box.bottom) return 0

		return x - (box.left + box.width / 2)
	}

	const press = useTouchAxis({
		orientation: 'horizontal',
		disabled,
		cursor: 'pointer',
		onStart: (point, start) => {
			grabRef.current = thumbGrab(point)

			// A read-only press sets the keyboard focus, as on a live slider, and
			// then ends.
			if (readOnly) {
				onFocus(ratioAt(point))

				return false
			}

			onGrab(ratioAt(point), start !== 'drag')

			return true
		},
		onMove: (point) => onDrag(ratioAt(point)),
		onEnd,
	})

	const onPointerDown = (event: PointerEvent<HTMLElement>) => {
		rtlRef.current = isRtl(event.currentTarget)

		press.onPointerDown(event)
	}

	return { ...press, onPointerDown }
}
