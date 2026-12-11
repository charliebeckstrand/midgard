'use client'

import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'
import { containsThroughPortals } from '../../utilities/floating-portal-registry'
import { opensKeyboard } from '../focus/focus-keyboard'

/**
 * Fits the box of an overlay that is fixed to the viewport to the visual
 * viewport, so a panel on the bottom edge stays above the on-screen keyboard
 * of a field in it.
 *
 * @remarks On iOS, the keyboard does not make the layout viewport smaller. It
 * covers the bottom of the page, and only the visual viewport gets smaller. A
 * box that is fixed to the viewport thus stays under the keyboard, and a drawer
 * on its bottom edge goes behind the keyboard. While a field in the box has the
 * focus, the hook sets the top and the height of the box to those of the
 * visual viewport, and follows each change of the visual viewport.
 *
 * While the hook is active, the backdrop starts at the top of the layout
 * viewport. It is as tall as the largest viewport, also when the box is not
 * fitted. The backdrop paints nothing, because the overlay dims the page
 * itself. Its height tells the hook if the keyboard is on screen (see below).
 *
 * The box follows only the keyboard of its own field. The visual viewport also
 * changes for a keyboard that the page does not own, such as the keyboard of
 * the address bar, and for the toolbars of the browser. If the box followed
 * those changes, the panel height would change behind the address bar, and
 * then step back to the full viewport over the frames that the browser takes
 * to give the visual viewport back. The box therefore starts to follow the
 * visual viewport only when a field in it gets the focus. A field in a
 * floating surface that opened from the box, such as a popover in a drawer, is
 * a field in the box.
 *
 * The box stops to follow the visual viewport when the keyboard of the field
 * goes down, that is, when the visual viewport fills the window again and no
 * field in the box has the focus. It also stops when a field outside the box
 * takes the keyboard, and when the page loses the focus, for example to the
 * address bar. The focus change alone does not move the
 * box. A tap on a button in the panel, such as Save, takes the focus from the
 * field when the press starts. If the box moved then, the button would move
 * out from under the finger, and the tap would not click it.
 *
 * The button of iOS Chrome that hides the keyboard takes the focus from the
 * page, but the field stays the focused element of the page. The next tap
 * gives the focus back to the page and thus to the field, and the field shows
 * its focus ring again. So, when the page loses the focus while the keyboard
 * of a field in the box is on screen, the hook blurs the field.
 *
 * The backdrop has the height of the largest viewport. The keyboard is on
 * screen when the visual viewport at no zoom is shorter than the backdrop. On
 * a phone, a toolbar of the browser also makes the visual viewport shorter.
 * The field then also loses the focus when the reader goes to another app. A
 * desktop browser has no keyboard and no such toolbar. The largest viewport
 * there is the window, also after a resize. The visual viewport does not hold
 * a horizontal scrollbar of the page, so the hook adds the height of that
 * scrollbar back. So a field keeps the focus when the reader goes to another
 * window and back.
 *
 * A box that holds its fit (`hold`) follows the keyboard up, but not down.
 * It keeps the smallest box that the keyboard gave it until the overlay
 * closes. On iOS Chrome, the keyboard shows a band of the page as it goes
 * down, one or two frames before the page gets the new size. A panel that
 * followed the keyboard down thus came after it. A floating panel, such as a
 * Dialog, holds its fit, so nothing on the page moves with the keyboard. A
 * panel docked to an edge follows the keyboard, so it stays on its edge.
 *
 * A fit holds only when the keyboard made it, that is, when the browser covers
 * a part of the largest viewport, as on a phone. A desktop browser covers no
 * part of it, so there the box holds no fit, and it follows the window, for
 * example when the window gets taller.
 *
 * A pinch zoom also makes the visual viewport smaller, but the page is then
 * larger, not covered. The box then keeps the full viewport.
 *
 * @param node - The box of the overlay, or `null` before it mounts.
 * @param backdropRef - The backdrop in the box, if it renders.
 * @param active - Whether the box is fixed to the viewport and on screen.
 * @param hold - Whether the box holds its fit until the overlay closes.
 * @internal
 */
export function useOverlayViewportFit(
	node: HTMLElement | null,
	backdropRef: RefObject<HTMLElement | null>,
	active: boolean,
	hold: boolean,
): void {
	useLayoutEffect(() => {
		const viewport = window.visualViewport

		if (!active || !node || !viewport) return

		// The visual viewport of the last write, or `null` while the box keeps the
		// full viewport. A write that changes nothing is skipped.
		let fitted: VisualBox | null = null

		// Whether the browser covers a part of the largest viewport, with a keyboard
		// or a toolbar. The backdrop has the height of the largest viewport. A
		// horizontal scrollbar of the page is not in the visual viewport, so its
		// height goes back in. A difference of less than one pixel comes from the
		// layout.
		const covered = (backdrop: HTMLElement | null) => {
			if (backdrop === null || Math.abs(viewport.scale - 1) > 0.01) return false

			const scrollbar = window.innerHeight - document.documentElement.clientHeight

			return viewport.height + scrollbar < backdrop.offsetHeight - 1
		}

		// Whether the box holds its fit: a box that holds its fit takes no taller
		// box. A fit holds when the keyboard made it, that is, when the browser
		// covers a part of the largest viewport.
		let held = false

		// Sets the box to `box`, or gives it the full viewport back for `null`. A
		// box that holds its fit keeps its height, and its top follows the visual
		// viewport, for example in a pan of the page.
		const apply = (box: VisualBox | null) => {
			const kept = held && fitted ? holdFit(box, fitted) : null

			const next = kept ?? box

			if (sameBox(next, fitted)) return

			if (!kept) held = hold && next !== null && covered(backdropRef.current)

			fitted = next

			setBox(node, next)

			if (backdropRef.current) setBackdrop(backdropRef.current, next)
		}

		if (backdropRef.current) setBackdrop(backdropRef.current, null)

		// The focused element, while the page has the focus.
		let focused: Element | null = document.activeElement

		// Whether the keyboard on screen is for a field in the box.
		let owned = false

		const fit = () => {
			const keyboard = opensKeyboard(focused)

			const field = keyboard && containsThroughPortals(node, focused)

			// A focused field takes the keyboard: the keyboard is the box's only when
			// the field is in the box.
			if (keyboard) owned = field

			// A keyboard that is not for a field in the box moves no edge of the box.
			if (!owned) return apply(null)

			// A pinch zoom moves no edge of the box.
			if (Math.abs(viewport.scale - 1) > 0.01) return apply(null)

			// The box is the visual viewport, read from the visual viewport alone.
			// The height of the window is not part of it: on iOS, the window and the
			// visual viewport change at different times for the keyboard, so a box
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
					containsThroughPortals(node, focused) &&
					covered(backdropRef.current)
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

			setBox(node, null)

			if (backdropRef.current) clearBackdrop(backdropRef.current)
		}
	}, [node, backdropRef, active, hold])
}

/** The part of the page that the visual viewport shows, in pixels from the top of the layout viewport. @internal */
type VisualBox = { top: number; height: number }

/**
 * The box that the held fit `fitted` keeps for the fit `box`: the height of
 * the held fit, at the top of `box`, or at the top of the viewport for `null`.
 * A box that is not taller needs no hold, so it gives `null`.
 * @internal
 */
function holdFit(box: VisualBox | null, fitted: VisualBox): VisualBox | null {
	if (box !== null && box.height <= fitted.height) return null

	return { top: box?.top ?? 0, height: fitted.height }
}

/** Whether `a` and `b` are the same box, or both `null`. @internal */
function sameBox(a: VisualBox | null, b: VisualBox | null): boolean {
	if (a === null || b === null) return a === b

	return a.top === b.top && a.height === b.height
}

/** Sets the box to `box`, or clears the inline edges for `null`. @internal */
function setBox(element: HTMLElement, box: VisualBox | null) {
	element.style.top = box ? `${box.top}px` : ''

	element.style.height = box ? `${box.height}px` : ''

	element.style.bottom = box ? 'auto' : ''
}

/**
 * Moves the backdrop up to the top of the layout viewport from the box `box`,
 * or from the full viewport for `null`. It makes the backdrop as tall as the
 * largest viewport, so a press anywhere on the page goes to the backdrop.
 * @internal
 */
function setBackdrop(element: HTMLElement, box: VisualBox | null) {
	element.style.top = `${-(box?.top ?? 0)}px`

	element.style.height = '100lvh'

	element.style.bottom = 'auto'
}

/** Clears the inline edges of the backdrop. @internal */
function clearBackdrop(element: HTMLElement) {
	element.style.top = ''

	element.style.height = ''

	element.style.bottom = ''
}
