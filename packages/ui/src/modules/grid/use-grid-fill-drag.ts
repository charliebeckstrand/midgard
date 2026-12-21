'use client'

import type { MouseEvent, RefObject } from 'react'
import { useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { PressOwner } from '../../utilities/primary-press'
import { isPrimaryPress } from '../../utilities/primary-press'
import type { CursorLayout } from './engine/grid-cursor/follow'
import { layoutKept } from './engine/grid-cursor/follow'
import type { Coord } from './engine/grid-cursor/position'
import type { GridFillDirection, GridFillRect } from './engine/grid-range/fill'
import { filledCorners, handleFill } from './engine/grid-range/fill'
import type { GridRowDistance, GridRowStep } from './engine/grid-range/range'
import { useGridRangeDrag } from './use-grid-range-drag'

/**
 * The drag of the fill handle in progress: its source block, the layout of the
 * press, and the fill so far. The indexes of the block count in that layout.
 */
type FillDrag = {
	source: GridFillRect
	layout: CursorLayout
	fill: { direction: GridFillDirection; count: number } | null
}

/**
 * The drag of the fill handle. A press on the handle takes the range, or the
 * active cell with no range, as the source. Each move of the pointer grows the
 * range from the source along one axis, the axis of the larger travel (see
 * {@link handleFill}). The release fills the new cells from the source.
 *
 * A change that moves a cell of the grid ends the drag with no fill, as it ends
 * the range. Such a change is a sort, or a row that joins above the last one.
 *
 * @param readLayout - The row keys and the data column ids that the grid shows now.
 * @param readSource - The source block at the press, or `null` for none.
 * @param showRange - Shows the range between two data cells.
 * @param rangeCols - The count of the columns that a range can hold. The drag
 *   stops at the last of them, so a fill does not reach the Add column of the
 *   new-row slot.
 * @param fill - Fills `count` lines after the source in `direction`.
 * @param parseCellCoord - The data cell that an element id names, or `null`.
 * @param rowStep - The data row a number of rows away, over the rows that the cursor shows.
 * @param rowDistance - The count of rows between two data rows, over the rows that the cursor shows.
 * @param scrollContainerRef - The scroll region of the grid, or `null` when it does not scroll.
 * @param press - The pointer that drives a drag of the grid. A press on the
 *   handle while it holds a drag starts no fill.
 * @returns The start of a drag, for the press on the handle. The handle is not
 *   in the grid, so the start takes the grid of the drag.
 * @internal
 */
export function useGridFillDrag({
	readLayout,
	readSource,
	showRange,
	rangeCols,
	fill,
	parseCellCoord,
	rowStep,
	rowDistance,
	scrollContainerRef,
	press,
}: {
	readLayout: () => CursorLayout
	readSource: () => GridFillRect | null
	showRange: (from: Coord, to: Coord) => void
	rangeCols: () => number
	fill: (source: GridFillRect, direction: GridFillDirection, count: number) => void
	parseCellCoord: (id: string) => Coord | null
	rowStep: GridRowStep
	rowDistance: GridRowDistance
	scrollContainerRef: RefObject<HTMLElement | null>
	press: PressOwner
}): (event: MouseEvent<HTMLElement>, grid: HTMLElement | null) => void {
	const dragRef = useRef<FillDrag | null>(null)

	// The drag in progress, or `null` when none runs. It ends here when a cell
	// moved since the press, because its indexes then name other cells.
	const currentDrag = () => {
		const drag = dragRef.current

		if (drag && !layoutKept(drag.layout, readLayout())) dragRef.current = null

		return dragRef.current
	}

	const grow = useStableEvent((coord: Coord) => {
		const drag = currentDrag()

		if (!drag) return

		const target = { row: coord.row, col: Math.min(coord.col, rangeCols() - 1) }

		drag.fill = handleFill(drag.source, target, rowDistance)

		const { from, to } = filledCorners(drag.source, drag.fill, rowStep)

		showRange(from, to)
	})

	const release = useStableEvent(() => {
		const drag = currentDrag()

		dragRef.current = null

		if (drag?.fill) fill(drag.source, drag.fill.direction, drag.fill.count)
	})

	const start = useGridRangeDrag({
		onCell: grow,
		onEnd: release,
		parseCellCoord,
		scrollContainerRef,
		press,
	})

	return useStableEvent((event: MouseEvent<HTMLElement>, grid: HTMLElement | null) => {
		// The handle takes no focus, so a press on it, a right-click also, leaves
		// the focus in the grid. The range then stays.
		event.preventDefault()

		const source = isPrimaryPress(event) && !press.held() ? readSource() : null

		if (!source) return

		// The press is the handle's, not the cell's, so the cell does not seat
		// the cursor or start a range.
		event.stopPropagation()

		dragRef.current = { source, layout: readLayout(), fill: null }

		start(event, grid)
	})
}
