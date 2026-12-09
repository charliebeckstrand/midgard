'use client'
import { memo } from 'react'
import { TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/grid'
import { useGridNavContext } from './context'
import { aggregateLabelSpan, hasAggregation } from './engine/grid-aggregate'
import { pinnedSpanProps } from './engine/grid-pin/styles'
import type { GridTreePlace, GridWindowRowProps } from './engine/grid-row/shell'
import { treeRowProps } from './engine/grid-row/shell'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { GridAggregateCells } from './grid-aggregate-cells'
import type { GridGroupBy, GridGroupHeaderRow } from './grid-data-types'
import { GridGroupDisclosure } from './grid-group-disclosure'
import { GridNavCell } from './grid-nav-cell'
import { GridSkeletonCells } from './grid-skeleton-cells'
import type { GridColumn } from './types'
import { useGridNavStopProps } from './use-grid-nav-stop-props'

/** Props for {@link GridManualGroupRow}. @internal */
type GridManualGroupRowProps<T> = {
	/** The consumer-supplied group-header row datum, carrying the backend's aggregates. */
	row: T
	/** The row's {@link GridGroupHeaderRow} descriptor: group key, shared value, child count. */
	info: GridGroupHeaderRow
	/** The visible columns, in render order: the label span and aggregate cells derive from them. */
	columns: GridColumn<T>[]
	/** The grouped column id, threaded to a `renderHeader` override's context. */
	columnId: string | number
	/** Header-label override; falls back to `value (count)`. */
	renderHeader: GridGroupBy['renderHeader']
	/** Whether this group is expanded (its key is in the binding's expanded set). */
	expanded: boolean
	/** Toggles the group's expansion through the binding. */
	toggle: (key: string | number) => void
	/** Frozen-column controls, so the cells over a pinned column stick like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
	/** The key of the header in the order of the cursor (see `cursorRows`). */
	navKey: string
} & GridTreePlace &
	GridWindowRowProps

/**
 * A manual-mode group-header row, with the same disclosure chrome as the client
 * {@link GridGroupRow}. The group's value and child count (`Developer (3)`) sit
 * at the start. A chevron at the trailing edge points right while collapsed and
 * down while expanded. Every figure comes
 * from the consumer's row rather than the engine. The label reads the
 * {@link GridGroupHeaderRow} descriptor (the backend's child count), and
 * expansion is the binding's controlled key set. Once any column aggregates,
 * each aggregated column's cell shows the backend value carried on the group row
 * itself. The label span ends at a frozen boundary, so each cell over a frozen
 * column sticks with that column (see `aggregateLabelSpan`).
 *
 * The cursor makes the table a treegrid, and the header one stop of its order
 * (see `cursorRows`), as on a client group header. The keys of the
 * cursor open and close the group.
 *
 * @internal
 */
function GridManualGroupRowImpl<T>({
	row,
	info,
	columns,
	columnId,
	renderHeader,
	expanded,
	toggle,
	pinning,
	navKey,
	place,
	setSize,
	...windowRow
}: GridManualGroupRowProps<T>) {
	const stopProps = useGridNavStopProps(navKey)

	// The cursor makes a manually grouped grid a treegrid. The header is its top level.
	const tree = useGridNavContext().enabled

	const aggregated = hasAggregation(columns)

	const span = aggregated ? aggregateLabelSpan(columns, pinning) : columns.length

	const pinned = pinnedSpanProps(pinning, columns.slice(0, span))

	return (
		<TableRow
			{...windowRow}
			data-group-row
			data-expanded={dataAttr(expanded)}
			{...treeRowProps(tree, 1, { place, setSize })}
			aria-expanded={tree ? expanded : undefined}
		>
			<TableCell
				{...stopProps}
				colSpan={span}
				className={cn(k.row.group.rail.neutral, k.row.group.cell, k.nav.cell, pinned.className)}
				style={pinned.style}
				data-grid-pin={pinned.pin}
			>
				<GridGroupDisclosure
					value={info.value}
					count={info.count}
					columnId={columnId}
					renderHeader={renderHeader}
					expanded={expanded}
					onToggle={() => toggle(info.key)}
				/>
				<GridNavCell stop={navKey} />
			</TableCell>

			{aggregated && (
				<GridAggregateCells columns={columns} headerRow={row} from={span} pinning={pinning} />
			)}
		</TableRow>
	)
}

/**
 * Memoized {@link GridManualGroupRowImpl}. A body render that leaves the header's props as they were does not render it again. @internal
 */
export const GridManualGroupRow = memo(GridManualGroupRowImpl) as typeof GridManualGroupRowImpl

/**
 * A placeholder skeleton row for an expanded manual group whose children are
 * still loading. The group opened the instant its header was toggled, and while
 * the consumer's {@link GridGroupBy.onGroupExpand} fetch is in flight the
 * placeholders fill the gap. Each is one item of the body (see
 * `gridBodyItems`), `min(count, cap)` deep (see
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
