'use client'

import type { ReactElement } from 'react'
import { memo, use } from 'react'
import { TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import * as m from '../../primitives/motion/motion-elements'
import { k } from '../../recipes/kata/grid'
import { noop } from '../../utilities/noop'
import { GridReorderKitContext, useGridPhone, useGridUnselectable } from './context'
import type { GridDetailExpansion } from './engine/grid-group/resolve'
import { detailOpen } from './engine/grid-items/items'
import { isNewRowAddColumn } from './engine/grid-new-row-column'
import { phoneCellClass, phoneOwnClass, phoneRowClass } from './engine/grid-phone'
import { pinnedCellProps } from './engine/grid-pin/styles'
import type { GridCellClick, GridRowClick } from './engine/grid-row/cell'
import { cellMarkerAt, cellPropsAt, cellRowIndex } from './engine/grid-row/cell'
import type { GridWindowRowProps } from './engine/grid-row/shell'
import { rowClickableClass, rowShellProps, specialCellClass } from './engine/grid-row/shell'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { GridDataCell } from './grid-data-cell'
import { GridExpandToggle } from './grid-detail-row'
import type { GridRowSortable } from './grid-row-special-cell'
import { GridFitBox, GridRowSpecialCell } from './grid-row-special-cell'
import type { GridColumn } from './types'

/**
 * Per-row wiring shared by each Grid body, with or without a window: the
 * row/key/column sources and the flags every {@link GridRow} reads. A body
 * renders its data rows through {@link renderRow}.
 *
 * @internal
 */
export type GridRowsProps<T> = {
	rows: readonly T[]
	rowKeys: (string | number)[]
	/**
	 * Each row's 0-based place in the view, while the cursor is on (empty
	 * otherwise). A grouped leaf reads it: the body order of its group can
	 * differ from the view order, and its cells key their cursor id on it.
	 */
	rowIndexMap: ReadonlyMap<T, number>
	/** Visible columns, in display order: each row renders its cells straight from these, and the loading/empty/spacer rows span them. */
	visibleColumns: GridColumn<T>[]
	isRowLoading?: (row: T) => boolean
	rowClassName?: (row: T) => string | undefined
	rowLabel?: (row: T) => string
	/** Stable per-row click handler; rows are inert when omitted. */
	onRowClick?: GridRowClick<T>
	/** Stable data-cell click handler, fired ahead of {@link GridRowsProps.onRowClick} on the same click. */
	onCellClick?: GridCellClick<T>
	/** Stable per-row double-click handler. */
	onRowDoubleClick?: GridRowClick<T>
	/** Stable data-cell double-click handler, fired ahead of {@link GridRowsProps.onRowDoubleClick}. */
	onCellDoubleClick?: GridCellClick<T>
	selection: Set<string | number>
	toggleRow: (key: string | number, span?: boolean) => void
	/** Whether the grid renders a selection column, so each row exposes its `aria-selected` state. */
	selectable: boolean
	/** Renders each non-pinned data cell as a reordering cell that follows its header's shift through a CSS variable. */
	reorderable: boolean
	/**
	 * Whether rows are drag-reorderable right now. When true each row renders as a
	 * vertical sortable ({@link GridReorderableRow}) and its drag-handle column's
	 * grip is live. When false the grip (if any) is inert.
	 *
	 * @defaultValue false
	 */
	rowReorderActive: boolean
	/**
	 * Animate rows sliding to their sorted places: a Framer `layout` (FLIP) glide
	 * over each row's position change when a sort reorders the plain body. Resolved
	 * by {@link GridData}: opted in through {@link GridSortOptions.animate} and already
	 * stood down under virtualization, grouping, sections, and master-detail,
	 * so a row honors it directly. @defaultValue false
	 */
	animateSortRows?: boolean
	/**
	 * The live reduced-motion preference. A sort-animated row keeps its element
	 * and moves to its new place with no glide. @defaultValue false
	 */
	reduceMotion?: boolean
	/** Truncate overflowing cell content with an ellipsis and an on-hover tooltip. */
	truncate: boolean
	/** Frozen-column controls; pinned cells stick to an edge. `null` when none. */
	pinning: GridColumnPinning | null
	/** Under grid semantics (virtualization, pagination, or the navigable cursor), rows carry global `aria-rowindex`. */
	gridSemantics: boolean
	/** Global row-index base added to each rendered row's index: the page offset, plus one when a band row shows, plus one for a new-row slot at the top. */
	rowIndexOffset: number
	/**
	 * Master-detail wiring, or `null` when the grid isn't expandable: the
	 * expanded-key set, the per-row expandability predicate, the stable toggle,
	 * and the detail renderer. {@link renderRow} reads it to drive each
	 * expander cell and to append the detail panel row.
	 */
	expansion?: GridDetailExpansion<T> | null
}

/**
 * The window props of a data row, and its stripe parity. Its `aria-rowindex`
 * comes from `rowIndex`, which also sets the cell indexes. @internal
 */
type GridRowWindowProps = Pick<GridWindowRowProps, 'ref' | 'data-index' | 'data-stripe'>

/**
 * Renders one data row of a flat or a master-detail body through
 * {@link GridRow}, resolving its cells and per-row flags from the shared body
 * wiring. `key` is the key of the row, and `place.key` is the React key of its
 * item. `rowIndex` is the 1-based aria
 * position. It is set only under grid semantics. `windowRow` is the measure
 * ref and the index of a windowed row. The panel of a master-detail row is an
 * item of its own (see `gridItems`).
 *
 * @internal
 */
export function renderRow<T>(
	props: GridRowsProps<T>,
	row: T,
	key: string | number,
	dataRowIndex: number,
	place: { key: string; rowIndex: number | undefined; windowRow: GridRowWindowProps },
): ReactElement {
	// Master-detail state for this row: whether it can expand and whether it is
	// open. Both flow to the row as primitives so the memoized row still holds.
	const expandable = props.expansion?.isRowExpandable(row) ?? false

	const expanded = props.expansion ? detailOpen(row, key, props.expansion) : false

	const rowProps = {
		columns: props.visibleColumns,
		row,
		rowKey: key,
		loading: props.isRowLoading?.(row) ?? false,
		className: props.rowClassName?.(row),
		rowLabel: props.rowLabel?.(row),
		onRowClick: props.onRowClick,
		onCellClick: props.onCellClick,
		onRowDoubleClick: props.onRowDoubleClick,
		onCellDoubleClick: props.onCellDoubleClick,
		selected: props.selection.has(key),
		toggleRow: props.toggleRow,
		selectable: props.selectable,
		reorderable: props.reorderable,
		truncate: props.truncate,
		pinning: props.pinning,
		animateSortRows: props.animateSortRows,
		reduceMotion: props.reduceMotion,
		// The place is -1 when nothing reads it, as for a cell (`cellRowIndex`), so
		// that the memoized row holds when a sort moves it. The editing lookups
		// and the cursor cells occur only under grid semantics.
		dataRowIndex: props.gridSemantics || props.animateSortRows ? dataRowIndex : -1,
		rowIndex: place.rowIndex,
		expanded,
		rowExpandable: expandable,
		toggleExpand: props.expansion?.toggle,
		// The expander names the panel of an open row only. A body without a
		// window holds a closed panel in a hidden Activity, which the server does
		// not render.
		detailPanelId: props.expansion && expanded ? props.expansion.panelId(key) : undefined,
		...place.windowRow,
	} satisfies GridRowProps<T>

	// A row-reorderable grid renders each row as a vertical dnd-kit sortable; the
	// plain memoized row otherwise (its drag-handle cell, if any, stays inert).
	return props.rowReorderActive ? (
		<GridReorderableRow<T> key={place.key} {...rowProps} />
	) : (
		<GridRow<T> key={place.key} {...rowProps} />
	)
}

/** Props for {@link GridRow}. @internal */
export type GridRowProps<T> = {
	row: T
	rowKey: string | number
	/**
	 * The visible columns, in display order. The row renders one cell per entry
	 * straight from the column's declaration (`cell` / `selectable` / `actions` /
	 * …). No engine row or cell objects sit in between. That layer once forced a
	 * `Row` per data row on grids no transform had touched. Passed in (not
	 * derived) so the memoized row re-renders when the visible set changes.
	 */
	columns: GridColumn<T>[]
	loading: boolean
	className: string | undefined
	/** Human-readable name for the selection checkbox ("Select {label}"); falls back to the row key. */
	rowLabel?: string
	/**
	 * This row's selected state. Passed as a prop, not read from context;
	 * `memo` re-renders only this row when its selection flips.
	 */
	selected: boolean
	/** Stable reference from the selection hook, safe to pass through `memo`. */
	toggleRow: (key: string | number, span?: boolean) => void
	/**
	 * Whether the grid renders a selection column. When true the row's `<tr>`
	 * carries `aria-selected`; a grid with no selection column omits it rather
	 * than asserting selectability on rows that can't be selected.
	 */
	selectable: boolean
	/**
	 * When true, each non-pinned data cell renders as a reordering cell. It follows
	 * its header's shift through a CSS variable, so the whole column drags as one.
	 * @defaultValue false
	 */
	reorderable?: boolean
	/**
	 * Truncate overflowing cell content to one line with an ellipsis and a
	 * tooltip; a column's {@link GridColumn.cellTooltip} customizes or disables
	 * the tooltip.
	 */
	truncate: boolean
	/** Invoked when the row is clicked or activated by keyboard; `undefined` makes the row inert. */
	onRowClick?: GridRowClick<T>
	/** Invoked when one of the row's data cells is clicked, ahead of {@link GridRowProps.onRowClick}. */
	onCellClick?: GridCellClick<T>
	/** Invoked when the row is double-clicked. */
	onRowDoubleClick?: GridRowClick<T>
	/** Invoked when one of the row's data cells is double-clicked, ahead of {@link GridRowProps.onRowDoubleClick}. */
	onCellDoubleClick?: GridCellClick<T>
	/**
	 * 1-based position in the full row set (header = 1, or 2 below a band row).
	 * A new-row slot at the top of the body takes the place after the header, so
	 * the first data row comes one place later. Set under grid semantics:
	 * virtualization, pagination, or the navigable cursor. Assistive tech then
	 * reports position in the full set, not the rendered slice. Omitted for a
	 * plain, whole-set table.
	 */
	rowIndex?: number
	/**
	 * 0-based index into the full `rows` array, surfaced as `data-row-index`.
	 * Keyboard bridges resolve a `<tr>` to its data row through it; under
	 * virtualization, spacer rows and windowing make physical DOM position
	 * diverge from data order. The sort animation also reads it. A row with no
	 * grid semantics and no sort animation gets -1, so that a sort does not
	 * render it again.
	 */
	dataRowIndex: number
	/** Frozen-column controls; pinned cells stick to an edge over the scrolling ones. `null` when none. */
	pinning: GridColumnPinning | null
	/**
	 * dnd-kit sortable bindings when this row is a live drag-reorder node (set by
	 * {@link GridReorderableRow}). `undefined` for a plain row, whose drag-handle
	 * cell (if any) then renders an inert grip.
	 *
	 * @internal
	 */
	sortable?: GridRowSortable
	/**
	 * Whether this row animates to its sorted place (a Framer `layout` FLIP) when
	 * a sort reorders it. Ignored on a drag-reorder node
	 * ({@link GridRowProps.sortable}), which drives its own transform. Threaded
	 * from {@link GridRowsProps.animateSortRows}.
	 * @defaultValue false
	 */
	animateSortRows?: boolean
	/** The live reduced-motion preference; see {@link GridRowsProps.reduceMotion}. @defaultValue false */
	reduceMotion?: boolean
	/**
	 * This row's master-detail open state, read by an {@link GridColumn.expander}
	 * cell's chevron. @defaultValue false
	 */
	expanded?: boolean
	/**
	 * Whether this row can expand: a grid with an `expandable` binding and a row
	 * the binding accepts. An expander cell on a row this rejects stays a quiet
	 * rail. Passed as a primitive (not an object) so the memoized row holds.
	 * @defaultValue false
	 */
	rowExpandable?: boolean
	/** Stable master-detail toggle from the expansion hook; safe through `memo`. @internal */
	toggleExpand?: (key: string | number) => void
	/** The id of the row's mounted detail panel, for the expander's `aria-controls`. */
	detailPanelId?: string
} & GridRowWindowProps

/**
 * A `TableRow` that can carry Framer's `layout` prop. A sort-animated row thus
 * FLIPs from its old slot to its new one when a sort reorders it (see
 * {@link GridRowProps.animateSortRows}). `m.create` wraps the primitive
 * rather than a bare `m.tr` so the row keeps `TableRow`'s base styling and
 * `data-slot`. @internal
 */
const MotionTableRow = m.create(TableRow)

/**
 * One data row: maps `columns` to cells: drag handle, selection checkbox,
 * expander, actions, or `cell` content.
 *
 * @internal
 */
export function GridRowImpl<T>({
	row,
	rowKey,
	columns,
	loading,
	className,
	rowLabel,
	selected,
	toggleRow,
	selectable,
	reorderable = false,
	truncate,
	onRowClick,
	onCellClick,
	onRowDoubleClick,
	onCellDoubleClick,
	rowIndex,
	dataRowIndex,
	pinning,
	sortable,
	animateSortRows = false,
	reduceMotion = false,
	expanded = false,
	rowExpandable = false,
	toggleExpand,
	detailPanelId,
	ref,
	'data-index': dataIndex,
	'data-stripe': stripe,
}: GridRowProps<T>) {
	// A sort-animated row renders through `MotionTableRow`, so Framer's `layout`
	// FLIPs it from its old slot to its new one when a sort reorders the rows. A
	// drag-reorder node (`sortable`) never animates: it drives its own dnd-kit
	// transform, and row reorder is gated to unsorted grids anyway. The flag does
	// not change with the reduced-motion preference, so the element type holds.
	const animate = animateSortRows && sortable == null

	// A row that `isRowSelectable` rejects cannot take the selection, so it states
	// no selected state.
	const unselectable = useGridUnselectable()

	const takesSelection = selectable && !unselectable.has(rowKey)

	const phone = useGridPhone()

	// One element, chosen per row. Only a motion row gets the motion props: React
	// rejects an unknown camelCase prop on a DOM element, even an undefined one.
	const Row = (animate ? MotionTableRow : TableRow) as typeof MotionTableRow

	// Under reduced motion the row moves with no glide. `layoutDependency` limits
	// the measure to a render that moves the row: a selection or an edit
	// re-renders the row in place, and needs no measure.
	const motionProps = animate && {
		layout: reduceMotion ? false : ('position' as const),
		layoutDependency: dataRowIndex,
		transition: k.motion.sort,
	}

	return (
		<Row
			{...motionProps}
			// The `<tr>` is the row's dnd-kit sortable node when reorderable; its
			// transform/transition ride the inline style, and `data-dragging` lifts it.
			// A windowed master-detail body measures the row. Row reorder, which
			// owns the node ref of a sortable row, stands down under a window.
			ref={sortable?.setNodeRef ?? ref}
			data-index={dataIndex}
			data-stripe={stripe}
			style={sortable?.style}
			data-dragging={dataAttr(sortable?.dragging)}
			// The shared row shell: identifying/state attributes, pointer handlers
			// (cell-level first, then row-level), and Enter / Space activation gated
			// to the row itself (see `rowShellProps`).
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
			data-row-index={dataRowIndex}
			aria-rowindex={rowIndex}
			// A clickable row carries the pointer cursor (see `k.row.clickable`); its
			// hover wash is the shared `<Table hover>` variant
			// that `GridData` enables for any row- or cell-level click handler.
			// The phone layout changes the display of the row, and a browser can then
			// drop the role that the element has.
			role={phone ? 'row' : undefined}
			className={cn(
				phoneRowClass(phone),
				loading && k.row.loading,
				rowClickableClass({ onRowClick, onCellClick, onRowDoubleClick, onCellDoubleClick }),
				sortable && k.row.reorder.dragging,
				className,
			)}
		>
			{columns.map((col, index) => {
				// Cell column indices accompany `aria-rowindex`, which grid semantics
				// set (rowIndex is only set then).
				const ariaColIndex = rowIndex !== undefined ? index + 1 : undefined

				const specialClass = specialCellClass(col)

				if (specialClass) {
					const pinned = pinnedCellProps(pinning, col)

					// The cursor's id, role, and seat, when the grid has a cursor.
					const cursorProps = cellPropsAt(col, row, dataRowIndex)

					return (
						<TableCell
							key={col.id}
							role={phone ? 'cell' : undefined}
							{...cursorProps}
							aria-colindex={ariaColIndex}
							className={cn(
								specialClass,
								phoneOwnClass(col, phone),
								pinned.className,
								cursorProps?.className,
								phoneCellClass(col, phone, pinned.pin !== undefined),
							)}
							style={{ ...cursorProps?.style, ...pinned.style }}
							data-grid-pin={pinned.pin}
						>
							{col.expander ? (
								<GridFitBox col={col}>
									{toggleExpand && (
										<GridExpandToggle
											expanded={expanded}
											expandable={rowExpandable}
											rowKey={rowKey}
											rowLabel={rowLabel}
											toggle={toggleExpand}
											panelId={detailPanelId}
										/>
									)}
								</GridFitBox>
							) : (
								<GridRowSpecialCell
									col={col}
									row={row}
									rowKey={rowKey}
									selected={selected}
									toggleRow={toggleRow}
									rowLabel={rowLabel}
									sortable={sortable}
								/>
							)}
							{cellMarkerAt(col, dataRowIndex)}
						</TableCell>
					)
				}

				// The Add column of the new-row slot is empty in a data row, so its
				// cell reads no editing session.
				if (isNewRowAddColumn(col.id)) {
					const cursorProps = cellPropsAt(col, row, dataRowIndex)

					return (
						<TableCell
							key={col.id}
							{...cursorProps}
							aria-colindex={ariaColIndex}
							className={cn(k.cell.actions, cursorProps?.className)}
						>
							{cellMarkerAt(col, dataRowIndex)}
						</TableCell>
					)
				}

				return (
					<GridDataCell<T>
						key={col.id}
						col={col}
						row={row}
						rowIndex={cellRowIndex(col, dataRowIndex)}
						ariaColIndex={ariaColIndex}
						columnIndex={index}
						reorderable={reorderable}
						truncate={truncate}
						pinning={pinning}
					/>
				)
			})}
			{phone?.lead && (
				// Last in the row, because the rules of an `outline` table select the first
				// cell. The role is that of the other cells, which a cursor changes.
				<TableCell
					role={(columns[0] && cellPropsAt(columns[0], row, dataRowIndex)?.role) ?? 'cell'}
					className={cn(k.phone.lead.cell)}
				>
					<div className={cn(k.phone.lead.box, k.phone.lead.size[phone.leadSize].box)}>
						{phone.lead(row as never)}
					</div>
				</TableCell>
			)}
		</Row>
	)
}

/** Memoized {@link GridRowImpl}; re-renders a row only when its own props change. @internal */
export const GridRow = memo(GridRowImpl) as typeof GridRowImpl

/** The style of a row at rest. @internal */
const REST_STYLE = {}

/**
 * The bindings of a row before the drag and drop module is loaded: a row at
 * rest, which no drag can start. Its grip has the layout of a live grip.
 *
 * @internal
 */
const STATIC_ROW_SORTABLE: GridRowSortable = {
	setNodeRef: noop,
	setActivatorNodeRef: noop,
	attributes: undefined,
	listeners: undefined,
	style: REST_STYLE,
	dragging: false,
}

/**
 * A drag-reorderable body row. It renders the sortable row of the drag and drop
 * module when that module is loaded (see {@link GridReorderKitContext}), else
 * the same row at rest, with the same layout.
 *
 * @internal
 */
function GridReorderableRowImpl<T>(props: GridRowProps<T>) {
	const kit = use(GridReorderKitContext)

	if (kit) return <kit.SortableRow<T> {...props} />

	return <GridRowImpl<T> {...props} sortable={STATIC_ROW_SORTABLE} />
}

/** Memoized {@link GridReorderableRowImpl}. @internal */
const GridReorderableRow = memo(GridReorderableRowImpl) as typeof GridReorderableRowImpl
