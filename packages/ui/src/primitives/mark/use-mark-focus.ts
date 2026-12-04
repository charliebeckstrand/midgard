'use client'

import { useEffect } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { clearFocusMark, type MarkFocusState, moveFocusMark } from './mark-focus'

/**
 * Makes the focus ring of the document travel from the element that had the
 * keyboard focus to the element that has it. At rest, each element paints its
 * own `sen.focus` ring in CSS. While the ring travels, the CSS ring of the new
 * element stays clear, and a ring of the same width travels on the springs of
 * `Mark`. Thus with no script, before hydration, under reduced motion, and
 * under forced colors, the CSS ring shows as before.
 *
 * The root `UIProvider` calls it, one time for each document.
 *
 * @param enabled - Whether the hook listens. A nested provider passes `false`.
 * @internal
 */
export function useMarkFocus(enabled: boolean): void {
	const reduce = usePrefersReducedMotionReader()

	useEffect(() => {
		if (!enabled) return

		const state: MarkFocusState = { ring: null, travel: null }

		const handleFocusIn = (event: FocusEvent) => {
			if (event.target instanceof Element) moveFocusMark(state, event.target, reduce())
		}

		// A focus that moves to another element fires `focusout` with that element
		// as its `relatedTarget`, and then `focusin`. A focus that leaves the page
		// or goes to no element has none.
		const handleFocusOut = (event: FocusEvent) => {
			if (event.relatedTarget === null) clearFocusMark(state)
		}

		document.addEventListener('focusin', handleFocusIn)

		document.addEventListener('focusout', handleFocusOut)

		return () => {
			document.removeEventListener('focusin', handleFocusIn)

			document.removeEventListener('focusout', handleFocusOut)

			clearFocusMark(state)
		}
	}, [enabled, reduce])
}
