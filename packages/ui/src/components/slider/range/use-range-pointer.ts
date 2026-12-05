'use client'

import { type PointerEvent, type RefObject, useCallback, useRef, useState } from 'react'
import { isRtl } from '../../../hooks/a11y/logical-arrow'
import { useDragCursorHold } from '../../../hooks/use-drag-cursor'
import { useStableEvent } from '../../../hooks/use-stable-event'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { axisIntent } from '../../../primitives/touch/touch-axis-intent'
import { clamp } from '../../../utilities/clamp'
import { holdTextSelection } from '../../../utilities/hold-text-selection'
import { createPressOwner } from '../../../utilities/primary-press'
import { crossesOtherThumb, snapValue } from './range-utilities'
import type { OverlapMode, ThumbButtonRefs, ThumbIndex } from './types'
import { useRangeUpdate } from './use-range-update'

type ThumbRef = { current: ThumbIndex | null }

/**
 * Resolves which thumb a move drives. Stacked thumbs defer until the first move
 * reveals direction. `inline` is the pointer position on the inline axis, so a
 * larger value is nearer the end of the track in each direction.
 *
 * @returns The thumb now being dragged, or null to keep waiting (no movement
 * yet, or pinned at a boundary).
 * @internal
 */
function resolveDraggingThumb(
	inline: number,
	draggingRef: ThumbRef,
	pendingStackedRef: { current: number | null },
	bounds: { stacked: number; min: number; max: number },
): ThumbIndex | null {
	if (draggingRef.current !== null) return draggingRef.current

	if (pendingStackedRef.current === null) return null

	const dx = inline - pendingStackedRef.current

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
 * Pointer control for a range slider's two thumbs. A grab takes the closest
 * thumb, or on a stack defers to the first move's direction. A drag writes the
 * snapped value, and capture-end resets the drag. The track mirrors in a
 * right-to-left layout, so the value grows from right to left there.
 *
 * A mouse press grabs at once. A press of a finger or a pen grabs only when it
 * has an intent from `axisIntent`. The root takes the touch rule of
 * `hannou.drag.horizontal`, so the browser gives a swipe along the block axis
 * to the page. A press that moves more along the track, past the slop of a
 * tap, grabs the thumb nearest to where it landed, and the thumb then follows
 * it. A press that moves more along the block axis is a scroll, and sets
 * nothing. A press that stays inside the slop is a tap, and its release grabs
 * the thumb nearest to the release. Thus a swipe that scrolls the page does
 * not move a thumb on the touch-down.
 *
 * @returns Pointer handlers to spread on the track.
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
	setRange: (fn: (prev: [number, number] | undefined) => [number, number]) => void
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
	// Stores the inline position of pointerdown on stacked thumbs until the
	// first move reveals direction, then resolves which thumb to drag.
	const pendingStackedRef = useRef<number | null>(null)

	// Where a press of a finger or a pen landed, until the press has an intent.
	const touchRef = useRef<{ x: number; y: number } | null>(null)

	// Whether the track lays out right to left. The press reads it, and it holds
	// for the whole gesture.
	const rtlRef = useRef(false)

	// The thumb that the press grabbed. It holds for the whole gesture, so the
	// bracket pairs. `draggingRef` follows a swap to the other slot; this ref
	// does not.
	const gestureThumbRef = useRef<ThumbIndex | null>(null)

	// The pointer that drives the drag. A palm that lands mid-drag grabs no thumb.
	const [press] = useState(createPressOwner)

	// The track keeps its cursor on the page while the press holds, off the track too.
	const cursorHold = useDragCursorHold('pointer')

	// The handlers below run from pointer events, not from render. A new
	// callback must not re-arm a gesture that is already in flight.
	const reportDragStart = useStableEvent((thumb: ThumbIndex) => onDragStart?.(thumb))

	const reportDragEnd = useStableEvent((thumb: ThumbIndex) => onDragEnd?.(thumb))

	// One entry point for each route that grabs a thumb. Every grab reports
	// once, and `endDrag` always has a start to pair with.
	const beginDrag = useCallback(
		(thumb: ThumbIndex) => {
			draggingRef.current = thumb
			gestureThumbRef.current = thumb

			reportDragStart(thumb)
		},
		[reportDragStart],
	)

	// The pointer position on the inline axis: `clientX`, negated in a
	// right-to-left layout. A larger value is nearer the end of the track.
	const inlinePosition = useCallback((clientX: number) => (rtlRef.current ? -clientX : clientX), [])

	const valueFromPointer = useCallback(
		(clientX: number) => {
			const track = trackRef.current

			if (!track) return min

			const rect = track.getBoundingClientRect()

			// In a right-to-left layout the track starts at its right edge.
			const offset = rtlRef.current ? rect.right - clientX : clientX - rect.left

			const ratio = clamp(offset / rect.width, 0, 1)

			return min + ratio * (max - min)
		},
		[min, max, trackRef],
	)

	const closestThumb = useCallback(
		(raw: number): ThumbIndex => {
			const startDistance = Math.abs(raw - current[0])

			const endDistance = Math.abs(raw - current[1])

			// Prefers the higher thumb when equidistant.
			return startDistance < endDistance ? 0 : 1
		},
		[current],
	)

	/**
	 * Grabs the thumb nearest to `clientX`, focuses it, and moves it there when
	 * `jump` is set. On a stack, the press grabs the thumb on its side, or
	 * defers to the direction of the first move. A read-only press only focuses
	 * the nearest thumb, and ends.
	 */
	const grab = useCallback(
		(clientX: number, jump: boolean) => {
			const raw = valueFromPointer(clientX)

			// A read-only press sets the keyboard focus, as on a live slider, and
			// then ends, so no move or lift reaches the drag.
			if (readOnly) {
				press.release()

				focusThumb(thumbRefs, closestThumb(raw))

				return
			}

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
				pendingStackedRef.current = inlinePosition(clientX)
				focusThumb(thumbRefs, 1)

				return
			}

			grabThumb(closestThumb(raw))
		},
		[
			readOnly,
			press,
			closestThumb,
			update,
			valueFromPointer,
			current,
			min,
			max,
			step,
			thumbRefs,
			beginDrag,
			inlinePosition,
		],
	)

	const onPointerDown = useCallback(
		(event: PointerEvent) => {
			// A context-menu press, a macOS Ctrl-click included, writes no value.
			// A second finger, or a pointer of another type mid-drag, grabs no thumb.
			if (disabled || !press.claim(event)) return

			holdTextSelection(event)

			event.preventDefault()

			rtlRef.current = isRtl(event.currentTarget)

			// A finger or a pen waits for the intent of the press. The capture
			// sends its moves and its release to the root, also off the track.
			if (event.pointerType === 'touch' || event.pointerType === 'pen') {
				touchRef.current = { x: event.clientX, y: event.clientY }

				event.currentTarget.setPointerCapture(event.pointerId)

				return
			}

			// A read-only press captures no pointer.
			if (!readOnly) {
				event.currentTarget.setPointerCapture(event.pointerId)

				cursorHold.start()
			}

			grab(event.clientX, true)
		},
		[disabled, readOnly, press, grab, cursorHold],
	)

	const endDrag = useCallback(
		(event: PointerEvent) => {
			// The release of another pointer does not end the drag.
			if (!press.owns(event)) return

			press.release()

			const grabbed = gestureThumbRef.current

			draggingRef.current = null
			pendingStackedRef.current = null
			touchRef.current = null
			gestureThumbRef.current = null

			cursorHold.end()

			// A press on the stack that did not move grabbed no thumb, so it closes no
			// bracket. Every other route latched a thumb and owes one end.
			if (grabbed !== null) reportDragEnd(grabbed)
		},
		[press, reportDragEnd, cursorHold],
	)

	/**
	 * Reads the intent of a press of a finger or a pen that waits for one.
	 * A drag grabs the thumb nearest to where the press landed, and the move
	 * then takes it to the pointer. A pan, the scroll of the page, ends the
	 * press. A slider that turns disabled during a press ends the press too.
	 *
	 * @returns Whether the move drives a thumb: a mouse press, or a press of a finger or a pen that drags.
	 */
	const startTouchDrag = useCallback(
		(event: PointerEvent) => {
			if (disabled) {
				endDrag(event)

				return false
			}

			const origin = touchRef.current

			if (origin === null) return true

			const intent = axisIntent(origin, { x: event.clientX, y: event.clientY }, 'horizontal')

			if (intent === 'press') return false

			touchRef.current = null

			if (intent === 'pan') {
				endDrag(event)

				return false
			}

			grab(origin.x, false)

			if (readOnly) return false

			cursorHold.start()

			return true
		},
		[disabled, grab, endDrag, readOnly, cursorHold],
	)

	const onPointerMove = useCallback(
		(event: PointerEvent) => {
			if (!press.owns(event)) return

			if (!startTouchDrag(event)) return

			const wasPending = pendingStackedRef.current !== null

			const dragging = resolveDraggingThumb(
				inlinePosition(event.clientX),
				draggingRef,
				pendingStackedRef,
				{
					stacked: current[0],
					min,
					max,
				},
			)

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

			const raw = valueFromPointer(event.clientX)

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
		},
		[
			press,
			startTouchDrag,
			update,
			valueFromPointer,
			inlinePosition,
			current,
			min,
			max,
			step,
			overlap,
			thumbRefs,
			beginDrag,
		],
	)

	// The release of a tap of a finger or a pen grabs the thumb nearest to it,
	// and the press then ends.
	const onPointerUp = useCallback(
		(event: PointerEvent) => {
			if (press.owns(event) && touchRef.current !== null && !disabled) {
				touchRef.current = null

				grab(event.clientX, true)
			}

			endDrag(event)
		},
		[press, disabled, grab, endDrag],
	)

	// `lostpointercapture` fires on every capture end: normal release,
	// `pointercancel` (browser-claimed gesture), or node removal. It is the
	// authoritative reset. A touch starts with an
	// implicit capture on the element under the finger, and the press moves it
	// to the root. The loss of that capture bubbles to the root, and it does not
	// end the press.
	const onLostPointerCapture = useCallback(
		(event: PointerEvent) => {
			if (event.target === event.currentTarget) endDrag(event)
		},
		[endDrag],
	)

	return {
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onPointerCancel: endDrag,
		onLostPointerCapture,
	}
}
