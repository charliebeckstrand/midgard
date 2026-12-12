'use client'
import { TableRow } from '../../components/table'
import { k } from '../../recipes/kata/grid'
import type { GridWindowRowProps } from './engine/grid-row/shell'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import type { GridGroupBy } from './grid-data-types'
import { GridSkeletonCells } from './grid-skeleton-cells'
import type { GridColumn } from './types'

/**
 * A placeholder skeleton row for an expanded manual group whose children are
 * still loading. The group opened the instant its header was toggled, and while
 * the consumer's {@link GridGroupBy.onGroupExpand} fetch is in flight the
 * placeholders fill the gap. Each is one item of the body (see
 * `gridItems`), `min(count, cap)` deep (see
 * `MANUAL_GROUP_PLACEHOLDER_ROWS`), so an enormous group shows a brief
 * affordance rather than thousands of rows. Its cells are
 * {@link GridSkeletonCells}, the same silhouette the whole-grid loading body
 * draws, so the children arrive in the shape they load into. It is
 * `aria-hidden` as a transient filler, like the infinite-scroll pending row.
 * The leading cell carries the group rail, so the loading row sits under the
 * group as its children will.
 *
 * @internal
 */
export function GridManualGroupPlaceholderRow<T>({
	columns,
	pinning,
	...windowRow
}: {
	/** The visible columns; each takes one skeleton cell. */
	columns: GridColumn<T>[]
	/** Frozen-column controls, so a pinned column's placeholder sticks like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
} & Pick<GridWindowRowProps, 'ref' | 'data-index'>) {
	return (
		<TableRow {...windowRow} data-group-placeholder aria-hidden="true">
			<GridSkeletonCells
				columns={columns}
				pinning={pinning}
				leadingClassName={k.row.group.rail.neutral}
			/>
		</TableRow>
	)
}
