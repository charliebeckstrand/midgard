'use client'

import type { PointerEvent } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { DragCursor } from '../../hooks/use-drag-cursor'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { Orientation } from '../../types/orientation'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'
import type { AxisGate, AxisPoint } from './touch-axis-intent'
import { createAxisGate, holdTouchScroll } from './touch-axis-intent'

/**
 * How a press starts to act: `press` for a press that acts at once, `tap` for
 * the tap of a finger or a pen, and `drag` for the drag of a finger or a pen.
 */
type TouchAxisStart = 'press' | 'tap' | 'drag'

/** What a surface does with a press. Each call gets a point in client px. */
type TouchAxisActions = {
	/**
	 * The press starts to act, at the point where it started. A mouse press,
	 * and each press of a surface with no `orientation`, starts at the
	 * `pointerdown`. On a one-axis surface, a press of a finger or a pen starts
	 * at its first move along the axis (`drag`), or at its release when it
	 * stays a tap (`tap`). Return `false` to end the press there, such as on
	 * a read-only control that only takes the focus, or on a handle that a tap
	 * does not move.
	 */
	onStart: (point: AxisPoint, start: TouchAxisStart) => boolean | undefined
	/** A move of a press that acts. The move that starts a drag comes here too. */
	onMove: (point: AxisPoint) => void
	/**
	 * The end of each press that the hook owns, also of a press that did not
	 * act, and of a press that runs when the surface leaves the page.
	 */
	onEnd?: () => void
}

/**
 * The press of a pointer on a track or a surface that drags: the one press
 * rule of the touch rule of `hannou.drag`.
 *
 * A press starts to act when its intent is known. A mouse does not scroll the
 * page, so its press is known at the `pointerdown`. On a one-axis surface, a
 * finger or a pen can scroll the page, so its press is known only at its first
 * move along the axis, or at its release. A tap that does not move is thus
 * never a drag.
 *
 * The surface takes `hannou.drag` for `orientation`, so the browser gives a
 * swipe along the other axis to the page. A mouse press acts at once. A press
 * of a finger or a pen waits for its intent ({@link createAxisGate}). A press
 * that moves more along the axis, past the slop of a tap, is a drag, and it
 * starts at the point where it landed. A finger that moves more along the
 * other axis is a pan, the scroll of the page, and it ends with no action. A
 * browser that pans the page for a pen cancels the pointer. A press
 * that stays inside the slop is a tap, and its release acts at the point where
 * it landed, as a mouse press does. Without an `orientation`, the surface
 * drags along both axes and takes `touch-none`, so each press acts at once.
 * The element of a one-axis surface takes the returned `ref`
 * ({@link holdTouchScroll}), so the page stays still while a drag runs. Its
 * test drags a finger and reads that the touch moves are canceled.
 *
 * The press captures the pointer at the `pointerdown`, also a press that waits
 * for its intent. A pen has no implicit capture, so a press that leaves a thin
 * track still gets its release. A finger has an implicit capture on the element
 * that it pressed, and the loss of that capture does not end the press. A
 * surface that turns disabled during a press ends the press at the next event.
 * A surface that leaves the page ends its press.
 *
 * @param options.orientation - The axis of a one-axis drag. Leave it out for a drag along both axes.
 * @param options.disabled - Whether a press does nothing. It ends a press that runs.
 * @param options.cursor - The cursor that the page holds while a drag runs.
 * @returns The pointer handlers and the `ref` of the surface.
 * @internal
 */
export function useTouchAxis(
	options: TouchAxisActions & {
		orientation?: Orientation
		disabled: boolean
		cursor: DragCursor
	},
) {
	const { orientation, disabled, cursor } = options

	// The handlers run from pointer events. A new callback must not re-arm a
	// press that runs.
	const onStart = useStableEvent(options.onStart)

	const onMove = useStableEvent(options.onMove)

	const onEnd = useStableEvent(options.onEnd ?? (() => {}))

	// The pointer that drives the press. A palm that lands during a drag does nothing.
	const [owner] = useState(createPressOwner)

	// The gate of a press that runs, until its end.
	const gateRef = useRef<AxisGate | null>(null)

	// Whether the press acts: a mouse press, or a drag of a finger or a pen.
	const actingRef = useRef(false)

	const cursorHold = useDragCursorHold(cursor)

	/** Ends the press that runs. */
	function finish() {
		if (gateRef.current === null) return

		gateRef.current = null

		actingRef.current = false

		owner.release()

		cursorHold.end()

		onEnd()
	}

	function end(event: PointerEvent<HTMLElement>) {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId)
		}

		finish()
	}

	// A surface that leaves the page gets no release, and the page drops its
	// capture. The press ends here, so its owner and its cursor do not stay held.
	const finishOnUnmount = useEffectEvent(finish)

	useEffect(() => () => finishOnUnmount(), [])

	/** Starts to act. A start that the surface refuses ends the press. */
	function start(event: PointerEvent<HTMLElement>, point: AxisPoint, kind: TouchAxisStart) {
		if (onStart(point, kind) === false) {
			end(event)

			return false
		}

		actingRef.current = true

		cursorHold.start()

		return true
	}

	function onPointerDown(event: PointerEvent<HTMLElement>) {
		if (disabled || !owner.claim(event)) return

		holdTextSelection(event)

		event.preventDefault()

		// The capture keeps the moves and the release of a press that leaves the
		// surface, also while its intent waits. It does not stop the pan of the browser.
		event.currentTarget.setPointerCapture(event.pointerId)

		const gate: AxisGate = orientation
			? createAxisGate(event, orientation)
			: { origin: { x: event.clientX, y: event.clientY }, read: () => 'drag' }

		gateRef.current = gate

		if (gate.read(gate.origin) === 'drag') start(event, gate.origin, 'press')
	}

	function onPointerMove(event: PointerEvent<HTMLElement>) {
		const gate = gateRef.current

		if (gate === null || !owner.owns(event)) return

		if (disabled) {
			end(event)

			return
		}

		const point = { x: event.clientX, y: event.clientY }

		if (!actingRef.current) {
			const intent = gate.read(point)

			if (intent === 'press') return

			// A swipe along the other axis is the scroll of the page, not a drag.
			if (intent === 'pan' || !start(event, gate.origin, 'drag')) {
				end(event)

				return
			}
		}

		onMove(point)
	}

	// The release of a tap acts at the point where the press landed.
	function onPointerUp(event: PointerEvent<HTMLElement>) {
		const gate = gateRef.current

		if (gate === null || !owner.owns(event)) return

		if (!(actingRef.current || disabled)) onStart(gate.origin, 'tap')

		end(event)
	}

	function onPointerCancel(event: PointerEvent<HTMLElement>) {
		if (owner.owns(event)) end(event)
	}

	// The loss of the capture of the surface ends the press: a release, a
	// cancel, or a node that leaves the page. A finger starts with an implicit
	// capture on the element that it pressed, and the press moves the capture
	// to the surface. That loss bubbles to the surface, and does not end it.
	function onLostPointerCapture(event: PointerEvent<HTMLElement>) {
		if (event.target === event.currentTarget && owner.owns(event)) end(event)
	}

	return {
		ref: holdTouchScroll,
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onPointerCancel,
		onLostPointerCapture,
	}
}
