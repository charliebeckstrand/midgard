'use client'

import type {
	MouseEvent as ReactMouseEvent,
	PointerEvent as ReactPointerEvent,
	RefObject,
} from 'react'
import type { DragCursor } from '../../hooks/use-drag-cursor'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import type { Orientation } from '../../types/orientation'
import { clamp } from '../../utilities/clamp'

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
	/** The ref of the element, which holds the page still while a drag runs ({@link useTouchAxis}). */
	ref: (element: HTMLElement | null) => (() => void) | undefined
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
 * Shared by the 2D saturation/value area and the 1D hue/alpha tracks. The
 * press rule is `useTouchAxis`: it captures the pointer on the press, so a
 * drag that leaves the element keeps tracking.
 *
 * @param ref - The tracked element; its bounding rect normalizes pointer coordinates.
 * @param onPosition - Receives the clamped `0-1` position at the start of a press and on each tracked move.
 * @param disabled - When set, press is ignored and no drag begins. A disabled
 *   ancestor `<fieldset>` has the same effect (see {@link inDisabledFieldset}).
 * @param cursor - The cursor of the track at rest, which the page holds while the press holds.
 * @param axis - The axis of a track that drags along one axis. Leave it out for
 *   a surface that drags along both axes, such as the area.
 * @returns The {@link ColorDragHandlers} of `ref`'s element. A track with an
 *   `axis` takes its `ref` too.
 * @remarks
 * The start of a press focuses `ref`, so the press doubles as the keyboard-focus
 * path (WAI-ARIA slider), and reports the position where the press landed.
 * `preventScroll` stops a scroll into view. A scroll moves the rect of `ref`
 * below the pointer, so the press position is off by the scroll distance. The
 * focus comes from a pointer, so `focusFromInput` gives it without a ring.
 *
 * A mouse press, and each press of the area, starts at once. A track with an
 * `axis` takes the touch rule of `hannou.drag` for that axis. A press of a
 * finger or a pen on it starts when it moves more along `axis`, past the slop
 * of a tap. It ends with no change when it moves more along the other axis,
 * because that swipe is the scroll of the page. A release inside the slop is a
 * tap, which starts at the point where the press landed.
 * @internal
 */
export function useColorDrag(
	ref: RefObject<HTMLElement | null>,
	onPosition: (position: DragPosition) => void,
	disabled: boolean,
	cursor: DragCursor,
	axis?: Orientation,
): ColorDragHandlers {
	const positionAt = (point: AxisPoint): DragPosition => {
		const rect = ref.current?.getBoundingClientRect()

		if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 }

		return {
			x: clamp((point.x - rect.left) / rect.width, 0, 1),
			y: clamp((point.y - rect.top) / rect.height, 0, 1),
		}
	}

	const press = useTouchAxis({
		orientation: axis,
		disabled,
		cursor,
		onStart: (point) => {
			focusFromInput(ref.current, { preventScroll: true })

			onPosition(positionAt(point))

			return true
		},
		onMove: (point) => onPosition(positionAt(point)),
	})

	// A disabled ancestor fieldset is read when the press occurs, as `:disabled` is.
	const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
		if (!inDisabledFieldset(event.currentTarget)) press.onPointerDown(event)
	}

	return { ...press, onMouseDown: holdPress, onPointerDown }
}
