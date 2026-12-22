'use client'

import type { RefObject } from 'react'
import { useRef } from 'react'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { useSliderPress } from '../use-slider-press'
import { crossesOtherThumb, snapValue } from './range-utilities'
import type { OverlapMode, ThumbButtonRefs, ThumbIndex } from './types'
import { useRangeUpdate } from './use-range-update'

type ThumbRef = { current: ThumbIndex | null }

/**
 * Resolves which thumb a move drives. Stacked thumbs defer until the first move
 * reveals direction. `ratio` is the position of the pointer along the track, so
 * a larger value is nearer the end of the track in each direction.
 *
 * @returns The thumb now being dragged, or null to keep waiting (no movement
 * yet, or pinned at a boundary).
 * @internal
 */
function resolveDraggingThumb(
	ratio: number,
	draggingRef: ThumbRef,
	pendingStackedRef: { current: number | null },
	bounds: { stacked: number; min: number; max: number },
): ThumbIndex | null {
	if (draggingRef.current !== null) return draggingRef.current

	if (pendingStackedRef.current === null) return null

	const dx = ratio - pendingStackedRef.current

	if (dx === 0) return null

	// At the min/max boundary the matching thumb has nowhere to go; keep
	// waiting for a direction reversal.
	if (dx < 0 && bounds.stacked <= bounds.min) return null

	if (dx > 0 && bounds.stacked >= bounds.max) return null

	const thumb: ThumbIndex = dx < 0 ? 0 : 1

	draggingRef.current = thumb

	pendingStackedRef.current = null

	return thumb
}

/**
 * Moves DOM focus to a thumb button.
 *
 * @remarks
 * `preventScroll` stops a scroll into view. A scroll moves the track rectangle
 * below the captured pointer, and the next move makes the value jump.
 * Each call comes from a pointer, so `focusFromInput` gives the focus without
 * a ring.
 * @internal
 */
function focusThumb(thumbRefs: ThumbButtonRefs, thumb: ThumbIndex): void {
	focusFromInput(thumbRefs[thumb].current, { preventScroll: true })
}

/**
 * Pointer control for a range slider's two thumbs, on the shared press of
 * {@link useSliderPress}. A grab takes the closest thumb, or on a stack defers
 * to the first move's direction. A drag writes the snapped value. The track
 * mirrors in a right-to-left layout, so the value grows from right to left
 * there.
 *
 * @returns The pointer handlers and the `ref` of the root.
 * @remarks
 * A primary press focuses the button of the thumb it resolves, so the press
 * also sets the keyboard focus (WAI-ARIA slider). A drag that crosses the
 * other thumb in `swap` mode moves the focus with the value to its new slot.
 * `onDragStart` and `onDragEnd` bracket the gesture on the thumb that the
 * press grabbed.
 */
export function useRangePointer(options: {
	min: number
	max: number
	step: number
	disabled: boolean
	/** A read-only press focuses the nearest thumb and starts no drag. */
	readOnly?: boolean
	current: [number, number]
	trackRef: RefObject<HTMLDivElement | null>
	setRange: (fn: (prev: [number, number] | undefined) => [number, number] | undefined) => void
	overlap: OverlapMode
	thumbRefs: ThumbButtonRefs
	onDragStart?: (thumb: ThumbIndex) => void
	onDragEnd?: (thumb: ThumbIndex) => void
}) {
	const {
		min,
		max,
		step,
		disabled,
		readOnly = false,
		current,
		trackRef,
		setRange,
		overlap,
		thumbRefs,
		onDragStart,
		onDragEnd,
	} = options

	const update = useRangeUpdate({ min, max, step, setRange, overlap })

	const draggingRef = useRef<ThumbIndex | null>(null)
	// Stores the track position of a press on stacked thumbs until the first
	// move reveals direction, then resolves which thumb to drag.
	const pendingStackedRef = useRef<number | null>(null)

	// The thumb that the press grabbed. It holds for the whole gesture, so the
	// bracket pairs. `draggingRef` follows a swap to the other slot; this ref
	// does not.
	const gestureThumbRef = useRef<ThumbIndex | null>(null)

	const valueAt = (ratio: number) => min + ratio * (max - min)

	const closestThumb = (raw: number): ThumbIndex => {
		const startDistance = Math.abs(raw - current[0])

		const endDistance = Math.abs(raw - current[1])

		// Prefers the higher thumb when equidistant.
		return startDistance < endDistance ? 0 : 1
	}

	// One entry point for each route that grabs a thumb. Every grab reports
	// once, and the end always has a start to pair with.
	const beginDrag = (thumb: ThumbIndex) => {
		draggingRef.current = thumb
		gestureThumbRef.current = thumb

		onDragStart?.(thumb)
	}

	/**
	 * Grabs the thumb nearest to `ratio`, focuses it, and moves it there when
	 * `jump` is set. On a stack, the press grabs the thumb on its side, or
	 * defers to the direction of the first move.
	 */
	const onGrab = (ratio: number, jump: boolean) => {
		const raw = valueAt(ratio)

		const grabThumb = (thumb: ThumbIndex) => {
			beginDrag(thumb)
			focusThumb(thumbRefs, thumb)

			if (jump) update(thumb, raw)
		}

		if (current[0] === current[1]) {
			const snapped = snapValue(raw, min, max, step)

			// Pointer off the stack: pick the thumb on that side and jump it.
			if (snapped !== current[0]) {
				grabThumb(snapped < current[0] ? 0 : 1)

				return
			}

			// Pointer on the stack: defer until the first move shows direction.
			// Thumb 1 matches `closestThumb`'s equidistant tie-break, and keeps
			// a press with no move keyboard-operable.
			pendingStackedRef.current = ratio
			focusThumb(thumbRefs, 1)

			return
		}

		grabThumb(closestThumb(raw))
	}

	const onDrag = (ratio: number) => {
		const wasPending = pendingStackedRef.current !== null

		const dragging = resolveDraggingThumb(ratio, draggingRef, pendingStackedRef, {
			stacked: current[0],
			min,
			max,
		})

		if (dragging === null) return

		// The stacked press focused thumb 1 and deferred the drag; the focus
		// follows the thumb the first move resolves. The bracket follows it
		// too, because this move is where the grab becomes real.
		if (wasPending) {
			focusThumb(thumbRefs, dragging)

			// `resolveDraggingThumb` already set `draggingRef`, so `beginDrag`'s
			// write of it is a no-op here. The no-op keeps one entry point.
			beginDrag(dragging)
		}

		const raw = valueAt(ratio)

		// `useRangeUpdate` re-sorts a swap, so the drag follows the value to the
		// other slot. The focus follows it too, so an arrow key then drives the
		// thumb that the pointer dragged.
		if (
			overlap === 'swap' &&
			crossesOtherThumb(dragging, snapValue(raw, min, max, step), current)
		) {
			const other: ThumbIndex = dragging === 0 ? 1 : 0

			draggingRef.current = other

			focusThumb(thumbRefs, other)
		}

		// Passes the index active when this move began.
		update(dragging, raw)
	}

	// A read-only press sets the keyboard focus on the nearest thumb, as on a
	// live slider.
	const onFocus = (ratio: number) => focusThumb(thumbRefs, closestThumb(valueAt(ratio)))

	const onEnd = () => {
		const grabbed = gestureThumbRef.current

		draggingRef.current = null
		pendingStackedRef.current = null
		gestureThumbRef.current = null

		// A press on the stack that did not move grabbed no thumb, so it closes no
		// bracket. Every other route latched a thumb and owes one end.
		if (grabbed !== null) onDragEnd?.(grabbed)
	}

	return useSliderPress({ disabled, readOnly, trackRef, onGrab, onDrag, onFocus, onEnd })
}
