'use client'

import type { RefCallback } from 'react'
import { useCallback, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { DensityStep } from '../../core/density/steps'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { sameElements } from '../../utilities/same-elements'
import { whenLanded } from '../../utilities/transition-landed'
import { REVEAL_PROPERTY } from './use-grid-reveal-hold'

/**
 * The data rows, which give the height. Only the rows of the grid's own body
 * match, and not the rows of a table in a detail panel. A row that closes with
 * its group is hidden from assistive tech, and it does not match.
 */
const DATA_ROW = ':scope > tbody > tr[data-grid-row]:not([aria-hidden="true"])'

/** What sets the height of a row, from the props of the grid. @internal */
type GridRowLayout = {
	/** The density that the rows paint at. */
	density: DensityStep
	/** Whether a cell keeps its content on one line. */
	truncate: boolean
	/** The ids of the columns that show. */
	columnIds: readonly (string | number)[]
}

/**
 * The largest difference in pixels between two rows of one height. The browser
 * can snap the edges of a row to whole pixels, and the last row can have no
 * border. @internal
 */
const ROW_TOLERANCE = 1

/** A measured height, and the layout that it belongs to. @internal */
type GridRowMeasure = { layout: readonly unknown[]; height: number }

/**
 * Whether a data row of the table differs in height from `height`. @internal
 */
function hasOtherHeight(table: HTMLTableElement, height: number): boolean {
	for (const row of table.querySelectorAll<HTMLElement>(DATA_ROW)) {
		if (Math.abs(row.offsetHeight - height) > ROW_TOLERANCE) return true
	}

	return false
}

/**
 * The measured height of one grid row, which is the row estimate of a windowed
 * grid.
 *
 * @param enabled - Whether the grid windows its rows. When it is false, the
 * hook measures nothing.
 * @param layout - What sets the height of a row. A change measures again.
 * @param flat - Whether the body is flat, so its window assumes one row height.
 * @returns `rowHeight`, the height in pixels, or `null` until a row measures.
 * `mixed` is whether a row of a flat body differed from `rowHeight`.
 * `measureRef` goes on the grid's `<table>`. The body calls `readRenderedRow`
 * when its rows render.
 * @remarks The stepped classes of the table set the height of a row of one
 * line, so no number in code copies them. While `rowHeight` is `null`, the
 * window assumes `FIRST_ROW_ESTIMATE`, which sets only the count of rows in the
 * first window. The ref reads a row when the table attaches, which is in the
 * commit, before the first client paint.
 *
 * Only a data row at rest gives the height. A window whose rows do not have the
 * height of its estimate does not come to rest. A swap of a row for a spacer
 * moves the content, and the scroll anchor of the browser corrects the offset.
 * The correction then swaps the row back. Two rows thus give no height:
 *
 * - A placeholder row of the loading skeleton. A data row with taller content,
 *   such as a badge, has a different height.
 * - A leaf whose reveal plays, as when the first group of a closed grid opens.
 *   Its height runs from 0 to the row height, so the hook reads again when the
 *   reveal lands.
 *
 * On a client mount and while the grid loads, no data row is there when the
 * table attaches. The body calls `readRenderedRow` from a layout effect when its
 * rows render. If the layout has no height yet, the hook then reads a row before
 * the paint. This is so for each new body, as when the grouping stops. A scroll
 * thus cannot come before the read. After a scroll, the first rendered row can
 * have a height that the rows above it do not have, and that height as the
 * estimate would move the reader to other rows.
 *
 * While each group is closed, no data row is there either. A `ResizeObserver`
 * on the table thus waits for the first data row that has a height at rest. A
 * row in a `display: none` panel has none. In a grouped or master-detail body,
 * the observer then stops.
 *
 * The height keeps its fraction, as under a root font size that is not 16px.
 * Each row outside the window repeats the error of a rounded height. The height
 * is the layout height, so an ancestor transform does not change it.
 *
 * A new `layout` keeps the last height as the estimate, and the new ref reads a
 * row of the window in the same commit. The height of the new layout follows
 * one commit later. The window stays mounted, so the reader keeps the scroll
 * position and each row keeps its node. The measured bodies measure each row
 * themselves, so for them the estimate is only a first guess.
 *
 * The window of a flat body measures no row while each row has the
 * height of the estimate.
 * The row keys of a long list cost time on each change of the list. The
 * observer thus stays on the table of a flat body. The table changes its height
 * when a row of another height renders, and the hook then compares the rendered
 * rows with the estimate. When a row differs, `mixed` becomes `true`, and the
 * window measures each row. It stays `true`, because a second change of the
 * window would move the rows in view again.
 *
 * One layout keeps its first height. A later height would place each row
 * outside the window again, and the reader would lose the rows in view.
 * @internal
 */
export function useGridRowHeight(
	enabled: boolean,
	{ density, truncate, columnIds }: GridRowLayout,
	flat: boolean,
): {
	rowHeight: number | null
	mixed: boolean
	measureRef: RefCallback<HTMLTableElement>
	readRenderedRow: () => void
} {
	const layout = useStableValue<readonly unknown[]>([density, truncate, ...columnIds], sameElements)

	const [measured, setMeasured] = useState<GridRowMeasure | null>(null)

	// The first height of the layout. The estimate and the compare both read it,
	// so they agree after the ref attaches again, as when the grouping stops.
	const first = useRef<GridRowMeasure | null>(null)

	const [mixed, setMixed] = useState(false)

	// The attached table and its read, or `null` with none.
	const attached = useRef<{ table: HTMLTableElement; read: () => void } | null>(null)

	// Moves when a body renders its rows and the layout has no height yet.
	const [renders, countRender] = useReducer((count: number) => count + 1, 0)

	const readRenderedRow = useStableEvent(() => {
		if (first.current?.layout === layout) return

		// A body with each group closed has no data row, so it renders nothing again.
		if (attached.current?.table.querySelector(DATA_ROW)) countRender()
	})

	const watch = flat && !mixed

	const measureRef = useCallback(
		(table: HTMLTableElement | null) => {
			if (!enabled || !table) return

			let cancel = () => {}

			const observer = new ResizeObserver(() => read())

			/** Keeps the first height at rest, and compares the rows of a flat body with it. */
			const apply = (height: number) => {
				if (!(height > 0)) return

				if (first.current?.layout !== layout) first.current = { layout, height }

				setMeasured(first.current)

				if (!watch) observer.disconnect()
				else if (hasOtherHeight(table, first.current.height)) setMixed(true)
			}

			/** Reads the first data row, at once or when its reveal lands. */
			const read = () => {
				cancel()

				const row = table.querySelector(DATA_ROW)

				if (!row) return

				let waited = false

				// A wait ends in a new read, because a close can replace the reveal.
				cancel = whenLanded(row, REVEAL_PROPERTY, () => {
					if (waited) return read()

					apply(Number.parseFloat(getComputedStyle(row).height))
				})

				waited = true
			}

			observer.observe(table)

			attached.current = { table, read }

			read()

			return () => {
				attached.current = null

				cancel()

				observer.disconnect()
			}
		},
		[enabled, layout, watch],
	)

	// The columns take the widths of the rows in this commit too, so the row is at
	// its height.
	useLayoutEffect(() => {
		if (renders > 0) attached.current?.read()
	}, [renders])

	const rowHeight = enabled && measured ? measured.height : null

	return { rowHeight, mixed: enabled && flat && mixed, measureRef, readRenderedRow }
}
