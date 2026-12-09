'use client'

import type { RefCallback } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { dataAttr } from '../core/data-attr'
import { whenLanded } from '../utilities/transition-landed'

/**
 * The CSS properties that the entry of a mark moves. Each entry class of the
 * marks of a chart, a sparkline, or a map moves only these properties, and the
 * window closes when no transition of them runs. `chart-entry.test.ts` holds
 * the list equal to the chart classes, and `map-entry.test.ts` holds each
 * property of the map classes in the list.
 *
 * A color wash, of a heatmap cell or a map region, is not an entry class. The
 * mark keeps its own `fill` transition, and the window gives only the
 * `@starting-style` that the wash starts from. The window therefore does not
 * wait for the wash, and the wash runs on after the window closes.
 *
 * @internal
 */
export const ENTRY_PROPERTIES = ['scale', 'clip-path', 'stroke-dasharray', 'opacity', 'translate']

/** What {@link useEntryWindow} gives its group. @internal */
export type EntryWindow = {
	/** Whether the window is open. The marks that mount in the group now enter through CSS. */
	open: boolean
	/** The props of the group element: its ref, and the window attribute while the window is open. */
	props: { ref: RefCallback<Element>; 'data-entry': '' | undefined }
}

/**
 * The entry window of a group of marks: the `data-entry` attribute that the
 * CSS entry of each mark reads (`in-data-entry`).
 *
 * The marks mount in the open window, so their `@starting-style` applies, and
 * they enter. When no entry transition runs in the group ({@link whenLanded}),
 * the window closes. A mark that mounts in the open window enters too, and
 * holds the window open. The marks then carry no CSS transition. Under reduced
 * motion, no transition runs, so the window closes at once.
 *
 * A browser with no `@starting-style`, which the supported floor allows,
 * opens no window.
 *
 * A server mark is in the page before its stylesheet, so a `@starting-style`
 * does not apply to it. A window that the server markup opened would still
 * enter the marks that hydration mounts, so the caller opens a window only for
 * a group that the client mounts. A `display: none` ancestor, such as a hidden
 * `Activity`, cancels the transitions, so the window closes, and the marks do
 * not enter again when they show.
 *
 * @param opens - Whether the group opens a window. Its first render decides,
 * and a later `false` closes the window.
 *
 * @fallback starting-style until floor
 * @internal
 */
export function useEntryWindow(opens: boolean): EntryWindow {
	const group = useRef<Element>(null)

	// A callback, so that each kind of group element takes it.
	const ref = useCallback((node: Element | null) => {
		group.current = node
	}, [])

	// The client alone opens a window, so the hydration does not read the browser.
	const [open, setOpen] = useState(() => opens && typeof window.CSSStartingStyleRule === 'function')

	useEffect(() => {
		if (!open) return

		return whenEntered(group.current, () => setOpen(false))
	}, [open])

	const shown = opens && open

	return { open: shown, props: { ref, 'data-entry': dataAttr(shown) } }
}

/**
 * Calls `land` when no entry transition runs in `group`. A mark that mounts in
 * the open window, such as a series that a toggle shows again after its exit,
 * starts its entry after a read, so the function reads the group again each
 * time that the transitions land.
 *
 * @returns A function that cancels the call.
 */
function whenEntered(group: Element | null, land: () => void): () => void {
	let cancel = () => {}

	const read = () => {
		let waited = false

		cancel = whenLanded(group, ENTRY_PROPERTIES, () => (waited ? read() : land()))

		waited = true
	}

	read()

	return () => cancel()
}
