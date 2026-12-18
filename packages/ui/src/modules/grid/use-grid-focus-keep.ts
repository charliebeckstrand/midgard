'use client'

import { useComposedRefs } from 'motion/react'
import type { RefCallback, RefObject } from 'react'
import { useState } from 'react'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'

/**
 * Makes the `<table>` of a grid with no cursor focusable until the focus
 * leaves it, and returns it, as the target of the focus keep. At rest, the
 * table has no `tabindex`. Thus a click in a cell does not move the focus to
 * the table, and Tab goes on from the place of the click. The table of a
 * cursor grid is the tab stop of the cursor, and keeps its own `tabindex`.
 *
 * @remarks A switch of the window sends a blur too. The table then keeps its
 * `tabindex`, so the focus comes back to it.
 */
function holdFocus(table: HTMLTableElement): HTMLTableElement {
	if (table.hasAttribute('tabindex')) return table

	table.tabIndex = -1

	const release = () => {
		if (!table.ownerDocument.hasFocus()) return

		table.removeEventListener('blur', release)

		if (table.getAttribute('tabindex') === '-1') table.removeAttribute('tabindex')
	}

	table.addEventListener('blur', release)

	return table
}

/**
 * Keeps the focus in a grid when a focused part of the grid leaves the DOM.
 * The focus goes to the `<table>`, which has the name of the grid, and not to
 * the page (WCAG 2.4.3). The keep holds each part of the grid root: the
 * toolbar, the table, the footer, and the pagination. Examples are the Retry
 * button of the error slot when the retry loads, and a control in the
 * `toolbar` or the footer `content` that the consumer removes.
 *
 * A cursor grid also gives the focus back to its tab stop by itself
 * (`useGridTabStops`). Its target is the same `<table>`, so the first move
 * wins, and the second finds the focus in place.
 *
 * @param wrapperRef - The ref of the grid root, which the setup makes.
 * @param tableRef - The ref of the `<table>`.
 * @returns The ref to put on the grid root.
 * @internal
 */
export function useGridFocusKeep(
	wrapperRef: RefObject<HTMLDivElement | null>,
	tableRef: RefObject<HTMLTableElement | null>,
): RefCallback<HTMLDivElement> {
	const [root, setRoot] = useState<HTMLDivElement | null>(null)

	useFocusKeep(root, {
		restore: () => (tableRef.current ? holdFocus(tableRef.current) : null),
	})

	return useComposedRefs(wrapperRef, setRoot)
}
