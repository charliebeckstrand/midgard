'use client'

import type { FocusEvent, KeyboardEvent } from 'react'
import { useEffect, useRef } from 'react'
import { focusFromInput } from '../primitives/focus/focus-from-input'

/**
 * The exit half of a navigable plot region, shared by the chart and map
 * keyboard cursors: how Escape leaves, and what leaving clears.
 *
 * Both modules make their `role="img"` plot one arrow-navigable tab stop over a
 * cursor of their own. That cursor is a chart's category and value axes, or a
 * map's compass wedges. The way a reader gets out is the same in each, and it is
 * the subtlest part. Escape must drop focus AND reclaim the following Tab.
 * Otherwise the blur strands the reader. The next Tab steps to the control after
 * the plot, rather than back onto the plot they just left. Held here so the rule has one
 * home, and a correction to it can never land in one module alone.
 *
 * @internal
 */
export type PlotTabStop = {
	/**
	 * Leaves the region on Escape: clears the readout, drops focus to the body,
	 * then arms the next forward Tab to return here. The catch cedes the Tab on
	 * any other exit: a Shift+Tab, or a click that moved focus elsewhere. It
	 * therefore only ever reclaims a reader who is still where Escape left them.
	 *
	 * The step claims the press only when a readout is live, because only then
	 * does Escape clear something. A readout is live while the cursor is live or
	 * while the pointer holds one. With nothing to clear, the press reaches an
	 * overlay around the plot, and that overlay closes on the first Escape.
	 *
	 * In a modal (`aria-modal`), the body is outside the focus trap. The focus
	 * therefore stays on the region, and the next Escape reaches the modal. The
	 * modal then closes and gives the focus back to its trigger.
	 *
	 * @param event - The Escape press on the region.
	 * @param pointed - Whether the pointer holds a readout. A live cursor counts without it.
	 */
	leave: (event: KeyboardEvent<HTMLElement>, pointed: boolean) => void
	/**
	 * Clears the cursor when focus leaves the region for good. A blur that stays
	 * inside it is not a real exit. A focus that never navigated (a click,
	 * with the pointer owning the readout) leaves that readout untouched.
	 */
	onBlur: (event: FocusEvent<HTMLElement>) => void
}

/** The handlers a plot spreads onto its region to make it a navigable tab stop. @internal */
export type PlotTabStopProps = {
	tabIndex: 0
	onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
	onBlur: (event: FocusEvent<HTMLElement>) => void
}

/**
 * The shared exit behavior for a plot region that is one keyboard tab stop.
 *
 * @param navigated - Whether a cursor is live, so a blur that never navigated leaves the pointer's readout alone.
 * @param clear - Drops the cursor and its readout.
 * @internal
 */
export function usePlotTabStop(navigated: boolean, clear: () => void): PlotTabStop {
	// The controller of the pending "return the next Tab to the region" listener,
	// aborted at the first Tab, when focus moves, before a new catch, or when the
	// hook unmounts.
	// Escape drops focus to the body, so a document-level catch is the only way
	// to reclaim the following Tab.
	const returnTab = useRef<AbortController | null>(null)

	useEffect(() => () => returnTab.current?.abort(), [])

	const leave = (event: KeyboardEvent<HTMLElement>, pointed: boolean) => {
		if (navigated || pointed) event.preventDefault()

		clear()

		const region = event.currentTarget

		if (region.closest('[aria-modal="true"]')) return

		const doc = region.ownerDocument

		returnTab.current?.abort()

		const watch = new AbortController()

		returnTab.current = watch

		// A key that is not Tab keeps the catch: a second Escape or an arrow
		// leaves the reader where Escape left them. The first Tab ends it.
		const onDocKeyDown = (keydown: globalThis.KeyboardEvent) => {
			if (keydown.key !== 'Tab') return

			watch.abort()

			if (keydown.shiftKey) return

			keydown.preventDefault()

			focusFromInput(region)
		}

		// Focus that moves to an element, such as by a click or a script, takes
		// the reader away from where Escape left them, so the catch ends. This
		// also ends the catch of a region that the reader left before.
		const cede = () => watch.abort()

		doc.addEventListener('keydown', onDocKeyDown, { capture: true, signal: watch.signal })

		doc.addEventListener('focusin', cede, { capture: true, signal: watch.signal })

		region.blur()
	}

	const onBlur = (event: FocusEvent<HTMLElement>) => {
		if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget)) return

		if (navigated) clear()
	}

	return { leave, onBlur }
}
