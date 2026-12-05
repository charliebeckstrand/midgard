'use client'

import {
	type MouseEvent as ReactMouseEvent,
	type PointerEvent as ReactPointerEvent,
	type RefObject,
	useCallback,
	useRef,
	useState,
} from 'react'
import { type DragCursor, useDragCursorHold } from '../../hooks/use-drag-cursor'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { axisIntent } from '../../primitives/touch/touch-axis-intent'
import type { Orientation } from '../../types/orientation'
import { clamp } from '../../utilities/clamp'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'

/**
 * Pointer position within the tracked element, each axis normalized to `0-1`.
 *
 * @internal
 */
export type DragPosition = { x: number; y: number }

/**
 * Pointer-event bindings for a draggable track; spread onto the tracked element.
 *
 * @internal
 */
export type ColorDragHandlers = {
	/**
	 * Cancels the mousedown of a press, so the press does not move the focus that
	 * the drag gives. Only a drag surface holds the press. Each other part of a
	 * panel takes the focus of a press, as a native control does.
	 */
	onMouseDown: (event: ReactMouseEvent<HTMLElement>) => void
	onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
	onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
	onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void
}

/**
 * Whether a disabled ancestor `<fieldset>` disables `element`, by the rule that
 * disables a native control. A control in the first `<legend>` of the fieldset
 * stays enabled.
 *
 * @remarks
 * A `<div>` does not match `:disabled`, so a track or the area reads its
 * fieldsets when an event occurs. The check keeps no state, so the tab stop
 * does not change.
 * @internal
 */
export function inDisabledFieldset(element: Element): boolean {
	for (
		let fieldset = element.closest('fieldset');
		fieldset;
		fieldset = fieldset.parentElement?.closest('fieldset') ?? null
	) {
		if (fieldset.disabled && !fieldset.querySelector(':scope > legend')?.contains(element)) {
			return true
		}
	}

	return false
}

/** The `onMouseDown` of {@link ColorDragHandlers}. @internal */
function holdPress(event: ReactMouseEvent<HTMLElement>): void {
	event.preventDefault()
}

/**
 * Translates pointer drags over `ref` into normalized `0-1` positions.
 * Captures the pointer on press; drags that leave the element keep tracking.
 * Press also focuses the element, handing off to keyboard control.
 * Shared by the 2D saturation/value area and the 1D hue/alpha tracks.
 *
 * @param ref - The tracked element; its bounding rect normalizes pointer coordinates.
 * @param onPosition - Receives the clamped `0-1` position on press and on each tracked move.
 * @param disabled - When set, press is ignored and no drag begins. A disabled
 *   ancestor `<fieldset>` has the same effect (see {@link inDisabledFieldset}).
 * @param cursor - The cursor of the track at rest, which the page holds while the press holds.
 * @param axis - The axis of a track that drags along one axis. Leave it out for
 *   a surface that drags along both axes, such as the area.
 * @returns The {@link ColorDragHandlers} bag to spread onto `ref`'s element.
 * @remarks
 * `onPointerDown` calls `preventDefault` and focuses `ref` synchronously, so the
 * primary-button press doubles as the keyboard-focus path (WAI-ARIA slider). It
 * fires `onPosition` immediately on press, before any move. `preventScroll` stops
 * a scroll into view. A scroll moves the rect of `ref` below the pointer, so the
 * press position is off by the scroll distance. The focus comes from a pointer,
 * so `focusFromInput` gives it without a ring. Tracking persists
 * past the element's bounds via pointer capture; `lostpointercapture` is the
 * authoritative reset, covering normal release, browser-claimed gestures
 * (`pointercancel`), and node removal mid-drag. Non-primary buttons are ignored.
 *
 * A track with an `axis` takes the touch rule of `hannou.drag` for that axis,
 * so a swipe along the other axis scrolls the page. A press of a finger or a
 * pen on it waits for its intent (`axisIntent`). It starts the drag as above
 * when it moves more along `axis`, past the slop of a tap. It ends with no
 * change when it moves more along the other axis, because that swipe is the
 * scroll of the page. A release inside the slop is a tap: it focuses `ref` and
 * fires `onPosition` at the release. A mouse does not scroll the page by a
 * drag, so its press starts the drag at once.
 * @internal
 */
export function useColorDrag(
	ref: RefObject<HTMLElement | null>,
	onPosition: (position: DragPosition) => void,
	disabled: boolean,
	cursor: DragCursor,
	axis?: Orientation,
): ColorDragHandlers {
	// The pointer that drives the drag. A palm that lands mid-drag moves nothing.
	const [press] = useState(createPressOwner)

	// Where a press of a finger or a pen on a one-axis track started, until its
	// intent is known. `null` while no press waits.
	const pendingRef = useRef<{ x: number; y: number } | null>(null)

	const cursorHold = useDragCursorHold(cursor)

	const positionFromEvent = useCallback(
		(event: ReactPointerEvent<HTMLElement>): DragPosition => {
			const rect = ref.current?.getBoundingClientRect()

			if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 }

			return {
				x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
				y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
			}
		},
		[ref],
	)

	// Focuses `ref` and reports the position of `event`. The start of a drag
	// also captures the pointer, and holds the cursor of the track.
	const take = useCallback(
		(event: ReactPointerEvent<HTMLElement>, drag: boolean) => {
			focusFromInput(ref.current, { preventScroll: true })

			if (drag) {
				event.currentTarget.setPointerCapture(event.pointerId)

				cursorHold.start()
			}

			onPosition(positionFromEvent(event))
		},
		[ref, cursorHold, onPosition, positionFromEvent],
	)

	const onPointerDown = useCallback(
		(event: ReactPointerEvent<HTMLElement>) => {
			if (disabled || inDisabledFieldset(event.currentTarget) || !press.claim(event)) return

			holdTextSelection(event)

			// A finger or a pen on a one-axis track can be the scroll of the page.
			if (axis !== undefined && (event.pointerType === 'touch' || event.pointerType === 'pen')) {
				pendingRef.current = { x: event.clientX, y: event.clientY }

				return
			}

			event.preventDefault()

			take(event, true)
		},
		[disabled, press, axis, take],
	)

	const onPointerMove = useCallback(
		(event: ReactPointerEvent<HTMLElement>) => {
			if (!press.owns(event)) return

			const start = pendingRef.current

			if (start === null || axis === undefined) {
				onPosition(positionFromEvent(event))

				return
			}

			const intent = axisIntent(start, { x: event.clientX, y: event.clientY }, axis)

			if (intent === 'press') return

			pendingRef.current = null

			// A swipe along the other axis is the scroll of the page, not a drag.
			if (intent === 'pan') {
				press.release()

				return
			}

			take(event, true)
		},
		[press, axis, onPosition, positionFromEvent, take],
	)

	const endDrag = useCallback(
		(event: ReactPointerEvent<HTMLElement>) => {
			// The release of another pointer does not end the drag.
			if (!press.owns(event)) return

			pendingRef.current = null

			press.release()

			cursorHold.end()

			if (event.currentTarget.hasPointerCapture(event.pointerId)) {
				event.currentTarget.releasePointerCapture(event.pointerId)
			}
		},
		[press, cursorHold],
	)

	// A release inside the slop of a one-axis track is a tap, which sets the
	// position under it.
	const onPointerUp = useCallback(
		(event: ReactPointerEvent<HTMLElement>) => {
			if (press.owns(event) && pendingRef.current !== null) take(event, false)

			endDrag(event)
		},
		[press, take, endDrag],
	)

	// `lostpointercapture` fires on every capture end: normal release,
	// `pointercancel` (browser-claimed gesture), or node removal. It is the
	// authoritative reset for the drag. A touch starts with an implicit capture
	// on the element under the finger, such as the wash of the alpha track. The
	// drag moves the capture to the track, and the loss of that implicit capture
	// bubbles to the track. Only the loss of the capture of the track ends the drag.
	const onLostPointerCapture = useCallback(
		(event: ReactPointerEvent<HTMLElement>) => {
			if (event.target !== event.currentTarget || !press.owns(event)) return

			pendingRef.current = null

			press.release()

			cursorHold.end()
		},
		[press, cursorHold],
	)

	return {
		onMouseDown: holdPress,
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onPointerCancel: endDrag,
		onLostPointerCapture,
	}
}
