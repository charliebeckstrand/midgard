'use client'

import { memo, useCallback, useEffect } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/dashboard'
import { DashboardResizeHandle } from './dashboard-resize-handle'
import type { DashboardCell } from './engine/dashboard-layout'
import type { DashboardResizeEdge } from './engine/dashboard-resize'
import { resizeFloor, resizeLimits, resizeRange } from './engine/dashboard-resize'
import type { DashboardState, DashboardView } from './engine/dashboard-store'
import { readsAsRows } from './engine/dashboard-tiling'
import { useDashboardStore } from './use-dashboard-store'

/** Props for {@link DashboardTileEdges}. @internal */
export type DashboardTileEdgesProps = {
	/** The id of the tile. */
	id: string
	/** The painted cell of the tile. */
	cell: DashboardCell
	/** The name of the tile. */
	label: string
	/** Whether the tile has a free height. A tile with a fixed ratio has no south edge. */
	freeHeight: boolean
	/** Whether the tile resizes now. */
	resizing: boolean
	/** The edge whose splitter has the focus, else `null`. */
	focusedEdge: DashboardResizeEdge | null
	/** Receives the edge of the splitter that takes the focus, and `null` when it leaves. */
	onFocusEdge: (edge: DashboardResizeEdge | null) => void
}

/** Whether the board reads as rows, so that its end edge does not move. */
const selectTiled = (view: DashboardView, state: DashboardState) =>
	readsAsRows(view.canonical, state.columns)

/** The column count of the board. */
const selectColumns = (_: DashboardView, state: DashboardState) => state.columns

/**
 * The resize splitters of a tile in edit mode, and the span chip while it
 * resizes. The south edge shows only on a free-form tile. The end edge of the board
 * does not move, so a tile there shows no east edge and no corner. They show on a
 * board with tiles that interlock, where a resize changes only its tile. The cell keeps its object while its geometry holds, so a
 * drag renders no splitter of a tile that it does not move.
 *
 * Each splitter reports the range that a resize of the tile can reach. The
 * range comes from the limits of the tile, as the resize reads them. A saved
 * span outside the limits widens the reported range to hold it.
 *
 * @remarks
 * A pointer resize listens on its splitter. When the splitters unmount, for
 * example with a tile that the app removes, a live resize of the tile ends as
 * canceled.
 *
 * @internal
 */
export const DashboardTileEdges = memo(function DashboardTileEdges({
	id,
	cell,
	label,
	freeHeight,
	resizing,
	focusedEdge,
	onFocusEdge,
}: DashboardTileEdgesProps) {
	const intl = useIntl()

	const columns = useDashboardStore(selectColumns)

	const tiled = useDashboardStore(selectTiled)

	const demand = useDashboardStore(
		useCallback((_: DashboardView, state: DashboardState) => state.demands.get(id), [id]),
	)

	// The floor follows the canvas width, which changes on each frame of a container
	// resize. The selector returns a whole span, so the splitters render again only when it changes.
	const floor = useDashboardStore(
		useCallback(
			(_: DashboardView, { columns, gap, width, demands }: DashboardState) =>
				resizeFloor(demands.get(id), { columns, gap, pitch: width / columns }),
			[id],
		),
	)

	const range = resizeRange(resizeLimits(demand, columns, floor), cell.x)

	// A splitter that unmounts with the focus fires no blur.
	useEffect(() => () => onFocusEdge(null), [onFocusEdge])

	// A resize can reach the end edge of the board. The splitter then stays until the
	// resize ends and the focus leaves, so neither one is lost.
	const hasEnd = !tiled || cell.x + cell.w < columns || resizing || focusedEdge === 'e'

	const shared = { id, cell, range, label, resizing, onFocusEdge }

	return (
		<>
			{hasEnd && <DashboardResizeHandle edge="e" {...shared} />}

			{freeHeight && <DashboardResizeHandle edge="s" {...shared} />}

			{hasEnd && <DashboardResizeHandle edge="se" {...shared} />}

			{resizing && (
				<div data-slot="dashboard-resize-readout" className={k().resize.readout}>
					{intl.formatNumber(cell.w)} × {intl.formatNumber(cell.h)}
				</div>
			)}
		</>
	)
})
