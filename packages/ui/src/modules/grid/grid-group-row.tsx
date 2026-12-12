'use client'
import { memo } from 'react'
import { TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { PaletteColor } from '../../core/recipe/colors'
import { k } from '../../recipes/kata/grid'
import { useGridNavContext } from './context'
import { aggregateLabelSpan, hasAggregation } from './engine/grid-aggregate'
import { pinnedSpanProps } from './engine/grid-pin/styles'
import type { GridTreePlace, GridWindowRowProps } from './engine/grid-row/shell'
import { treeRowProps } from './engine/grid-row/shell'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { GridAggregateCells } from './grid-aggregate-cells'
import type { GridGroupBy } from './grid-data-types'
import { GridGroupDisclosure } from './grid-group-disclosure'
import { GridNavCell } from './grid-nav-cell'
import { GridSkeletonCells } from './grid-skeleton-cells'
import type { GridColumn } from './types'
import { useGridNavStopProps } from './use-grid-nav-stop-props'

/** Props for {@link GridGroupRow}. @internal */
type GridGroupRowProps<T> = {
	/** The value that the rows of the group share. */
	value: unknown
	/** The count of rows that the label shows. */
	count: number
	/** Whether the group is open. */
	expanded: boolean
	/** The id that {@link GridGroupRowProps.onToggle} receives. */
	id: string | number
	/** Opens or closes a group, by its id. */
	onToggle: (id: string | number) => void
	/** The key of the header in the order of the cursor (see `cursorRows`). */
	navKey: string
	/** The text key of a client group, which the group-header context menu reads. */
	groupKey?: string
	/** The visible columns, in render order: the label span and aggregate cells derive from them. */
	columns: GridColumn<T>[]
	/** The grouped column id, which a `renderHeader` override receives. */
	columnId: string | number
	/** Header-label override; falls back to `value (count)`. */
	renderHeader: GridGroupBy['renderHeader']
	/** The group's overlay color: colors the leading rail; `undefined` leaves it neutral. */
	color?: PaletteColor
	/** The rows of a client group, which give the figures of its aggregated columns. */
	rows?: readonly T[]
	/** The row of a server group, which carries the figures that the backend gives. */
	headerRow?: T
	/** Leaves the figures to the total row of the group. */
	blank?: boolean
	/** Frozen-column controls, so the cells over a pinned column stick like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
} & GridTreePlace &
	GridWindowRowProps

/**
 * A group-header row carrying a bare disclosure button that toggles the group's
 * expansion, for a client group and for a server group alike. The group's
 * shared value and row count (`Developer (3)`) sit at the start. A chevron at
 * the trailing edge points right while collapsed and down while expanded. A
 * {@link GridGroupBy.renderHeader} override replaces the value/count label; the
 * toggle and chevron stay. Without aggregation the row is one full-width cell.
 * Once any column aggregates, the label spans only the columns before the first
 * aggregated one, and each aggregated column carries the group's figure: from
 * `rows` for a client group, or from `headerRow`, the row of the backend, for a
 * server group. A collapsed group therefore still reads its totals off its
 * header. With `blank`, the figures show on the total row of the group. The
 * label span ends at a frozen boundary, so each cell over a frozen column
 * sticks with that column (see `aggregateLabelSpan`).
 *
 * The cursor makes the table a treegrid, and the header one stop of its order
 * at its top level (see `cursorRows`). The keys of the cursor open and close
 * the group.
 *
 * @internal
 */
function GridGroupRowImpl<T>({
	value,
	count,
	expanded,
	id,
	onToggle,
	navKey,
	groupKey,
	columns,
	columnId,
	renderHeader,
	color,
	rows,
	headerRow,
	blank,
	pinning,
	place,
	setSize,
	...windowRow
}: GridGroupRowProps<T>) {
	const aggregated = hasAggregation(columns)

	const span = aggregated ? aggregateLabelSpan(columns, pinning) : columns.length

	const pinned = pinnedSpanProps(pinning, columns.slice(0, span))

	const stopProps = useGridNavStopProps(navKey)

	// The cursor makes a grouped grid a treegrid. The header is its top level.
	const tree = useGridNavContext().enabled

	return (
		<TableRow
			{...windowRow}
			data-group-row
			data-group-key={groupKey}
			data-expanded={dataAttr(expanded)}
			{...treeRowProps(tree, 1, { place, setSize })}
			aria-expanded={tree ? expanded : undefined}
		>
			<TableCell
				{...stopProps}
				colSpan={span}
				className={cn(
					k.row.group.rail[color ?? 'neutral'],
					k.row.group.cell,
					k.nav.cell,
					pinned.className,
				)}
				style={pinned.style}
				data-grid-pin={pinned.pin}
			>
				<GridGroupDisclosure
					value={value}
					count={count}
					columnId={columnId}
					renderHeader={renderHeader}
					expanded={expanded}
					onToggle={() => onToggle(id)}
				/>
				<GridNavCell stop={navKey} />
			</TableCell>

			{aggregated && (
				<GridAggregateCells
					columns={columns}
					rows={rows}
					headerRow={headerRow}
					from={span}
					blank={blank}
					pinning={pinning}
				/>
			)}
		</TableRow>
	)
}

/**
 * Memoized {@link GridGroupRowImpl}. A body render that leaves the header's props as they were does not render it again. @internal
 */
export const GridGroupRow = memo(GridGroupRowImpl) as typeof GridGroupRowImpl

/**
 * A placeholder skeleton row for an expanded server group whose children are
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
export function GridGroupPlaceholderRow<T>({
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
