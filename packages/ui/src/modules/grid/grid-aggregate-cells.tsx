'use client'

import { TableCell } from '../../components/table'
import { cn } from '../../core/cn'
import { useLocale } from '../../providers/locale/context'
import { k } from '../../recipes/kata/grid'
import { renderAggregate } from './engine/grid-aggregate'
import { NO_ROWS } from './engine/grid-constants'
import { pinnedCellProps } from './engine/grid-pin/styles'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import type { GridColumn } from './types'

/** Props for {@link GridAggregateCells}. @internal */
type GridAggregateCellsProps<T> = {
	/** The visible columns, in render order. */
	columns: GridColumn<T>[]
	/** The rows behind the aggregates; omitted on the manual path. */
	rows?: readonly T[]
	/** A manual group-header row carrying backend aggregates, read instead of computing over rows. */
	headerRow?: T
	/** The first column index to render: the cells after the row's label span. */
	from: number
	/**
	 * Renders the cells without figures. An expanded group header whose total row shows them takes it, so each figure shows once.
	 * @defaultValue false
	 */
	blank?: boolean
	/** Frozen-column controls, so a pinned column's figure sticks like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
}

/**
 * The aggregate cells after an aggregate row's label span: one `<td>` per
 * remaining visible column. Each cell carries the column's aggregate where it
 * declares one and stays empty otherwise, so every figure sits under its own
 * column. A `blank` row keeps its cells, so the columns stay aligned, but
 * shows no figures. A frozen column's cell carries the sticky chrome of its
 * data cells (see {@link pinnedCellProps}), so its figure stays under its
 * header. Each cell carries `data-grid-aggregate`, so a measurement pass does
 * not count it as a cell of a data row (see `measureColumns`).
 * Shared by the client group header, the manual group header (which reads its
 * backend figures off `headerRow`), and the grand-total row.
 *
 * @internal
 */
export function GridAggregateCells<T>({
	columns,
	rows = NO_ROWS,
	headerRow,
	from,
	blank = false,
	pinning,
}: GridAggregateCellsProps<T>) {
	const { locale } = useLocale()

	return columns.slice(from).map((column) => {
		const pinned = pinnedCellProps(pinning, column)

		return (
			<TableCell
				key={column.id}
				data-grid-col={column.id}
				data-grid-aggregate=""
				className={cn(k.aggregate.cell, pinned.className)}
				style={pinned.style}
				data-grid-pin={pinned.pin}
			>
				{blank ? null : renderAggregate(column, rows, locale, headerRow)}
			</TableCell>
		)
	})
}

/**
 * The figure of the first column, inside the label cell of an aggregate row. The
 * label takes the cell of the first column, so a first column with an aggregate
 * has no cell of its own there. The figure thus follows the label. It renders
 * nothing when the first column has no aggregate.
 *
 * @internal
 */
export function GridLabelAggregate<T>({
	columns,
	rows = NO_ROWS,
	headerRow,
}: Pick<GridAggregateCellsProps<T>, 'columns' | 'rows' | 'headerRow'>) {
	const { locale } = useLocale()

	const column = columns[0]

	if (column?.aggregate === undefined) return null

	return (
		<>
			{/* The space keeps the label and the figure apart in the text of the cell. */}{' '}
			<span data-slot="grid-label-aggregate" className={cn(k.aggregate.cell, k.aggregate.lead)}>
				{renderAggregate(column, rows, locale, headerRow)}
			</span>
		</>
	)
}
