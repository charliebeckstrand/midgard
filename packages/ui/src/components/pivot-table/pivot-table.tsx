import type { ReactNode } from 'react'
import { IntlMessage } from '../../primitives/intl/intl-message'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { hasContent } from '../../utilities/children'
import type { TableProps } from '../table'
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeader, TableRow } from '../table'
import { pivot } from './pivot-table-pivot'
import { PivotTableValue } from './pivot-table-value'
import type { PivotAggregation, PivotTableKeys } from './types'

const messages = defineMessages({
	total: {
		id: 'ui.pivotTable.total',
		defaultMessage: 'Total',
		description: 'The header of the column and of the row that hold the totals of a pivot table.',
	},
})

/** Which totals a {@link PivotTable} renders: row totals, column totals, both, or none. */
export type PivotTotals = 'row' | 'col' | 'both' | 'none'

/**
 * Props for {@link PivotTable}: the props of {@link Table}, without `children`,
 * plus the pivot props. The root `<div>`, which is the scroll container, takes
 * the rest, as in {@link Table}. `tableProps` goes to the `<table>` element.
 *
 * @typeParam T - The shape of each source row.
 */
export type PivotTableProps<T> = Omit<TableProps, 'children'> & {
	/** Source rows to pivot. */
	rows: readonly T[]
	/** Fields that identify the row, column, and value dimension of the pivot. */
	keys: PivotTableKeys<T>
	/** How to aggregate the value field within a (row × column) group. @defaultValue 'sum' */
	aggregation?: PivotAggregation
	/** Formats the value of each cell. @defaultValue up to two fraction digits in the `<LocaleProvider>` locale, so a whole number prints with no fraction. */
	formatValue?: (value: number) => ReactNode
	/** Label for the row-dimension column. Without it, the corner cell is an empty `<td>`, not a header. */
	rowHeader?: ReactNode
	/** Which totals to render. @defaultValue 'none' */
	totals?: PivotTotals
	/** Explicit ordering of row values. Extras in `rows` are appended. */
	rowOrder?: readonly string[]
	/** Explicit ordering of column values. Extras in `rows` are appended. */
	columnOrder?: readonly string[]
	/** Rendered when no source rows match a (row × column) group. @defaultValue '—' */
	emptyCell?: ReactNode
	/**
	 * Accessible name for the table: a caption-equivalent for a dense pivot. Optional; a native `<table>` is valid unnamed.
	 * To name the table from a visible heading, put `aria-labelledby` in `tableProps`.
	 */
	'aria-label'?: string
}

/**
 * A table that groups and totals data on two axes. It groups `rows` by
 * `(row × column)` `keys` and aggregates the value field into each cell,
 * optionally rendering row/column totals. Renders over {@link Table}.
 *
 * @remarks
 * The numbers align to the inline end, so they follow the text direction. A
 * row header keeps one line, and a table that is too wide scrolls.
 *
 * Static leaf: renders in React Server Components, and computes the pivot
 * there. The label of a total and each value with no `formatValue` are client
 * leaves, which read the `LocaleProvider`. A `formatValue` runs where the
 * table renders, so a server module that gives it ships no client leaf for a
 * value.
 *
 * @typeParam T - The shape of each source row.
 */
export function PivotTable<T>({
	rows,
	keys,
	aggregation = 'sum',
	formatValue,
	rowHeader,
	totals = 'none',
	rowOrder,
	columnOrder,
	emptyCell = '—',
	size,
	outline,
	striped,
	hover,
	bleed,
	className,
	tableProps,
	'aria-label': ariaLabel,
	...props
}: PivotTableProps<T>) {
	const { rowKeys, columnKeys, cells, rowTotals, columnTotals, grandTotal } = pivot(rows, keys, {
		aggregation,
		rowOrder,
		columnOrder,
	})

	const totalLabel = <IntlMessage message={messages.total} />

	const showRowTotals = totals === 'row' || totals === 'both'
	const showColumnTotals = totals === 'col' || totals === 'both'

	/** The text of a cell or a total: `emptyCell` when its group holds no values. */
	const show = (value: number | undefined): ReactNode => {
		if (value === undefined) return emptyCell

		return formatValue ? formatValue(value) : <PivotTableValue value={value} />
	}

	return (
		<Table
			{...props}
			className={className}
			size={size}
			outline={outline}
			striped={striped}
			hover={hover}
			bleed={bleed}
			tableProps={{ 'data-slot': 'pivot-table', 'aria-label': ariaLabel, ...tableProps }}
		>
			<TableHead>
				<TableRow>
					{/* An empty `<th>` is a header with no text (axe empty-table-header), so
					    the corner without a `rowHeader` is a `<td>`. */}
					{hasContent(rowHeader) ? (
						<TableHeader scope="col">{rowHeader}</TableHeader>
					) : (
						<TableCell />
					)}
					{columnKeys.map((column) => (
						<TableHeader key={column} scope="col" className="text-end">
							{column}
						</TableHeader>
					))}
					{showRowTotals && (
						<TableHeader scope="col" className="text-end">
							{totalLabel}
						</TableHeader>
					)}
				</TableRow>
			</TableHead>
			<TableBody>
				{rowKeys.map((rowKey) => {
					const rowCells = cells.get(rowKey)

					return (
						<TableRow key={rowKey}>
							<TableHeader scope="row" className="font-medium whitespace-nowrap">
								{rowKey}
							</TableHeader>
							{columnKeys.map((column) => {
								return (
									<TableCell key={column} className="text-end tabular-nums">
										{show(rowCells?.get(column))}
									</TableCell>
								)
							})}
							{showRowTotals && (
								<TableCell className="text-end font-semibold tabular-nums">
									{show(rowTotals.get(rowKey))}
								</TableCell>
							)}
						</TableRow>
					)
				})}
			</TableBody>
			{showColumnTotals && (
				<TableFoot>
					<TableRow className="font-semibold">
						{/* The header recipe sets its own weight, so the row weight does not reach it. */}
						<TableHeader scope="row" className="font-semibold whitespace-nowrap">
							{totalLabel}
						</TableHeader>
						{columnKeys.map((column, index) => (
							<TableCell key={column} className="text-end tabular-nums">
								{show(columnTotals[index])}
							</TableCell>
						))}
						{showRowTotals && (
							<TableCell className="text-end tabular-nums">{show(grandTotal)}</TableCell>
						)}
					</TableRow>
				</TableFoot>
			)}
		</Table>
	)
}
