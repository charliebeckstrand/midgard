'use client'

import { useLayoutEffect } from 'react'
import { containsThroughPortals } from '../../utilities/floating-portal-registry'
import { opensKeyboard } from '../focus/focus-keyboard'

/**
 * Fits the content box of an overlay that is fixed to the viewport to the
 * visual viewport, so a panel on the bottom edge stays above the on-screen
 * keyboard of a field in it.
 *
 * @remarks On iOS, the keyboard does not make the layout viewport smaller. It
 * covers the bottom of the page, and only the visual viewport gets smaller. A
 * content box that is fixed to the viewport thus stays under the keyboard, and
 * a drawer on its bottom edge goes behind the keyboard. While a field in the
 * box has the focus, the hook sets the top and the height of the content box
 * to those of the visual viewport, and follows each change of the visual
 * viewport.
 *
 * The hook moves only the content box. The box of the overlay and its
 * backdrop keep the largest viewport, so the page under the keyboard stays
 * dim, also while the keyboard goes down.
 *
 * The content box follows only the keyboard of a field in the box. The visual
 * viewport also changes for a keyboard that the page does not own, such as
 * the keyboard of the address bar, and for the toolbars of the browser. If the
 * content box followed those changes, the panel height would change behind
 * the address bar, and then step back to the full viewport over the frames
 * that the browser takes to give the visual viewport back. The content box
 * therefore starts to follow the visual viewport only when a field in the box
 * gets the focus. A field in a floating surface that opened from the box, such
 * as a popover in a drawer, is a field in the box.
 *
 * The content box stops to follow the visual viewport when the keyboard of the
 * field goes down, that is, when the visual viewport fills the window again
 * and no field in the box has the focus. It also stops when a field outside
 * the box takes the keyboard, and when the page loses the focus, for example
 * to the address bar. The focus change alone does not move the content box. A
 * tap on a button in the panel, such as Save, takes the focus from the field
 * when the press starts. If the content box moved then, the button would move
 * out from under the finger, and the tap would not click it.
 *
 * The button of iOS Chrome that hides the keyboard takes the focus from the
 * page, but the field stays the focused element of the page. The next tap
 * gives the focus back to the page and thus to the field, and the field shows
 * its focus ring again. So, when the page loses the focus while the keyboard
 * of a field in the box is on screen, the hook blurs the field.
 *
 * The box has the height of the largest viewport. The keyboard is on screen
 * when the visual viewport at no zoom is shorter than the box. On a phone, a
 * toolbar of the browser also makes the visual viewport shorter. The field
 * then also loses the focus when the reader goes to another app. A desktop
 * browser has no keyboard and no such toolbar. The largest viewport there is
 * the window, also after a resize. The visual viewport does not hold a
 * horizontal scrollbar of the page, so the hook adds the height of that
 * scrollbar back. So a field keeps the focus when the reader goes to another
 * window and back.
 *
 * A pinch zoom also makes the visual viewport smaller, but the page is then
 * larger, not covered. The content box then keeps the layout viewport.
 *
 * @param box - The box of the overlay, as tall as the largest viewport, or
 *   `null` before it mounts.
 * @param content - The content box in the box, or `null` before it mounts.
 * @param active - Whether the box is fixed to the viewport and on screen.
 * @internal
 */
export function useOverlayViewportFit(
	box: HTMLElement | null,
	content: HTMLElement | null,
	active: boolean,
): void {
	useLayoutEffect(() => {
		const viewport = window.visualViewport

		if (!active || !box || !content || !viewport) return

		// The visual viewport of the last write, or `null` while the content box
		// keeps the layout viewport. A write that changes nothing is skipped.
		let fitted: VisualBox | null = null

		// Sets the content box to `visual`, or gives it the layout viewport back
		// for `null`.
		const apply = (visual: VisualBox | null) => {
			if (sameBox(visual, fitted)) return

			fitted = visual

			setContent(content, visual)
		}

		// Whether the browser covers a part of the largest viewport, with a keyboard
		// or a toolbar. The box has the height of the largest viewport. A
		// horizontal scrollbar of the page is not in the visual viewport, so its
		// height goes back in. A difference of less than one pixel comes from the
		// layout.
		const covered = () => {
			if (Math.abs(viewport.scale - 1) > 0.01) return false

			const scrollbar = window.innerHeight - document.documentElement.clientHeight

			return viewport.height + scrollbar < box.offsetHeight - 1
		}

		// The focused element, while the page has the focus.
		let focused: Element | null = document.activeElement

		// Whether the keyboard on screen is for a field in the box.
		let owned = false

		const fit = () => {
			const keyboard = opensKeyboard(focused)

			const field = keyboard && containsThroughPortals(box, focused)

			// A focused field takes the keyboard: the keyboard is the box's only when
			// the field is in the box.
			if (keyboard) owned = field

			// A keyboard that is not for a field in the box moves no edge of the
			// content box.
			if (!owned) return apply(null)

			// A pinch zoom moves no edge of the content box.
			if (Math.abs(viewport.scale - 1) > 0.01) return apply(null)

			// The content box is the visual viewport, read from the visual viewport alone.
			// The height of the window is not part of it: on iOS, the window and the
			// visual viewport change at different times for the keyboard, so a content box
			// that mixes the two is wrong between the two changes.
			apply({ top: Math.max(0, viewport.offsetTop), height: viewport.height })

			// The keyboard of the field is down when the visual viewport fills the
			// window again. Less than a pixel is layout rounding.
			if (!field && window.innerHeight - viewport.height < 1) owned = false
		}

		fit()

		const listeners = new AbortController()

		viewport.addEventListener('resize', fit, { signal: listeners.signal })

		viewport.addEventListener('scroll', fit, { signal: listeners.signal })

		// The focus moves. The listeners are on the document, because a floating
		// surface that opens from the box is not in the box. The target of `focusin`
		// has the focus. The related target of `focusout` gets the focus next.
		document.addEventListener(
			'focusin',
			(event) => {
				focused = event.target instanceof Element ? event.target : null

				fit()
			},
			{ signal: listeners.signal },
		)

		document.addEventListener(
			'focusout',
			(event) => {
				focused = event.relatedTarget instanceof Element ? event.relatedTarget : null

				fit()
			},
			{ signal: listeners.signal },
		)

		// The browser takes the focus, for example for its address bar. The
		// keyboard on screen is then the browser's.
		window.addEventListener(
			'blur',
			() => {
				// The edit of a field in the box ends when the page loses the focus.
				// Thus the field does not get the focus again with the page.
				if (
					owned &&
					focused instanceof HTMLElement &&
					opensKeyboard(focused) &&
					containsThroughPortals(box, focused) &&
					covered()
				) {
					focused.blur()
				}

				focused = null

				owned = false

				fit()
			},
			{ signal: listeners.signal },
		)

		window.addEventListener(
			'focus',
			() => {
				focused = document.activeElement

				fit()
			},
			{ signal: listeners.signal },
		)

		return () => {
			listeners.abort()

			apply(null)
		}
	}, [box, content, active])
}

/** The part of the page that the visual viewport shows, in pixels from the top of the layout viewport. @internal */
type VisualBox = { top: number; height: number }

/** Whether `a` and `b` are the same box, or both `null`. @internal */
function sameBox(a: VisualBox | null, b: VisualBox | null): boolean {
	if (a === null || b === null) return a === b

	return a.top === b.top && a.height === b.height
}

/**
 * Sets the content box to `visual`, or clears the inline edges for `null`.
 * @internal
 */
function setContent(element: HTMLElement, visual: VisualBox | null) {
	element.style.top = visual ? `${visual.top}px` : ''

	element.style.height = visual ? `${visual.height}px` : ''

	element.style.bottom = visual ? 'auto' : ''
}
