'use client'

import type { RefObject } from 'react'
import { useRef } from 'react'
import { HeadlessShell } from '../../primitives/headless/headless-shell'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import type { Orientation } from '../../types/orientation'

/** Props for {@link TextareaGrip}. @internal */
type TextareaGripProps = {
	/** The field that the drag resizes. */
	field: RefObject<HTMLTextAreaElement | null>
	/** The axis of the drag: `vertical` sets the height, and `horizontal` sets the width. */
	axis: Orientation
	className: string
}

/** Sets the inline height or width of the field, in px, not below 0. */
function resizeField(textarea: HTMLTextAreaElement, vertical: boolean, size: number) {
	setInlineSize(textarea, vertical, `${Math.max(0, size)}px`)
}

/** Sets the inline height or width of the field to a CSS value, or removes it for `''`. */
function setInlineSize(textarea: HTMLTextAreaElement, vertical: boolean, value: string) {
	textarea.style[vertical ? 'height' : 'width'] = value
}

/**
 * The touch grip of a Textarea with `resize`. A drag on the grip sets the
 * inline height or width of the field, as a drag on the native grip does.
 *
 * @remarks Safari on iOS and iPadOS draws no native grip, so the CSS `resize`
 * of the field has no effect there. Each browser on iOS uses WebKit. The kata
 * shows this grip only where the primary pointer is coarse, and there it
 * removes the native grip. The `min-height` of the field still applies.
 *
 * The press is the press of a one-axis drag ({@link useTouchAxis}). A finger
 * drags the grip only when it moves along the axis of the grip past the slop of
 * a tap. A swipe along the other axis scrolls the page, and a tap moves
 * nothing. Escape and the other cancels of the press put back the inline size
 * that the field had at the start of the drag.
 *
 * The grip is `aria-hidden`, because it is a pointer target only, as the
 * native grip is. Under headless context, it does not render.
 *
 * @internal
 */
export function TextareaGrip({ field, axis, className }: TextareaGripProps) {
	const vertical = axis === 'vertical'

	// Where the drag started, the size of the field then, its inline size then,
	// and the sign of its travel.
	const grab = useRef({ at: { x: 0, y: 0 }, size: 0, inline: '', sign: 1 })

	const { ref: holdRef, ...press } = useTouchAxis({
		orientation: axis,
		disabled: false,
		// The resize cursor stays on the page for the whole drag, as the cursor of
		// the native grip does.
		cursor: vertical ? 'ns-resize' : 'ew-resize',
		onStart: (point, start) => {
			const textarea = field.current

			// A tap moves nothing.
			if (!textarea || start === 'tap') return false

			grab.current = {
				at: point,
				// The preflight gives the field `border-box`, so the inline size is the
				// border box, as the offset size is.
				size: vertical ? textarea.offsetHeight : textarea.offsetWidth,
				// A field with no inline size gets none again at a cancel.
				inline: textarea.style[vertical ? 'height' : 'width'],
				// The end edge of a right-to-left field is its left edge, so a travel to
				// the left widens the field.
				sign: vertical || getComputedStyle(textarea).direction !== 'rtl' ? 1 : -1,
			}

			return true
		},
		onMove: (point) => {
			const textarea = field.current

			if (!textarea) return

			const { at, size, sign } = grab.current

			const travel = sign * (vertical ? point.y - at.y : point.x - at.x)

			resizeField(textarea, vertical, size + travel)
		},
		onCancel: () => {
			const textarea = field.current

			if (textarea) setInlineSize(textarea, vertical, grab.current.inline)
		},
	})

	return (
		<HeadlessShell
			ref={holdRef}
			{...press}
			data-slot="textarea-grip"
			aria-hidden="true"
			className={className}
		/>
	)
}
