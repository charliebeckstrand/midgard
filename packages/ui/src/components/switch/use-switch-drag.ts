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
import { createPressOwner } from '../../utilities/primary-press'

/** The press of a drag: where it started, and the stop of the thumb at the press. */
type Press = { x: number; y: number; stop: number; rtl: boolean; dragging: boolean }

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
 * A press that moves less than {@link TOUCH_TAP_THRESHOLD} on each axis is a
 * tap: the hook does nothing, and the click of the platform toggles the switch.
 * Past that distance, the press is a drag. The thumb then follows the pointer
 * along the inline axis, inside the track, and the hook captures the pointer.
 * On the release, `onDrop` gets the stop nearest to the thumb, and the hook
 * swallows the click that the release gives.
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
 * track `touch-action: pan-y`. A vertical swipe then scrolls the page, and
 * the browser cancels the pointer, so the thumb goes back to its stop.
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

	// Whether the next click of a pointer comes from the release of a drag.
	const swallowRef = useRef(false)

	const [markKey, setMarkKey] = useState(0)

	const [owner] = useState(createPressOwner)

	// The track keeps its cursor on the page while the drag holds, off the track too.
	const cursorHold = useDragCursorHold('pointer')

	/** The stop that the thumb is nearest to, and its offset from its stop at the press, in px. */
	function follow(press: Press, clientX: number) {
		const width = markRef.current?.offsetWidth ?? 0

		const delta = press.rtl ? press.x - clientX : clientX - press.x

		const at = clamp(press.stop * width + delta, 0, (stops - 1) * width)

		return {
			stop: width === 0 ? press.stop : Math.round(at / width),
			offset: at - press.stop * width,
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
		// A new press ends the wait for the click of the last drag. A touch
		// drag gives no click, so its flag ends here.
		swallowRef.current = false

		if (!live || !owner.claim(event)) return

		holdTextSelection(event)

		pressRef.current = {
			x: event.clientX,
			y: event.clientY,
			stop,
			rtl: isRtl(event.currentTarget),
			dragging: false,
		}
	}

	function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
		const press = pressRef.current

		if (press === null || !owner.owns(event)) return

		if (!press.dragging) {
			const travel = Math.max(Math.abs(event.clientX - press.x), Math.abs(event.clientY - press.y))

			if (travel <= TOUCH_TAP_THRESHOLD) return

			press.dragging = true

			swallowRef.current = true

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

		if (press.dragging) onDrop(follow(press, event.clientX).stop)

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

	// A click of a pointer (`detail` > 0) after a drag is the click of its
	// release. The drag set the stop, so the click must not toggle it again. A
	// click of a key or of a script has `detail` 0, and passes.
	function onClickCapture(event: ReactMouseEvent<HTMLElement>) {
		if (!swallowRef.current || event.detail === 0) return

		swallowRef.current = false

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
