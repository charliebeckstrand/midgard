'use client'

import type { PointerEvent, TouchEvent } from 'react'
import { useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { isPrimaryPress } from '../../utilities/primary-press'

/** Time, in ms, in which a touch press must lift to be a tap. @internal */
export const TOUCH_TAP_WINDOW = 300

/**
 * Travel, in CSS px, past which a touch press is a drag or a scroll. A tap and
 * a touch hold both end at it.
 *
 * @internal
 */
export const TOUCH_TAP_THRESHOLD = 10

/**
 * The time, in ms, from the lift of one tap to the lift of the next. Inside it,
 * the second tap continues the run of the first, as a double tap does.
 *
 * @internal
 */
export const TOUCH_MULTI_TAP_WINDOW = 400

/** Distance, in CSS px, between two taps of one run. @internal */
export const TOUCH_MULTI_TAP_DISTANCE = 40

/** The lift of a tap: where and when. @internal */
export type TouchTapLift = { x: number; y: number; at: number }

/**
 * Whether `next` continues the run of the tap `prev`, as a double tap does. It
 * does when it lifts in {@link TOUCH_MULTI_TAP_WINDOW} of `prev`, and in
 * {@link TOUCH_MULTI_TAP_DISTANCE} of its point. The taps of a map, a grid, and the
 * Lightbox join with this rule.
 *
 * @internal
 */
export function isTouchFollowOnTap(prev: TouchTapLift, next: TouchTapLift): boolean {
	return (
		next.at - prev.at <= TOUCH_MULTI_TAP_WINDOW &&
		Math.hypot(next.x - prev.x, next.y - prev.y) <= TOUCH_MULTI_TAP_DISTANCE
	)
}

/** The press handlers {@link useTouchTap} gives. Spread them next to the hover handlers. @internal */
export type TouchTap = {
	onPointerDown: (event: PointerEvent<Element>) => void
	onPointerMove: (event: PointerEvent<Element>) => void
	onPointerUp: (event: PointerEvent<Element>) => void
	onPointerCancel: () => void
	/**
	 * Cancels the click that the browser makes from a touch press. The tap
	 * already reported, and a hold does nothing. Without it, the browser
	 * can send that click to a control near the finger, such as a legend switch
	 * below the plot. See {@link useTouchTap}.
	 */
	onTouchEnd: (event: TouchEvent<Element>) => void
	/**
	 * Whether a click came from a touch press. The tap already reported it, so
	 * the click handler must ignore it. A click with a `detail` of 0 came from
	 * no pointer, such as a key press or `element.click()`, so it is never the
	 * click of a touch, even when the click of the last touch did not come.
	 */
	fromTouch: (event: { detail: number }) => boolean
}

/**
 * The press that can be a tap. It holds its pointer, the viewport point where it
 * landed, the time stamp of the press, and whether it is still a tap.
 */
type Press = { id: number; x: number; y: number; at: number; tap: boolean }

/** The last tap of a run: where and when it lifted, and its place in the run. */
type Tap = { x: number; y: number; at: number; count: number }

/**
 * Finds a tap in the pointer events of a touch, and reports it from the lift.
 *
 * A tap is a touch press that lifts before {@link TOUCH_TAP_WINDOW} and
 * travels less than {@link TOUCH_TAP_THRESHOLD}. A longer press is a hold, and a
 * press that travels is a drag or a scroll. A canceled press is a scroll that
 * the browser took. A press that a second finger joins is a pinch or a
 * two-finger gesture. None of these is a tap, and none of them does anything.
 * The hook follows only the finger of the primary press, so the moves and the
 * lift of another finger do not change the press.
 * The chart marks, the map, and the grid cells use it, and on each the tap is
 * the only thing that a touch does.
 *
 * @remarks The tap does not come from `click`. On a tap that changes the page,
 * iOS Safari treats the tap as a hover and holds back the click until a second
 * tap. The lift fires on each tap, so a tap reports once whatever the browser
 * does with the click. The click of a touch press is therefore ignored:
 * {@link TouchTap.fromTouch} tells the click handler which clicks those
 * are. A mouse or a pen press reports through `click` as before.
 *
 * The click of a touch press can also land on a different element. A mobile
 * browser moves the click of a finger to the best control in the contact
 * area. On iOS, Safari does this after it sends the pointer events to the mark.
 * A tap at the bottom of a donut therefore selected the slice from the lift.
 * Then its click toggled the legend switch below the plot.
 * {@link TouchTap.onTouchEnd} cancels that click, so a touch press on the
 * marks reports through the lift alone.
 *
 * Each tap reports its place in a run of taps, as the `detail` of a click
 * counts the clicks of a run. A tap that lifts in {@link TOUCH_MULTI_TAP_WINDOW} of
 * the tap before it, and in {@link TOUCH_MULTI_TAP_DISTANCE} of it, continues the run.
 * Thus the second tap of a double tap reports 2. Any other tap starts a new run at 1. A
 * press that is not a tap ends the run.
 *
 * @param onTap - Called with the viewport point of the lift and the place of
 * the tap in its run. It can change on each render.
 * @internal
 */
export function useTouchTap(
	onTap: (clientX: number, clientY: number, count: number) => void,
): TouchTap {
	const press = useRef<Press | null>(null)

	// The last tap, which the next tap can continue.
	const lastTap = useRef<Tap | null>(null)

	// Whether the last press was a touch, so the click that it gives is ignored.
	const touched = useRef(false)

	const tap = useStableEvent(onTap)

	return {
		onPointerDown: (event) => {
			touched.current = event.pointerType === 'touch'

			if (!touched.current) {
				press.current = null

				return
			}

			// A second finger is not a press of its own, and the press that it joins is not a tap.
			if (!isPrimaryPress(event)) {
				if (press.current !== null) press.current.tap = false

				return
			}

			press.current = {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				at: event.timeStamp,
				tap: true,
			}
		},
		onPointerMove: (event) => {
			const current = press.current

			if (current === null || event.pointerId !== current.id) return

			if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > TOUCH_TAP_THRESHOLD) {
				current.tap = false
			}
		},
		onPointerUp: (event) => {
			const current = press.current

			// The lift of another finger leaves the press alone.
			if (current !== null && event.pointerId !== current.id) return

			press.current = null

			if (current === null) return

			// A drag, a pinch, or a lift at or past the tap window (a hold) is not a
			// tap, and it ends the run.
			if (!current.tap || event.timeStamp - current.at >= TOUCH_TAP_WINDOW) {
				lastTap.current = null

				return
			}

			const { clientX: x, clientY: y, timeStamp: at } = event

			const prev = lastTap.current

			const count = prev !== null && isTouchFollowOnTap(prev, { x, y, at }) ? prev.count + 1 : 1

			lastTap.current = { x, y, at, count }

			tap(x, y, count)
		},
		onPointerCancel: () => {
			press.current = null

			lastTap.current = null
		},
		onTouchEnd: (event) => {
			// The browser makes no click from a touch end that is canceled. A touch
			// end that follows a scroll cannot be canceled.
			if (event.cancelable) event.preventDefault()
		},
		fromTouch: (event) => {
			if (event.detail === 0) return false

			const touch = touched.current

			touched.current = false

			return touch
		},
	}
}
