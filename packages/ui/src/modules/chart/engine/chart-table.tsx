'use client'

import { memo, useDeferredValue } from 'react'
import { useHydrated } from '../../../hooks/use-hydrated'
import { selectedText } from '../../../hooks/use-plot-pick-speech'
import { useIntl } from '../../../primitives/intl/context'
import { rangeKeys } from '../../../utilities/range-keys'
import type { ChartReadoutSource } from './types'

/** Props for {@link ChartTable}. @internal */
export type ChartTableProps = {
	readout: ChartReadoutSource
	/** The `aria-label` of the plot. The table shows it as its `<caption>`. */
	label?: string
	/** The `aria-labelledby` of the plot. The table takes it when it has no `label`. */
	labelledBy?: string
	/**
	 * The category indices of the held selection, or `null`. The header of each of
	 * these rows says "selected".
	 */
	selected?: ReadonlySet<number> | null
}

/**
 * The chart's visually-hidden data table: every category × series value in
 * plain markup, outside the `role="img"` region. Assistive tech gets full
 * value parity without the pointer, so the tooltip stays an enhancement. The
 * name of the plot also names the table, so a user who moves from table to
 * table knows which chart a table is for. The header of a row that the chart
 * holds selected says "selected", as the keyboard cursor does on its stop.
 *
 * The table holds one row for each datum, so at large row counts building and
 * committing it costs the most. Nothing visual waits on it, and assistive tech
 * reads it from the settled DOM, not the first frame. A chart that mounts in
 * the browser therefore defers its readout: the plot paints at full priority,
 * and React renders the table alone in a low-priority pass. Only that pass
 * calls the thunk, so the mount commit never formats a cell. The `null`
 * initial value holds the table out of the first commit. A data change keeps
 * the prior table up for a beat rather than holding the new marks behind a
 * rebuild. Each host that mounts the table gets the deferral.
 *
 * The server render has no later pass, so there the initial value is the
 * readout, and the server markup holds every row. The hydration render takes
 * the same initial value, so it matches that markup.
 *
 * @internal
 */
export function ChartTable({ readout, label, labelledBy, selected = null }: ChartTableProps) {
	// The server and the hydration render have no later pass (see above).
	const hydrated = useHydrated()

	const deferred = useDeferredValue(readout, hydrated ? null : readout)

	return (
		deferred && (
			<ChartTableBody
				readout={deferred}
				label={label}
				labelledBy={labelledBy}
				selected={selected}
			/>
		)
	)
}

/**
 * The deferred body of {@link ChartTable}. It materializes the readout thunk and
 * warms the cache that the tooltip shares.
 *
 * It is memoized on the thunk and the selection. A frame render (a mark
 * crossing, a legend or reference emphasis) keeps the identity of both, so the
 * table holds. It renders again only when its host gives a new readout or a new
 * selection.
 *
 * @internal
 */
const ChartTableBody = memo(function ChartTableBody({
	readout: source,
	label,
	labelledBy,
	selected,
}: ChartTableProps) {
	const intl = useIntl()

	const readout = source()

	if (readout === null) return null

	return (
		// The hiding lives on a wrapper: width/height on a `display: table` box
		// are minimums, so `sr-only` on the table itself leaves it laid out at
		// full size (invisible, but still stretching the page's scroll range).
		// The block wrapper collapses to 1px and clips it.
		<div className="sr-only">
			<table data-slot="chart-table" aria-labelledby={label ? undefined : labelledBy}>
				{label && <caption>{label}</caption>}

				<thead>
					<tr>
						<td>{readout.corner}</td>

						{readout.rows.map((row, index) => (
							<th key={row.index ?? index} scope="col">
								{row.label}
							</th>
						))}
					</tr>
				</thead>

				<tbody>
					{rangeKeys(readout.categories.length, 'category').map((key, index) => (
						<tr key={key}>
							<th scope="row">
								{selectedText(intl, readout.categories[index] ?? '', selected?.has(index) === true)}
							</th>

							{readout.rows.map((row, column) => (
								<td key={row.index ?? column}>{row.values[index]}</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
})
