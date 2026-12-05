'use client'

import {
	type MouseEvent as ReactMouseEvent,
	type PointerEvent as ReactPointerEvent,
	useRef,
	useState,
} from 'react'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { clamp } from '../../utilities/clamp'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { lastInputEvent } from '../../utilities/last-input'
import { createPressOwner } from '../../utilities/primary-press'

/** Whether `target` is in the grip of the thumb: the part of the track that the host marks `data-grip`. */
function onGrip(target: EventTarget): boolean {
	return target instanceof Element && target.closest('[data-grip]') !== null
}

/** The press of a drag: where it started, and the stop of the thumb at the press. */
type Press = { x: number; stop: number; rtl: boolean; dragging: boolean }

/**
 * The pointer handlers of a switch track that drags its thumb. Spread them on
 * the element that holds the track and its inputs.
 *
 * @internal
 */
export type SwitchDragHandlers = {
	onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => void
	onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void
	onClickCapture: (event: ReactMouseEvent<HTMLElement>) => void
}

/**
 * Drags the thumb of a switch along its track, and sets the stop nearest to the
 * thumb on the release.
 *
 * The thumb is a `Mark` in the box of its stop. The stops are one thumb wide
 * and touch, so the thumb moves by its own width from one stop to the next.
 * A drag starts only on the grip: the part under the thumb, which the host
 * marks `data-grip`. A press elsewhere on the track is a click. A press on
 * the grip that moves less than {@link TOUCH_TAP_THRESHOLD} along the inline
 * axis is a click too: the hook does nothing, and the click of the platform
 * toggles the switch. Past that distance, the press is a drag. The thumb then
 * follows the pointer along the inline axis, inside the track, and the hook
 * captures the pointer. On the release, `onDrop` gets the stop nearest to the
 * thumb, and the hook swallows the click that the release gives. A finger that
 * drags gives no click, so the hook waits for none after it.
 *
 * Each release or cancel of a drag also changes `markKey`. The host gives it
 * as the `key` of the `Mark`, so a new mark arrives at its stop. The mark that
 * left gives the box that it painted under the pointer, and the new mark
 * travels from it, on the motion of its scope. Thus a drag that ends at its
 * own stop, or a change that the host refuses, goes back to the stop on the
 * same motion as a change.
 *
 * The press gate is `createPressOwner`, so a second finger or a Ctrl-click
 * starts no drag. A touch drag must not scroll the page: the host gives the
 * grip `touch-action: pan-y`. A vertical swipe then scrolls the page, and the
 * browser cancels the pointer, so the thumb goes back to its stop. The rest of
 * the track keeps each pan, so a sideways swipe there scrolls a box around it.
 *
 * @param options.stop - The index of the stop of the thumb now, from the inline start.
 * @param options.stops - The number of stops.
 * @param options.live - Whether a press can move the thumb. A disabled or read-only switch is not live.
 * @param options.onDrop - Sets the stop of a drag that ends.
 * @returns The `ref` and the `key` of the `Mark`, and the handlers of the track.
 * @internal
 */
export function useSwitchDrag({
	stop,
	stops,
	live,
	onDrop,
}: {
	stop: number
	stops: number
	live: boolean
	onDrop: (stop: number) => void
}) {
	const markRef = useRef<HTMLSpanElement>(null)

	const pressRef = useRef<Press | null>(null)

	// The last input of the page at the release of a drag whose release gives a
	// click, until the hook swallows that click.
	const swallowRef = useRef<Event | null>(null)

	const [markKey, setMarkKey] = useState(0)

	const [owner] = useState(createPressOwner)

	// The track keeps its cursor on the page while the drag holds, off the track too.
	const cursorHold = useDragCursorHold('pointer')

	/**
	 * The stop that the thumb is nearest to, and the offset of the thumb from the
	 * stop of the mark now, in px. A change of the value during the drag moves
	 * the mark to another stop, and the thumb stays under the pointer.
	 */
	function follow(press: Press, clientX: number) {
		const width = markRef.current?.offsetWidth ?? 0

		const delta = press.rtl ? press.x - clientX : clientX - press.x

		const at = clamp(press.stop * width + delta, 0, (stops - 1) * width)

		return {
			stop: width === 0 ? stop : Math.round(at / width),
			offset: at - stop * width,
		}
	}

	/** Ends the press. A drag gets a new mark, which travels from the thumb to its stop. */
	function end() {
		const press = pressRef.current

		pressRef.current = null

		owner.release()

		cursorHold.end()

		if (press?.dragging) setMarkKey((key) => key + 1)
	}

	function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
		if (!live || !onGrip(event.target) || !owner.claim(event)) return

		holdTextSelection(event)

		pressRef.current = {
			x: event.clientX,
			stop,
			rtl: isRtl(event.currentTarget),
			dragging: false,
		}
	}

	function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
		const press = pressRef.current

		if (press === null || !owner.owns(event)) return

		if (!press.dragging) {
			if (Math.abs(event.clientX - press.x) <= TOUCH_TAP_THRESHOLD) return

			press.dragging = true

			event.currentTarget.setPointerCapture(event.pointerId)

			cursorHold.start()
		}

		const marker = markRef.current

		if (marker === null) return

		const { offset } = follow(press, event.clientX)

		// The translate is a property of its own, so it adds to the transform of a
		// travel, and the mark that leaves on the release takes it away.
		marker.style.translate = `${press.rtl ? -offset : offset}px 0`
	}

	function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
		const press = pressRef.current

		if (press === null || !owner.owns(event)) return

		if (press.dragging) {
			onDrop(follow(press, event.clientX).stop)

			// A release gives a click after it, except the release of a finger. The
			// input is the press, or the click that `onDrop` sent.
			if (event.pointerType !== 'touch') swallowRef.current = lastInputEvent().event
		}

		end()
	}

	// A cancel, such as a scroll that the browser takes, sets no stop.
	function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
		if (owner.owns(event)) end()
	}

	// The loss of the capture of the track ends the drag too. A touch starts
	// with an implicit capture on the element under the finger, and the drag
	// moves it to the track. The input then loses its capture, and that loss
	// does not end the drag.
	function onLostPointerCapture(event: ReactPointerEvent<HTMLElement>) {
		if (event.target === event.currentTarget) onPointerCancel(event)
	}

	// A press that is not yet a drag has no capture, so a pointer that leaves
	// the track gives the track no more moves. The leave is then the last move
	// that the track sees. Past the distance of a tap, it starts the drag and
	// the capture. Else the press ends here, so a release outside the track
	// sets nothing, and the next move over the track with no button down does
	// not drag.
	function onPointerLeave(event: ReactPointerEvent<HTMLElement>) {
		if (!owner.owns(event) || event.currentTarget.hasPointerCapture(event.pointerId)) return

		onPointerMove(event)

		if (!pressRef.current?.dragging) end()
	}

	// The click of the release of a drag: a click of a pointer (`detail` > 0)
	// while the input of the release is still the last input of the page. The drag
	// set the stop, so the click must not toggle it again. A later press or key
	// is a new input, and a click of a key or of a script has `detail` 0, so
	// each of them passes.
	function onClickCapture(event: ReactMouseEvent<HTMLElement>) {
		const input = swallowRef.current

		if (input === null || event.detail === 0) return

		swallowRef.current = null

		if (lastInputEvent().event !== input) return

		event.preventDefault()

		event.stopPropagation()
	}

	const handlers: SwitchDragHandlers = {
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onPointerCancel,
		onPointerLeave,
		onLostPointerCapture,
		onClickCapture,
	}

	return { markRef, markKey, handlers }
}
