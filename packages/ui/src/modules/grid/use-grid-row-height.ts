'use client'

import type { RefCallback } from 'react'
import { useCallback, useState } from 'react'
import type { DensityStep } from '../../core/density/steps'
import { useStableValue } from '../../hooks/use-stable-value'
import { sameElements } from '../../utilities/same-elements'

/**
 * The data rows, which give the height. Only the rows of the grid's own body
 * match, and not the rows of a table in a detail panel.
 */
const DATA_ROW = ':scope > tbody > tr[data-grid-row]'

/** The placeholder rows of the loading skeleton, which give a height until a data row mounts. */
const PLACEHOLDER_ROW = ':scope > tbody > tr[data-grid-placeholder]'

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
 * The measured height of one grid row, which is the row estimate of a windowed
 * grid.
 *
 * @param enabled - Whether the grid windows its rows. When it is false, the
 * hook measures nothing.
 * @param layout - What sets the height of a row. A change measures again.
 * @returns `rowHeight`, the height in pixels, or `null` until a row measures.
 * `measureRef` goes on the grid's `<table>`.
 * @remarks The stepped classes of the table set the height of a row of one
 * line, so no number in code copies them. While `rowHeight` is `null`, the
 * window assumes `FIRST_ROW_ESTIMATE`, which sets only the count of rows in the
 * first window. The ref reads a row when the table attaches, which is in the
 * commit, before the first client paint.
 *
 * On a client mount and while the grid loads, that commit holds only
 * placeholder rows. The height of a placeholder row is provisional, because a
 * data row with taller content, such as a badge, has a different height. A
 * window whose rows do not have the height of its estimate does not come to
 * rest: a swap of a row for a spacer moves the content, the scroll anchor of
 * the browser corrects the offset, and the correction swaps the row back.
 * A `ResizeObserver` on the table thus waits for the first data row that has a
 * height, and then stops. A row in a `display: none` panel has none. The
 * observer does not stay on, because a row of a grouped or a detail body
 * changes height while its reveal plays, and that height is not the row height.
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
 * @internal
 */
export function useGridRowHeight(
	enabled: boolean,
	{ density, truncate, columnIds }: GridRowLayout,
): {
	rowHeight: number | null
	measureRef: RefCallback<HTMLTableElement>
} {
	const layout = useStableValue<readonly unknown[]>([density, truncate, ...columnIds], sameElements)

	const [measured, setMeasured] = useState<{ layout: readonly unknown[]; height: number } | null>(
		null,
	)

	const measureRef = useCallback(
		(table: HTMLTableElement | null) => {
			if (!enabled || !table) return

			/** Sets the height of the first row, and returns whether a data row gave it. */
			const read = () => {
				const dataRow = table.querySelector(DATA_ROW)

				const row = dataRow ?? table.querySelector(PLACEHOLDER_ROW)

				const height = row ? Number.parseFloat(getComputedStyle(row).height) : 0

				if (!(height > 0)) return false

				setMeasured((prev) => {
					const current = prev?.layout === layout

					// A placeholder row does not replace the height of a data row.
					if (current && (!dataRow || prev.height === height)) return prev

					return { layout, height }
				})

				return dataRow !== null
			}

			if (read()) return

			const observer = new ResizeObserver(() => {
				if (read()) observer.disconnect()
			})

			observer.observe(table)

			return () => observer.disconnect()
		},
		[enabled, layout],
	)

	const rowHeight = enabled && measured ? measured.height : null

	return { rowHeight, measureRef }
}
