'use client'

import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { memo, use } from 'react'
import { TableCell } from '../../components/table'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/grid'
import { GridReorderContext, useGridPhone } from './context'
import { phoneCellClass, phoneOwnClass } from './engine/grid-phone'
import { isFrozen } from './engine/grid-pin/overrides'
import { pinnedCellProps } from './engine/grid-pin/styles'
import { columnShiftStyle } from './engine/grid-reorder-compute'
import type { GridIndexedColumn } from './engine/grid-row/cell'
import { cellPropsAt } from './engine/grid-row/cell'
import { fitCellProps } from './engine/grid-sizing/fit-styles'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { cellBody } from './grid-cell-content'

/** Props for {@link GridDataCell}. @internal */
type GridDataCellProps<T> = {
	col: GridIndexedColumn<T>
	row: T
	/**
	 * The row's 0-based place in the view. A cursor cell reads it for its id and
	 * its seat, so a sort or an insert above renders the moved cells again.
	 */
	rowIndex: number
	ariaColIndex: number | undefined
	/** 0-based visible column index, matching the header's, so a reorder drag keys the body shift the same way. */
	columnIndex: number
	reorderable: boolean
	truncate: boolean
	pinning: GridColumnPinning | null
}

/**
 * One data cell: renders the column's `cell` slot directly against the row. It
 * marks the matches of the highlight search, and wraps that in the truncation
 * reveal unless the grid opts out, then in a reorder-aware `<td>`. A column with no `cell` yields null content and stays
 * bare. The direct call (no engine `Cell`, no `flexRender` component boundary)
 * is what lets a body render with no engine row, because the engine builds none.
 *
 * @internal
 */
function GridDataCellImpl<T>({
	col,
	row,
	rowIndex,
	ariaColIndex,
	columnIndex,
	reorderable,
	truncate,
	pinning,
}: GridDataCellProps<T>) {
	const cellProps = cellPropsAt(col, row, rowIndex)

	const content = cellBody(col, row, rowIndex, truncate)

	// The width rules of the fit layout (see `fitCellProps`).
	const fit = fitCellProps(col)

	const phone = useGridPhone()

	if (reorderable && !isFrozen(col)) {
		return (
			<GridReorderableCell
				id={col.id}
				columnIndex={columnIndex}
				ariaColIndex={ariaColIndex}
				className={cn(fit.className, phoneOwnClass(col, phone), col.className)}
				phoneClass={phoneCellClass(col, phone, false)}
				fitStyle={fit.style}
				cellProps={phone ? { role: 'cell', ...cellProps } : cellProps}
			>
				{content}
			</GridReorderableCell>
		)
	}

	// Pinned chrome resolves only on the plain path: the reorderable cell above
	// glides via `columnShiftStyle` and never reads it.
	const pinned = pinnedCellProps(pinning, col)

	return (
		<TableCell
			aria-colindex={ariaColIndex}
			role={phone ? 'cell' : undefined}
			{...cellProps}
			data-grid-col={col.id}
			className={cn(
				fit.className,
				phoneOwnClass(col, phone),
				pinned.className,
				cellProps?.className,
				phoneCellClass(col, phone, pinned.pin !== undefined),
			)}
			style={{ ...fit.style, ...cellProps?.style, ...pinned.style }}
			data-grid-pin={pinned.pin}
		>
			{content}
		</TableCell>
	)
}

/**
 * Memoized {@link GridDataCellImpl}. When a row re-renders, only the cells whose
 * own props (column, row, place in the view, pinning) changed re-render. A row-level change
 * (selection, truncation) therefore doesn't re-run the cell renderer and
 * `cellProps` for every cell in the row. @internal
 */
export const GridDataCell = memo(GridDataCellImpl) as typeof GridDataCellImpl

/** Props for {@link GridReorderableCell}. @internal */
type GridReorderableCellProps = {
	id: string | number
	/** 0-based visible column index keying the CSS-variable shift its header writes. */
	columnIndex: number
	ariaColIndex: number | undefined
	className: string | undefined
	/** The classes of the phone layout (see `phoneCellClass`). */
	phoneClass: string | undefined
	/** The custom properties of the fit layout (see `fitCellProps`). */
	fitStyle: CSSProperties | undefined
	cellProps: Omit<ComponentProps<'td'>, 'children'> | undefined
	children: ReactNode
}

/**
 * Body cell for a reordering column. It no longer registers a sortable of its
 * own: that put the column's header id on every body row, a duplicate-id churn
 * dnd-kit re-measures over. Instead the whole column glides via the CSS variable
 * its header writes (see {@link columnShiftStyle}). This cell only reflects
 * the dragged-column lift from {@link GridReorderContext}, a value that
 * flips just at drag start and end. A drag therefore re-renders it twice, never per move.
 *
 * It has no `memo`. Its `children` and `cellProps` are new on each render of
 * the memoized {@link GridDataCell}, so a `memo` could never hold.
 *
 * @internal
 */
function GridReorderableCell({
	id,
	columnIndex,
	ariaColIndex,
	className,
	phoneClass,
	fitStyle,
	cellProps,
	children,
}: GridReorderableCellProps) {
	const dragging = use(GridReorderContext) === String(id)

	return (
		<TableCell
			aria-colindex={ariaColIndex}
			{...cellProps}
			data-dragging={dataAttr(dragging)}
			data-grid-col={id}
			className={cn(
				k.reorder.cell.base,
				k.reorder.cell.shift,
				className,
				cellProps?.className,
				phoneClass,
			)}
			style={{ ...fitStyle, ...cellProps?.style, ...columnShiftStyle(columnIndex) }}
		>
			{children}
		</TableCell>
	)
}
