'use client'

import { type PointerEvent, type RefObject, useCallback, useRef, useState } from 'react'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { useStableEvent } from '../../hooks/use-stable-event'
import { axisIntent } from '../../primitives/touch/touch-axis-intent'
import { clamp } from '../../utilities/clamp'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'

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
	 * The press takes a thumb. A mouse press takes it at once, and `jump` moves
	 * the value to the pointer. A press of a finger or a pen takes it at its first
	 * move along the track, with the position where it landed and no `jump`. The
	 * same move then reaches `onDrag`. A tap takes it on the release, with `jump`.
	 */
	onGrab: (ratio: number, jump: boolean) => void
	/** A move of a press that took a thumb. */
	onDrag: (ratio: number) => void
	/** A press of a read-only slider. It sets no value, and the press then ends. */
	onFocus: (ratio: number) => void
	/** The end of each press that the hook owns, also of a press that took no thumb. */
	onEnd: () => void
}

/**
 * The press of a pointer on the track of a slider: the one touch rule of a
 * one-axis drag, for each slider.
 *
 * A mouse press takes a thumb at once. A press of a finger or a pen takes one
 * only when it has an intent from `axisIntent`. The root takes the touch rule
 * of `hannou.drag.horizontal`, so the browser gives a swipe along the block axis
 * to the page. A press that moves more along the track, past the slop of a tap,
 * is a drag. A press that moves more along the block axis is a scroll, and the
 * press ends with no value. A press that stays inside the slop is a tap, and
 * its release sets the value. Thus a swipe that scrolls the page does not move a
 * thumb on the touch-down.
 *
 * The press captures the pointer at the pointerdown, also a press that waits
 * for its intent. A pen has no implicit capture, so a press that leaves a thin
 * track still gets its release. A slider that turns disabled during a press
 * ends the press at the next move.
 *
 * @param options.trackRef - The track that the pointer maps onto.
 * @param options.thumbRef - The thumb of a slider whose thumb stays inside the
 *   track. Without it, the thumb centers on its value.
 * @returns Pointer handlers to spread on the root of the slider.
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
	const { disabled, readOnly, trackRef, thumbRef } = options

	// The handlers below run from pointer events, not from render. A new
	// callback must not re-arm a press that is already in flight.
	const onGrab = useStableEvent(options.onGrab)
	const onDrag = useStableEvent(options.onDrag)
	const onFocus = useStableEvent(options.onFocus)
	const onEnd = useStableEvent(options.onEnd)

	// The pointer that drives the press. A palm that lands mid-drag takes no thumb.
	const [press] = useState(createPressOwner)

	// Where a press of a finger or a pen landed, until the press has an intent.
	const touchRef = useRef<{ x: number; y: number } | null>(null)

	// Whether the track lays out right to left. The press reads it, and it holds
	// for the whole gesture.
	const rtlRef = useRef(false)

	// The root keeps its cursor on the page while the press holds, off the track too.
	const cursorHold = useDragCursorHold('pointer')

	const ratioAt = useCallback(
		(clientX: number) => {
			const track = trackRef.current

			if (!track) return 0

			const inset = (thumbRef?.current?.offsetWidth ?? 0) / 2

			return trackRatio(clientX, track.getBoundingClientRect(), rtlRef.current, inset)
		},
		[trackRef, thumbRef],
	)

	/** Takes a thumb at `clientX`. A read-only press only focuses, and ends. */
	const grab = useCallback(
		(clientX: number, jump: boolean) => {
			const ratio = ratioAt(clientX)

			// A read-only press sets the keyboard focus, as on a live slider, and
			// then ends, so no move or release reaches the drag.
			if (readOnly) {
				press.release()

				onFocus(ratio)

				return
			}

			onGrab(ratio, jump)
		},
		[ratioAt, readOnly, press, onFocus, onGrab],
	)

	const onPointerDown = useCallback(
		(event: PointerEvent) => {
			// A context-menu press, a macOS Ctrl-click included, writes no value.
			// A second finger, or a pointer of another type mid-drag, takes no thumb.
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

	const endPress = useCallback(
		(event: PointerEvent) => {
			// The release of another pointer does not end the press.
			if (!press.owns(event)) return

			press.release()

			touchRef.current = null

			cursorHold.end()

			onEnd()
		},
		[press, cursorHold, onEnd],
	)

	/**
	 * Reads the intent of a press of a finger or a pen that waits for one.
	 * A drag takes a thumb where the press landed. A pan, the scroll of the page,
	 * ends the press. A slider that turns disabled during a press ends the press
	 * too.
	 *
	 * @returns Whether the move drives a thumb: a mouse press, or a press of a finger or a pen that drags.
	 */
	const startTouchDrag = useCallback(
		(event: PointerEvent) => {
			if (disabled) {
				endPress(event)

				return false
			}

			const origin = touchRef.current

			if (origin === null) return true

			const intent = axisIntent(origin, { x: event.clientX, y: event.clientY }, 'horizontal')

			if (intent === 'press') return false

			touchRef.current = null

			if (intent === 'pan') {
				endPress(event)

				return false
			}

			grab(origin.x, false)

			if (readOnly) return false

			cursorHold.start()

			return true
		},
		[disabled, grab, endPress, readOnly, cursorHold],
	)

	const onPointerMove = useCallback(
		(event: PointerEvent) => {
			if (!press.owns(event) || !startTouchDrag(event)) return

			onDrag(ratioAt(event.clientX))
		},
		[press, startTouchDrag, onDrag, ratioAt],
	)

	// The release of a tap of a finger or a pen takes a thumb at the release,
	// and the press then ends.
	const onPointerUp = useCallback(
		(event: PointerEvent) => {
			if (press.owns(event) && touchRef.current !== null && !disabled) {
				touchRef.current = null

				grab(event.clientX, true)
			}

			endPress(event)
		},
		[press, disabled, grab, endPress],
	)

	// `lostpointercapture` fires on every capture end: normal release,
	// `pointercancel` (browser-claimed gesture), or node removal. It is the
	// authoritative reset. A touch starts with an implicit capture on the
	// element under the finger, and the press moves it to the root. The loss of
	// that capture bubbles to the root, and it does not end the press.
	const onLostPointerCapture = useCallback(
		(event: PointerEvent) => {
			if (event.target === event.currentTarget) endPress(event)
		},
		[endPress],
	)

	return {
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onPointerCancel: endPress,
		onLostPointerCapture,
	}
}
