import type { ComponentProps } from 'react'
import { rangeKeys } from '../../utilities/range-keys'
import { TextSkeleton } from '../text'
import { TableBody } from './table-body'
import { TableCell } from './table-cell'
import { TableRow } from './table-row'

/** Props for {@link TableLoading}: the `columns` count per row, the number of placeholder `rows`, and the native `<tbody>` attributes. */
export type TableLoadingProps = Omit<ComponentProps<'tbody'>, 'children'> & {
	/** The number of columns in the table. Each placeholder row has one skeleton cell for each column. */
	columns: number
	/**
	 * The number of placeholder rows.
	 * @defaultValue 2
	 */
	rows?: number
}

/**
 * Placeholder rows for a loading table: one explicit `<TextSkeleton>` per cell.
 * Render in place of {@link TableBody} while data loads.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * The body is `aria-busy`, so assistive technology does not read the hidden
 * skeleton cells as an empty table. The body has no live region, because a
 * `<tbody>` cannot hold one. To announce the load, the page must own a live
 * region.
 */
export function TableLoading({ columns, rows = 2, ...props }: TableLoadingProps) {
	const rowKeys = rangeKeys(rows, 'row')
	const cellKeys = rangeKeys(columns, 'cell')

	return (
		<TableBody {...props} aria-busy>
			{rowKeys.map((rowKey) => (
				<TableRow key={rowKey}>
					{cellKeys.map((cellKey) => (
						<TableCell key={cellKey}>
							<TextSkeleton />
						</TableCell>
					))}
				</TableRow>
			))}
		</TableBody>
	)
}
