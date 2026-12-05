'use client'

import {
	type MouseEvent as ReactMouseEvent,
	type PointerEvent as ReactPointerEvent,
	useRef,
	useState,
} from 'react'
import { flushSync } from 'react-dom'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { axisIntent } from '../../primitives/touch/touch-axis-intent'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { clamp } from '../../utilities/clamp'
import { getScroller } from '../../utilities/get-scroller'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { lastInputEvent } from '../../utilities/last-input'
import { createPressOwner } from '../../utilities/primary-press'
import { isScrollOverflow } from '../../utilities/scroll-overflow'

/**
 * The distance, in px, that a mouse moves before the thumb follows it. A finger
 * or a pen moves {@link TOUCH_TAP_THRESHOLD}, the distance of a drag.
 */
const MOUSE_SLOP = 3

/** Whether `target` is in the stop of the thumb, which the host marks `data-grip`. */
function onThumb(target: EventTarget): boolean {
	return target instanceof Element && target.closest('[data-grip]') !== null
}

/**
 * The input that a mouse press on the host focuses: the input under the
 * pointer, else the checked input, else the first one.
 */
function pressedInput(event: ReactMouseEvent<HTMLElement>): HTMLElement | null {
	if (event.target instanceof HTMLInputElement) return event.target

	const host = event.currentTarget

	return host.querySelector('input:checked') ?? host.querySelector('input')
}

/**
 * Whether a box around `start` scrolls along the inline axis now. A sideways
 * swipe of a finger on the switch then belongs to that box, except on the
 * thumb.
 */
function inInlineScroller(start: HTMLElement | null): boolean {
	const options = { inline: true, overflowing: true }

	for (
		let element = getScroller(start, options);
		element !== null;
		element = getScroller(element.parentElement, options)
	) {
		if (
			element.scrollWidth > element.clientWidth &&
			isScrollOverflow(getComputedStyle(element).overflowX)
		) {
			return true
		}
	}

	return false
}

/**
 * A press on the switch: where it started, the stop of the thumb at the press,
 * whether the thumb follows it, whether it is a drag, and the mark that it moved.
 */
type Press = {
	x: number
	y: number
	stop: number
	rtl: boolean
	mouse: boolean
	slop: number
	following: boolean
	dragging: boolean
	moved: HTMLElement | null
}

/**
 * The props of the element that holds a switch track and its inputs: the
 * pointer handlers of the drag, and the `ref` that looks for a scroller around
 * it.
 *
 * @internal
 */
export type SwitchDragProps = {
	ref: (node: HTMLElement | null) => void
	onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
	onMouseDown: (event: ReactMouseEvent<HTMLElement>) => void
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
 *
 * A press anywhere on the host can drag. Its intent comes from `axisIntent`:
 * it is a drag when it moves along the inline axis more than along the block
 * axis, past {@link TOUCH_TAP_THRESHOLD}. A press that stays in that distance
 * is a tap, and a press that moves more along the block axis is not a drag.
 * The hook sets nothing for either, so the click of the platform toggles the
 * switch, and a swipe along the block axis scrolls the page. The thumb of a
 * mouse press follows it from 3 px, so the drag is fluid, and the release of
 * a tap puts the thumb back at its stop.
 *
 * While `swipe` is true, the host takes the touch rule of
 * `hannou.drag.horizontal`. The browser then gives a swipe along the block
 * axis to the page with the same test, before the drag can start, and keeps
 * each sideways swipe for the drag. The stop of the thumb (`data-grip`) takes
 * the same rule at all times.
 *
 * A box that scrolls along the inline axis, such as a wide table, must take a
 * sideways swipe of a finger or a pen. There `swipe` is false: the host keeps
 * each pan, and only such a press on the thumb drags. A mouse does
 * not scroll a box by a drag, so a mouse press drags from each part of the
 * host. The hook looks for such a box when it mounts and at each press. The
 * browser reads `touch-action` before the press. Thus a box that starts to
 * scroll sideways after the mount gets the correct pan from the second press.
 *
 * During a drag the thumb follows the pointer along the inline axis, inside the
 * track, and the host captures the pointer. On the release, `onDrop` gets the
 * stop nearest to the thumb, and React commits its change at once. When the
 * mark of the drag is still in the page after that commit, the drop changed
 * nothing, so the hook gives the mark a new `markKey`. The host gives it as the
 * `key` of the `Mark`, so a new mark arrives at its stop. Each new mark, from a
 * change or from a new key, travels from the box that the dragged mark painted,
 * on the motion of its scope. A cancel, such as a native drag that the browser
 * takes, does the same with no stop.
 *
 * The `mousedown` of a mouse or a pen press does not start the native actions
 * of the platform: a text selection, or the drag of a selection or an image
 * under it. The `mousedown` still reaches each ancestor, such as a grid cell
 * that moves its cursor to the press. The hook then moves the focus to the
 * input itself, so a key after the press acts on the switch. A pointer that
 * dragged can still give a click after the release. The hook swallows that
 * click, so it does not toggle the switch again.
 *
 * The press gate is `createPressOwner`, so a second finger or a Ctrl-click
 * starts no drag.
 *
 * @param options.stop - The index of the stop of the thumb now, from the inline start.
 * @param options.stops - The number of stops.
 * @param options.live - Whether a press can move the thumb. A disabled or read-only switch is not live.
 * @param options.onDrop - Sets the stop of a drag that ends.
 * @returns The `ref` and the `key` of the `Mark`, whether a sideways swipe anywhere on the host drags (`swipe`), and the props of the host.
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

	// The last input of the page at the end of a drag, until the hook swallows
	// the click of its release.
	const swallowRef = useRef<Event | null>(null)

	const [markKey, setMarkKey] = useState(0)

	// Whether a sideways swipe anywhere on the host drags the thumb.
	const [swipe, setSwipe] = useState(true)

	const [owner] = useState(createPressOwner)

	// The track keeps its cursor on the page while the drag holds, off the track too.
	const cursorHold = useDragCursorHold('pointer')

	// The host looks for a scroller around it when it mounts, before the first
	// paint of the client, so the first touch gets the correct pan.
	const [attach] = useState(() => (node: HTMLElement | null) => {
		if (node !== null) setSwipe(!inInlineScroller(node))
	})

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

	/**
	 * Ends the press. When `drop` is set, a drag commits the stop of the drop
	 * first. A mark that the drag moved and that stays in the page gets a new
	 * key, so a new mark travels from it to its stop. A tap puts the thumb back
	 * at once, and its click then toggles the switch.
	 */
	function end(drop?: number) {
		const press = pressRef.current

		pressRef.current = null

		owner.release()

		cursorHold.end()

		if (!press?.dragging) {
			press?.moved?.style.removeProperty('translate')

			return
		}

		if (drop !== undefined) flushSync(() => onDrop(drop))

		swallowRef.current = lastInputEvent().event

		if (press.moved !== null && press.moved === markRef.current) setMarkKey((key) => key + 1)
	}

	function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
		if (!live) return

		const wide = !inInlineScroller(event.currentTarget)

		if (wide !== swipe) setSwipe(wide)

		const mouse = event.pointerType === 'mouse'

		if (!(wide || mouse || onThumb(event.target)) || !owner.claim(event)) return

		holdTextSelection(event)

		pressRef.current = {
			x: event.clientX,
			y: event.clientY,
			stop,
			rtl: isRtl(event.currentTarget),
			mouse,
			slop: mouse ? MOUSE_SLOP : TOUCH_TAP_THRESHOLD,
			following: false,
			dragging: false,
			moved: null,
		}
	}

	/**
	 * Starts to move the thumb with the press past its slop. A move of a finger
	 * or a pen along the block axis is a scroll or a tap, not a drag, so it ends
	 * the press. A mouse does not scroll the page by a drag, so its press waits
	 * for a move along the inline axis. Whether the thumb follows the press now.
	 */
	function startFollow(press: Press, event: ReactPointerEvent<HTMLElement>): boolean {
		const intent = axisIntent(
			press,
			{ x: event.clientX, y: event.clientY },
			'horizontal',
			press.slop,
		)

		if (intent === 'press') return false

		if (intent === 'pan') {
			if (!press.mouse) end()

			return false
		}

		press.following = true

		cursorHold.start()

		return true
	}

	// The `mousedown` of a press that the hook holds: a mouse or a pen. Its
	// default starts a text selection or a native drag, and the browser then
	// cancels the pointer. The event keeps its path, so each ancestor gets it.
	// A tap of a finger gives its `mousedown` after the release, and keeps it.
	function onMouseDown(event: ReactMouseEvent<HTMLElement>) {
		if (pressRef.current === null) return

		event.preventDefault()

		focusFromInput(pressedInput(event))
	}

	function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
		const press = pressRef.current

		if (press === null || !owner.owns(event)) return

		if (!press.following && !startFollow(press, event)) return

		// A tap keeps its click, so the capture, which can move the click to the
		// host, waits for the drag.
		if (!press.dragging && Math.abs(event.clientX - press.x) > TOUCH_TAP_THRESHOLD) {
			press.dragging = true

			event.currentTarget.setPointerCapture(event.pointerId)
		}

		const marker = markRef.current

		if (marker === null) return

		const { offset } = follow(press, event.clientX)

		// The translate is a property of its own, so it adds to the transform of a
		// travel, and the mark that leaves on the release takes it away.
		marker.style.translate = `${press.rtl ? -offset : offset}px 0`

		press.moved = marker
	}

	function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
		const press = pressRef.current

		if (press === null || !owner.owns(event)) return

		end(press.dragging ? follow(press, event.clientX).stop : undefined)
	}

	// A cancel, such as a scroll or a native drag that the browser takes, sets no stop.
	function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
		if (owner.owns(event)) end()
	}

	// The loss of the capture of the host ends the drag too. A touch starts with
	// an implicit capture on the element under the finger, and the drag moves it
	// to the host. That element then loses its capture, and that loss does not
	// end the drag.
	function onLostPointerCapture(event: ReactPointerEvent<HTMLElement>) {
		if (event.target === event.currentTarget) onPointerCancel(event)
	}

	// A press that is not yet a drag has no capture, so a pointer that leaves
	// the host gives the host no more moves. The leave is then the last move
	// that the host sees. Past the distance of a drag, it starts the drag and
	// the capture. Else the press ends here, so a release outside the host sets
	// nothing.
	function onPointerLeave(event: ReactPointerEvent<HTMLElement>) {
		if (!owner.owns(event) || event.currentTarget.hasPointerCapture(event.pointerId)) return

		onPointerMove(event)

		if (!pressRef.current?.dragging) end()
	}

	// The click of the release of a drag: a click of a pointer (`detail` > 0)
	// while the input of the drag is still the last input of the page. The drag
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

	const hostProps: SwitchDragProps = {
		ref: attach,
		onPointerDown,
		onMouseDown,
		onPointerMove,
		onPointerUp,
		onPointerCancel,
		onPointerLeave,
		onLostPointerCapture,
		onClickCapture,
	}

	return { markRef, markKey, swipe: live && swipe, hostProps }
}
