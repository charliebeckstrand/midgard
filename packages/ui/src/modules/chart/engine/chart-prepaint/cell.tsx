import type { CSSProperties } from 'react'
import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/chart'
import type { HeatmapCell } from '../chart-geometry/heatmap'
import { CELL_RADIUS } from '../chart-geometry/heatmap'
import type { FittedPart } from './engine'
import { between, cssLength } from './engine'

/**
 * One cell of a heatmap in the prepaint. The corner keeps its radius in px, so
 * the fit places the edges of the cell, and the view rounds the corner in CSS.
 *
 * @internal
 */
export type CellPart = {
	kind: 'cell'
	/** The color of the value, or `null` for the no-data fill. */
	fill: string | null
	at: { x: number; y: number; x1: number; y1: number }
}

/** A cell, in the fill of its value. @internal */
export function cellPart(cell: HeatmapCell, fill: string | null): CellPart {
	return {
		kind: 'cell',
		fill,
		at: { x: cell.x, y: cell.y, x1: cell.x + cell.width, y1: cell.y + cell.height },
	}
}

/**
 * The view of a cell: a `rect` that takes its geometry from CSS. The radius is
 * a `min()`, as `heatmapCells` clamps it to half of the shorter side.
 *
 * @internal
 */
export function CellView({ part }: { part: FittedPart<CellPart> }) {
	const { x, y, x1, y1 } = part.at

	const width = cssLength(between(x, x1))

	const height = cssLength(between(y, y1))

	const rect = {
		x: cssLength(x),
		y: cssLength(y),
		width,
		height,
		rx: `min(${CELL_RADIUS}px, ${width} / 2, ${height} / 2)`,
	}

	return (
		<rect
			style={rect as CSSProperties}
			fill={part.fill ?? undefined}
			className={cn(part.fill === null && k.emptyCell)}
		/>
	)
}
