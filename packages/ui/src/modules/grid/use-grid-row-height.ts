'use client'

import type { RefCallback } from 'react'
import { useCallback, useState } from 'react'
import type { DensityStep } from '../../core/density/steps'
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
 * The measure to keep: the previous one while the layout and the height hold,
 * so a new read renders nothing. @internal
 */
function nextMeasure(prev: GridRowMeasure | null, next: GridRowMeasure): GridRowMeasure {
	return prev?.layout === next.layout && Math.abs(prev.height - next.height) <= ROW_TOLERANCE
		? prev
		: next
}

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
 * `mixed` is whether the rows of a flat body differ in height. `measureRef`
 * goes on the grid's `<table>`.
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
 * On a client mount, while the grid loads, and while each group is closed, no
 * data row is there. A `ResizeObserver` on the table thus waits for the first
 * data row that has a height at rest, and then stops. A row in a
 * `display: none` panel has none.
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
 * The window of a flat body measures no row while its rows share one height,
 * because the row keys of a long list cost time on each change of the list. The
 * hook thus watches the table of a flat body. The table changes its height when
 * a row of another height renders, and the hook then compares the rendered rows.
 * When two of them differ, `mixed` becomes `true`, and the window measures each
 * row. It stays `true`, because a second change of the window would move the
 * rows in view again. When all the rows take a new height together, as when a
 * font loads, that height becomes the estimate.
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
} {
	const layout = useStableValue<readonly unknown[]>([density, truncate, ...columnIds], sameElements)

	const [measured, setMeasured] = useState<GridRowMeasure | null>(null)

	const [mixed, setMixed] = useState(false)

	const watch = flat && !mixed

	const measureRef = useCallback(
		(table: HTMLTableElement | null) => {
			if (!enabled || !table) return

			let cancel = () => {}

			const observer = new ResizeObserver(() => read())

			/** Keeps a height at rest, and compares the other rows with it in a flat body. */
			const apply = (height: number) => {
				if (!(height > 0)) return

				setMeasured((prev) => nextMeasure(prev, { layout, height }))

				if (!watch) observer.disconnect()
				else if (hasOtherHeight(table, height)) setMixed(true)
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

			read()

			return () => {
				cancel()

				observer.disconnect()
			}
		},
		[enabled, layout, watch],
	)

	const rowHeight = enabled && measured ? measured.height : null

	return { rowHeight, mixed: enabled && flat && mixed, measureRef }
}
