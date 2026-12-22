'use client'

import { useComposedRefs } from 'motion/react'
import type { RefCallback, RefObject } from 'react'
import { useState } from 'react'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { GRID_ROLE } from './engine/grid-constants'
import { holdFocus } from './grid-focus-return'

/**
 * The expander of the row whose detail panel left the DOM with `lost`, or
 * `null`. A windowed body removes the panel row itself, so the row is the root
 * of the removed tree. A cursor grid gives `null`, because its table is the
 * one tab stop.
 */
function panelExpander(lost: Element, table: HTMLTableElement): HTMLElement | null {
	const panel = lost.getRootNode()

	const key = panel instanceof HTMLElement ? panel.dataset.detailRow : undefined

	if (key === undefined || table.matches(GRID_ROLE)) return null

	return table.querySelector<HTMLElement>(
		`:scope > tbody > tr[data-grid-row="${CSS.escape(key)}"] > td [data-grid-expander]`,
	)
}

/**
 * Keeps the focus in a grid when a focused part of the grid leaves the DOM.
 * The focus goes to the `<table>`, which has the name of the grid, and not to
 * the page (WCAG 2.4.3). The keep holds each part of the grid root: the
 * toolbar, the table, the footer, and the pagination. Examples are the Retry
 * button of the error slot when the retry loads, and a control in the
 * `toolbar` or the footer `content` that the consumer removes.
 *
 * A detail panel that closes gives the focus to the expander of its row. The
 * panel row does so by itself while it stays mounted (`GridDetailRow`). In a
 * window, the panel row leaves with the close under reduced motion, or when it
 * starts above the view, so the keep finds the expander. When the window does
 * not render the row of the panel, the table takes the focus.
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
		restore: (lost) => {
			const table = tableRef.current

			return table && (panelExpander(lost, table) ?? holdFocus(table))
		},
	})

	return useComposedRefs(wrapperRef, setRoot)
}
