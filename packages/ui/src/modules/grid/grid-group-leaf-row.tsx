'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { memo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { PaletteColor } from '../../core/recipe/colors'
import { useFocusPanelReturn } from '../../primitives/focus/use-focus-panel-return'
import { MountHold } from '../../primitives/mount'
import { k } from '../../recipes/kata/grid'
import { useGridNavContext, useGridUnselectable } from './context'
import { isDataColumn } from './engine/grid-column/data'
import { GRID_ROLE, NO_PADDING } from './engine/grid-constants'
import type { GridLeaf } from './engine/grid-group/tree'
import { leafHasPanel } from './engine/grid-items/items'
import { isNewRowAddColumn } from './engine/grid-new-row-column'
import { pinnedCellProps } from './engine/grid-pin/styles'
import type { GridIndexedColumn } from './engine/grid-row/cell'
import { cellMarkerAt, cellPropsAt } from './engine/grid-row/cell'
import type { GridTreePlace, GridWindowRowProps } from './engine/grid-row/shell'
import {
	rowClickableClass,
	rowShellProps,
	specialCellClass,
	treeRowProps,
} from './engine/grid-row/shell'
import { fitCellProps } from './engine/grid-sizing/fit-styles'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { cellBody } from './grid-cell-content'
import { GridExpandToggle } from './grid-detail-row'
import type { GridRowsProps } from './grid-row'
import { GridFitBox, GridRowSpecialCell } from './grid-row-special-cell'
import type { GridColumn } from './types'
import { useGridRevealHold } from './use-grid-reveal-hold'

/** Props for {@link GridGroupLeafRow}. @internal */
type GridGroupLeafRowProps<T> = {
	/** Whether the row's group is expanded: drives the open/collapsed reveal and hides it from AT when closed. */
	expanded: boolean
	/** The row's 0-based place in the view, which a cursor cell reads (see {@link GridIndexedColumn}). */
	rowIndex: number
	/** The visible columns, in render order. */
	columns: GridColumn<T>[]
	row: T
	rowKey: string | number
	selected: boolean
	toggleRow: (key: string | number, span?: boolean) => void
	selectable: boolean
	rowLabel?: string
	/** Whether the row shows its loading state, from {@link GridRowsProps.isRowLoading}. @defaultValue false */
	loading?: boolean
	/** The class of the row, from {@link GridRowsProps.rowClassName}. */
	className?: string
	/** The group's overlay color, coloring each leaf's leading rail; `undefined` keeps it neutral. */
	color?: PaletteColor
	/**
	 * Whether an open leaf mounts at the closed track and then opens over the
	 * transition. A windowed body sets it on the leaves that fit in one viewport
	 * when their group expands. A leaf that is already mounted ignores it.
	 * @defaultValue false
	 */
	enter?: boolean
	/**
	 * The row's level in a treegrid, which the treegrid exposes as `aria-level`.
	 * A leaf under a group header is at level 2. A leaf of a headerless leading
	 * run of a manual grouping is at level 1.
	 */
	level?: number
} & GridLeafDetail &
	GridTreePlace &
	Pick<
		GridRowsProps<T>,
		'onRowClick' | 'onCellClick' | 'onRowDoubleClick' | 'onCellDoubleClick' | 'truncate' | 'pinning'
	> &
	GridWindowRowProps

/**
 * The master-detail state of a leaf, which an {@link GridColumn.expander} cell
 * reads as a flat row reads it (see `GridRowProps`). Each is a primitive or a
 * stable function, so the memoized leaf holds. @internal
 */
type GridLeafDetail = {
	/** Whether the leaf's detail panel is open. @defaultValue false */
	detailExpanded?: boolean
	/** Whether the leaf has a detail panel. @defaultValue false */
	rowExpandable?: boolean
	/** Opens or closes the panel of a row, by its key. */
	toggleExpand?: (key: string | number) => void
	/** The id of the leaf's open panel, for the expander's `aria-controls`. */
	detailPanelId?: string
}

/** Resolves a leaf cell's inner content: an inert grip, the checkbox, the actions, the detail chevron, or the rendered value. @internal */
function leafCellInner<T>(props: GridGroupLeafCellProps<T>): ReactNode {
	const { col, row, rowIndex, rowKey, selected, toggleRow, rowLabel, truncate } = props

	// The Add column of the new-row slot is empty in a leaf row.
	if (isNewRowAddColumn(col.id)) return null

	// The chevron sits in the fit box of a flat row, so the autosizer sizes the
	// column to it.
	if (col.expander) {
		return (
			<GridFitBox col={col}>
				{props.toggleExpand && (
					<GridExpandToggle
						expanded={props.detailExpanded ?? false}
						expandable={props.rowExpandable ?? false}
						rowKey={rowKey}
						rowLabel={rowLabel}
						toggle={props.toggleExpand}
						panelId={props.detailPanelId}
					/>
				)}
			</GridFitBox>
		)
	}

	// Row reorder stands down under grouping, so the leaf gives no sortable and
	// its grip is inert.
	if (col.handle || col.selectable || col.actions) {
		return (
			<GridRowSpecialCell
				col={col}
				row={row}
				rowKey={rowKey}
				selected={selected}
				toggleRow={toggleRow}
				rowLabel={rowLabel}
			/>
		)
	}

	// The column renders the cell as a flat row does.
	return cellBody(col, row, rowIndex, truncate)
}

/** Props for {@link GridGroupLeafCell}. @internal */
type GridGroupLeafCellProps<T> = {
	col: GridIndexedColumn<T>
	row: T
	rowIndex: number
	rowKey: string | number
	selected: boolean
	toggleRow: (key: string | number, span?: boolean) => void
	rowLabel: string | undefined
	truncate: boolean
	pinning: GridColumnPinning | null
	/** Whether this is the row's first cell (it carries the group rail). */
	leading: boolean
	/** The group's overlay color, coloring the leading rail; `undefined` keeps it neutral. */
	color?: PaletteColor
	/** Whether the cell's height reveal renders open: the row's reveal hold, not `expanded`. */
	open: boolean
	/** The 1-based `aria-colindex`, set when the row carries an `aria-rowindex`. */
	ariaColIndex?: number
} & GridLeafDetail

/**
 * One collapsible leaf cell. The `<td>` sits at inline `padding: 0`, so nothing
 * holds it open. Its content nests in a CSS grid whose single row tweens
 * `1fr`↔`0fr` (`data-open`). That is the modern auto-height reveal, which
 * collapses the cell (and so the row) to nothing without JS measurement. `min-h-0` +
 * `overflow-clip` on the clip lets the track shrink past the content; the
 * density padding rides the innermost wrapper so it collapses with the row.
 *
 * @internal
 */
function GridGroupLeafCell<T>(props: GridGroupLeafCellProps<T>) {
	const { col, row, rowIndex, pinning, leading, color, open } = props

	const dataCell = isDataColumn(col)

	const pinned = pinnedCellProps(pinning, col)

	// The width rules of the fit layout, as on a flat row (see `fitCellProps`).
	const fit = fitCellProps(col)

	// The column's own cell props, such as the cursor's id and role, as on a flat row.
	const cellProps = cellPropsAt(col, row, rowIndex)

	return (
		<td
			{...cellProps}
			// Marks a data cell, as on a flat row. The cell menu, the cell click, and
			// the autosizer read it, so a non-data cell carries none.
			data-grid-col={dataCell ? col.id : undefined}
			aria-colindex={props.ariaColIndex}
			// The first cell carries the group's rail, so it runs down the group's
			// leaf rows and joins the header's segment above: in the group's color when
			// the row manager assigns one, else the neutral tint (`k.row.group.rail`).
			className={cn(
				leading && k.row.group.rail[color ?? 'neutral'],
				// The class of a special column, as on a flat row. The reveal wrappers
				// inherit its alignment.
				specialCellClass(col),
				fit.className,
				pinned.className,
				cellProps?.className,
			)}
			style={{ ...fit.style, ...cellProps?.style, ...NO_PADDING, ...pinned.style }}
			data-grid-pin={pinned.pin}
		>
			<div className={cn(k.row.group.reveal.track)} data-open={dataAttr(open)}>
				<div className={cn(k.row.group.reveal.clip)}>
					<div className={cn(k.row.group.reveal.pad)}>{leafCellInner(props)}</div>
				</div>
			</div>
			{/* The active-cell marker of a non-data cell. A data cell renders its own. */}
			{cellMarkerAt(col, rowIndex)}
		</td>
	)
}

/**
 * The element that takes the focus of a leaf whose group closes: the button of
 * the group header, which is above the leaf. In a grid with a cursor, it is the
 * table, because the table is the one tab stop there. @internal
 */
function returnTarget(leaf: HTMLElement): HTMLElement | null {
	const table = leaf.closest('table')

	if (table?.matches(GRID_ROLE)) return table

	let row = leaf.previousElementSibling

	while (row && !row.hasAttribute('data-group-row')) row = row.previousElementSibling

	return row?.querySelector<HTMLElement>('button[aria-expanded]') ?? null
}

/**
 * A collapsible group leaf row: an ordinary `<tr>` whose every cell nests its
 * content in a CSS `grid-template-rows: 1fr↔0fr` reveal (see
 * {@link GridGroupLeafCell}). The row therefore grows and shrinks with its group
 * over a CSS transition. That is reliable in a `<table>` where a JS height tween
 * on a `<td>` is not, and it honors `prefers-reduced-motion` through
 * `motion-reduce`. The row
 * stays mounted whatever the group's expansion; a closed group's leaves are
 * `inert` and hidden from assistive tech. A close with the focus in a leaf, as
 * when the consumer closes a server group, gives the focus back (see
 * {@link returnTarget}). Kept apart from the plain
 * {@link GridRow} so the non-grouped hot path stays untouched.
 *
 * @internal
 */
function GridGroupLeafRowImpl<T>({
	expanded,
	rowIndex,
	columns,
	row,
	rowKey,
	selected,
	toggleRow,
	selectable,
	rowLabel,
	loading = false,
	className,
	onRowClick,
	onCellClick,
	onRowDoubleClick,
	onCellDoubleClick,
	truncate,
	pinning,
	color,
	enter = false,
	level,
	place,
	setSize,
	detailExpanded,
	rowExpandable,
	toggleExpand,
	detailPanelId,
	...windowRow
}: GridGroupLeafRowProps<T>) {
	// The cursor makes a grouped grid a treegrid, which reads the level.
	const tree = useGridNavContext().enabled

	// A row that `isRowSelectable` rejects cannot take the selection, so it states
	// no selected state.
	const unselectable = useGridUnselectable()

	const takesSelection = selectable && !unselectable.has(rowKey)

	// Rests the row once its reveal has shrunk to nothing, so a collapsed group's
	// leaves stop riding the visible commit. A windowed leaf that enters mounts
	// at the closed track and opens over the transition.
	const {
		hold: revealHold,
		open: revealOpen,
		attachRow,
	} = useGridRevealHold(expanded, enter, windowRow.ref)

	const returnRef = useFocusPanelReturn(expanded, returnTarget)

	const rowRef = useComposedRefs<HTMLTableRowElement>(attachRow, returnRef)

	return (
		<MountHold hold={revealHold} name="grid-group-leaf-row">
			<tr
				{...windowRow}
				// The shared row shell: the attributes and the pointer handlers.
				{...rowShellProps({
					columns,
					row,
					rowKey,
					selected,
					selectable: takesSelection,
					onRowClick,
					onCellClick,
					onRowDoubleClick,
					onCellDoubleClick,
				})}
				// A collapsed group's leaves are visually clipped to nothing; take them out
				// of the tab order and the accessibility tree too (WCAG 1.3.1 / 2.4.3).
				// These cover the collapse from its first frame; the hold above covers
				// its cost from the last one, once the reveal has finished shrinking.
				aria-hidden={ariaAttr(!expanded)}
				{...treeRowProps(tree, level, { place, setSize })}
				data-row-index={rowIndex}
				inert={!expanded}
				ref={rowRef}
				// As on a flat row (see `GridRow`).
				className={cn(
					loading && k.row.loading,
					rowClickableClass({ onRowClick, onCellClick, onRowDoubleClick, onCellDoubleClick }),
					className,
				)}
			>
				{columns.map((col, index) => {
					return (
						<GridGroupLeafCell<T>
							key={col.id}
							col={col}
							row={row}
							rowIndex={rowIndex}
							rowKey={rowKey}
							selected={selected}
							toggleRow={toggleRow}
							rowLabel={rowLabel}
							truncate={truncate}
							pinning={pinning}
							leading={index === 0}
							color={color}
							open={revealOpen}
							ariaColIndex={windowRow['aria-rowindex'] !== undefined ? index + 1 : undefined}
							detailExpanded={detailExpanded}
							rowExpandable={rowExpandable}
							toggleExpand={toggleExpand}
							detailPanelId={detailPanelId}
						/>
					)
				})}
			</tr>
		</MountHold>
	)
}

/**
 * Memoized {@link GridGroupLeafRowImpl}. A body render, or a window step, that leaves the leaf's props as they were renders neither the leaf nor its cells, as {@link GridRow} holds a flat row. @internal
 */
export const GridGroupLeafRow = memo(GridGroupLeafRowImpl) as typeof GridGroupLeafRowImpl

/**
 * The {@link GridGroupLeafRow} prop block the client-grouped and manual-grouped
 * bodies share. It is the leaf's identity/selection wiring from the shared body
 * props, plus the caller's expansion state. Under client grouping it also
 * carries the group color.
 *
 * @internal
 */
export function leafRowProps<T>(
	props: GridRowsProps<T>,
	leaf: GridLeaf<T>,
	args: {
		expanded: boolean
		color?: PaletteColor
		/** The leaf's treegrid level. */
		level?: number
	} & GridTreePlace,
): ComponentProps<typeof GridGroupLeafRowImpl<T>> {
	const { expansion } = props

	const rowExpandable = expansion ? leafHasPanel(leaf, expansion) : false

	const detailExpanded = rowExpandable && (expansion?.expanded.has(leaf.key) ?? false)

	return {
		expanded: args.expanded,
		columns: props.visibleColumns,
		row: leaf.row,
		rowIndex: props.rowIndexMap.get(leaf.row) ?? -1,
		rowKey: leaf.key,
		selected: props.selection.has(leaf.key),
		toggleRow: props.toggleRow,
		selectable: props.selectable,
		rowLabel: props.rowLabel?.(leaf.row),
		loading: props.isRowLoading?.(leaf.row) ?? false,
		className: props.rowClassName?.(leaf.row),
		onRowClick: props.onRowClick,
		onCellClick: props.onCellClick,
		onRowDoubleClick: props.onRowDoubleClick,
		onCellDoubleClick: props.onCellDoubleClick,
		truncate: props.truncate,
		pinning: props.pinning,
		color: args.color,
		level: args.level,
		place: args.place,
		setSize: args.setSize,
		detailExpanded,
		rowExpandable,
		toggleExpand: expansion?.toggle,
		// The expander names the panel of an open leaf only, as on a flat row.
		detailPanelId: expansion && detailExpanded ? expansion.panelId(leaf.key) : undefined,
	}
}
