'use client'

import type { PointerEvent } from 'react'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { DragCursor } from '../../hooks/use-drag-cursor'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { Orientation } from '../../types/orientation'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'
import type { AxisGate, AxisPoint } from './touch-axis-intent'
import { claimPressEnd, createAxisGate, holdTouchScroll } from './touch-axis-intent'

/**
 * How a press starts to act: `press` for a press that acts at once, `tap` for
 * the tap of a finger or a pen, and `drag` for the drag of a finger or a pen.
 * On a surface with `clicks`, a mouse press is a `tap` or a `drag` too.
 *
 * @internal
 */
export type TouchAxisStart = 'press' | 'tap' | 'drag'

/** What a surface does with a press. Each call gets a point in client px. */
type TouchAxisActions = {
	/**
	 * The press starts to act, at the point where it started. A mouse press,
	 * and each press of a surface with no `orientation`, starts at the
	 * `pointerdown`. A mouse press on a surface with `clicks` starts at its
	 * drag or at its release, as a finger does. On a one-axis surface, a press of a finger or a pen starts
	 * at its first move along the axis (`drag`), or at its release when it
	 * stays a tap (`tap`). Return `false` to end the press there, such as on
	 * a read-only control that only takes the focus, or on a handle that a tap
	 * does not move.
	 */
	onStart: (point: AxisPoint, start: TouchAxisStart) => boolean | undefined
	/** A move of a press that acts. The move that starts a drag comes here too. */
	onMove: (point: AxisPoint) => void
	/**
	 * A press that acts ends with no release: Escape, a `pointercancel`, the
	 * loss of the capture, the context menu of a mouse, a surface that turns
	 * disabled, or a surface that leaves the page. The surface puts back the value of the
	 * start, or keeps its last value. `onEnd` comes after it.
	 */
	onCancel?: () => void
	/**
	 * The end of each press that the hook owns, also of a press that did not
	 * act, and of a press that runs when the surface leaves the page.
	 */
	onEnd?: () => void
}

/**
 * A press that runs: its gate, its element and pointer, which a cancel with no
 * pointer event releases, and whether a mouse makes it.
 */
type Press = { gate: AxisGate; element: Element; pointerId: number; mouse: boolean }

/**
 * The press of a pointer on a track or a surface that drags: the one press
 * rule of the touch rule of `hannou.drag`.
 *
 * A press starts to act when its intent is known. A mouse does not scroll the
 * page, so its press is known at the `pointerdown`, except on a surface with
 * `clicks`, where it can be a click or a drag. On a one-axis surface, a
 * finger or a pen can scroll the page, so its press is known only at its first
 * move along the axis, or at its release. A tap that does not move is thus
 * never a drag.
 *
 * The surface takes `hannou.drag` for `orientation`, so the browser gives a
 * swipe along the other axis to the page. A mouse press acts at once, except on a
 * surface with `clicks`, where it waits for a drag in any direction. A press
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
 * that it pressed, and the loss of that capture does not end the press.
 *
 * A press that acts ends with a release, or it is canceled
 * ({@link TouchAxisActions.onCancel}). While it acts, it claims Escape
 * ({@link claimPressEnd}), so an Escape press cancels the drag, and a dialog
 * around the surface stays open. The context menu of a mouse, a `pointercancel`, the loss of
 * the capture of the surface, a surface that turns disabled, and a surface that
 * leaves the page also cancel it. The context menu of a finger or a pen does
 * not, because a long press sends one on Android.
 *
 * @param options.orientation - The axis of a one-axis drag. Leave it out for a drag along both axes.
 * @param options.clicks - Whether the surface also takes a click. A mouse press then waits for its drag past the slop of a tap, and the `pointerdown` keeps its default, so a press that does not drag still focuses and clicks.
 * @param options.disabled - Whether a press does nothing. It cancels a press that runs.
 * @param options.cursor - The cursor that the page holds while a drag runs.
 * @param options.coalesce - Whether `onMove` gets at most one move in each frame, the last one. A release gives the move that waits before the press ends, and a cancel drops it.
 * @returns The pointer handlers and the `ref` of the surface.
 * @internal
 */
export function useTouchAxis(
	options: TouchAxisActions & {
		orientation?: Orientation
		disabled: boolean
		cursor: DragCursor
		coalesce?: boolean
		clicks?: boolean
	},
) {
	const { orientation, disabled, cursor, coalesce = false, clicks = false } = options

	// The handlers run from pointer events. A new callback must not re-arm a
	// press that runs.
	const onStart = useStableEvent(options.onStart)

	const onMove = useStableEvent(options.onMove)

	const onCancel = useStableEvent(options.onCancel ?? (() => {}))

	const onEnd = useStableEvent(options.onEnd ?? (() => {}))

	// The pointer that drives the press. A palm that lands during a drag does nothing.
	const [owner] = useState(createPressOwner)

	// Whether the press acts: a mouse press, or a drag of a finger or a pen. With
	// `clicks`, a mouse press acts only at its drag.
	const actingRef = useRef(false)

	// The press that runs, until its end.
	const pressRef = useRef<Press | null>(null)

	// The move that waits for the next frame, and the frame, when `coalesce` is on.
	const pendingRef = useRef<AxisPoint | null>(null)

	const frameRef = useRef<number | null>(null)

	// Releases the claim of Escape and the context-menu listener of a press that acts.
	const releaseRef = useRef<(() => void) | null>(null)

	const cursorHold = useDragCursorHold(cursor)

	/** Drops the move that waits, and returns it. */
	function takePending() {
		if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)

		frameRef.current = null

		const point = pendingRef.current

		pendingRef.current = null

		return point
	}

	function move(point: AxisPoint) {
		if (!coalesce) {
			onMove(point)

			return
		}

		pendingRef.current = point

		if (frameRef.current !== null) return

		frameRef.current = requestAnimationFrame(() => {
			const next = takePending()

			if (next !== null) onMove(next)
		})
	}

	/** Ends the press that runs. A press that acted and is canceled calls `onCancel` first. */
	function finish(canceled: boolean) {
		const press = pressRef.current

		if (press === null) return

		takePending()

		const acted = actingRef.current

		pressRef.current = null

		actingRef.current = false

		releaseRef.current?.()

		releaseRef.current = null

		owner.release()

		cursorHold.end()

		// After the state is clear, so the loss of the capture that the release sends finds no press.
		if (press.element.hasPointerCapture(press.pointerId)) {
			press.element.releasePointerCapture(press.pointerId)
		}

		if (canceled && acted) onCancel()

		onEnd()
	}

	const cancel = () => finish(true)

	// The effects below cancel the press before the paint, so its owner, its
	// cursor, and its value do not stay held.
	const cancelLatest = useEffectEvent(cancel)

	// A surface that leaves the page gets no release, and the page drops its capture.
	useLayoutEffect(() => () => cancelLatest(), [])

	// A surface that turns disabled cancels its press at once, not at its next
	// event. Thus no handler sees a press on a disabled surface.
	useLayoutEffect(() => {
		if (disabled) cancelLatest()
	}, [disabled])

	/** Starts to act. A start that the surface refuses ends the press. */
	function start(point: AxisPoint, kind: TouchAxisStart) {
		const press = pressRef.current

		if (press === null) return false

		if (onStart(point, kind) === false) {
			finish(false)

			return false
		}

		actingRef.current = true

		cursorHold.start()

		releaseRef.current = claimPressEnd({
			element: press.element,
			mouse: press.mouse,
			onEnd: cancel,
		})

		return true
	}

	function onPointerDown(event: PointerEvent<Element>) {
		if (disabled || !owner.claim(event)) return

		holdTextSelection(event)

		if (!clicks) event.preventDefault()

		// The capture keeps the moves and the release of a press that leaves the
		// surface, also while its intent waits. It does not stop the pan of the browser.
		event.currentTarget.setPointerCapture(event.pointerId)

		const gate: AxisGate = orientation
			? createAxisGate(event, orientation, clicks)
			: { origin: { x: event.clientX, y: event.clientY }, read: () => 'drag' }

		pressRef.current = {
			gate,
			element: event.currentTarget,
			pointerId: event.pointerId,
			mouse: event.pointerType === 'mouse',
		}

		if (gate.read(gate.origin) === 'drag') start(gate.origin, 'press')
	}

	function onPointerMove(event: PointerEvent<Element>) {
		const gate = pressRef.current?.gate

		if (gate === undefined || !owner.owns(event)) return

		const point = { x: event.clientX, y: event.clientY }

		if (actingRef.current || startsDrag(gate, point)) move(point)
	}

	/** Whether a press that waits starts to drag at this move. A pan ends it. */
	function startsDrag(gate: AxisGate, point: AxisPoint) {
		const intent = gate.read(point)

		if (intent === 'press') return false

		// A swipe along the other axis is the scroll of the page, not a drag.
		if (intent === 'pan') {
			finish(false)

			return false
		}

		return start(gate.origin, 'drag')
	}

	// The release of a tap acts at the point where the press landed.
	function onPointerUp(event: PointerEvent<Element>) {
		const gate = pressRef.current?.gate

		if (gate === undefined || !owner.owns(event)) return

		if (actingRef.current) {
			const last = takePending()

			if (last !== null) onMove(last)
		} else {
			onStart(gate.origin, 'tap')
		}

		finish(false)
	}

	function onPointerCancel(event: PointerEvent<Element>) {
		if (owner.owns(event)) cancel()
	}

	// The loss of the capture of the surface ends the press: a release, a
	// cancel, or a node that leaves the page. A finger starts with an implicit
	// capture on the element that it pressed, and the press moves the capture
	// to the surface. That loss bubbles to the surface, and does not end it.
	function onLostPointerCapture(event: PointerEvent<Element>) {
		if (event.target === event.currentTarget && owner.owns(event)) cancel()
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
