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

			let cancel = () => {}

			const observer = new ResizeObserver(() => read())

			/** Reads the first data row, at once or when its reveal lands. */
			const read = () => {
				cancel()

				const row = table.querySelector(DATA_ROW)

				if (!row) return

				let waited = false

				// A wait ends in a new read, because a close can replace the reveal.
				cancel = whenLanded(row, REVEAL_PROPERTY, () => {
					if (waited) return read()

					const height = Number.parseFloat(getComputedStyle(row).height)

					if (!(height > 0)) return

					setMeasured((prev) =>
						prev?.layout === layout && prev.height === height ? prev : { layout, height },
					)

					observer.disconnect()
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
		[enabled, layout],
	)

	const rowHeight = enabled && measured ? measured.height : null

	return { rowHeight, measureRef }
}
