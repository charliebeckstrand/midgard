/**
 * The ground of a map as a grid: which region draws on each cell of the
 * canonical frame. A text beside its region reads it to find open ground.
 */

import { clamp } from '../../../../utilities/clamp'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import { MAP_CANONICAL_WIDTH } from '../map-constants'
import type { StaticMapGeometry } from '../map-geometry/cache'
import type { MapFrameBox } from '../map-geometry/mark'
import type { MapDrawnRings } from '../map-geometry/projected'
import { labelRings, ringSpan, walkRing } from './rings'

/** How many cells the canonical frame has across. */
const COLUMNS = 250

/** @internal */
export type MapLabelGround = {
	/** The side of a cell, in canonical units. */
	cell: number
	columns: number
	rows: number
	/** The region on each cell, as `region + 1`, and `0` for open ground. */
	regions: Uint16Array
	/** The count of drawn cells above and left of each corner, so a box test is four reads. */
	drawn: Uint32Array
}

type Grid = Pick<MapLabelGround, 'cell' | 'columns' | 'rows' | 'regions'>

/**
 * Marks the cell of each corner of a region, and collects where each scan line
 * crosses the region. A region that no scan line crosses still marks its corners.
 */
function traceRegion({ cell, columns, rows, regions }: Grid, rings: MapDrawnRings, region: number) {
	const crossings: number[][] = Array.from({ length: rows }, () => [])

	const [first, end] = ringSpan(rings, region)

	for (let ring = first; ring < end; ring++) {
		walkRing(rings, ring, (ax, ay, bx, by) => {
			const column = clamp(Math.floor(bx / cell), 0, columns - 1)

			const row = clamp(Math.floor(by / cell), 0, rows - 1)

			regions[row * columns + column] = region + 1

			const from = Math.max(0, Math.ceil(Math.min(ay, by) / cell - 0.5))

			const to = Math.min(rows, Math.ceil(Math.max(ay, by) / cell - 0.5))

			for (let line = from; line < to; line++) {
				crossings[line]?.push(ax + (((line + 0.5) * cell - ay) / (by - ay)) * (bx - ax))
			}
		})
	}

	return crossings
}

/** Marks the cells between each pair of crossings of a scan line. */
function fillRegion(
	{ cell, columns, regions }: Grid,
	crossings: readonly number[][],
	region: number,
) {
	for (const [row, line] of crossings.entries()) {
		line.sort((a, b) => a - b)

		for (let pair = 0; pair + 1 < line.length; pair += 2) {
			const from = clamp(Math.floor((line[pair] as number) / cell), 0, columns)

			const to = clamp(Math.floor((line[pair + 1] as number) / cell) + 1, 0, columns)

			regions.fill(region + 1, row * columns + from, row * columns + to)
		}
	}
}

/** The running count of the drawn cells above and left of each corner. */
function countDrawn({ columns, rows, regions }: Grid): Uint32Array {
	const drawn = new Uint32Array((columns + 1) * (rows + 1))

	for (let row = 0; row < rows; row++) {
		let line = 0

		for (let column = 0; column < columns; column++) {
			if (regions[row * columns + column] !== 0) line++

			const above = drawn[row * (columns + 1) + column + 1] as number

			drawn[(row + 1) * (columns + 1) + column + 1] = above + line
		}
	}

	return drawn
}

function buildGround(statics: StaticMapGeometry): MapLabelGround | null {
	const rings = labelRings(statics)

	if (rings === null || statics.canonical === null) return null

	const cell = MAP_CANONICAL_WIDTH / COLUMNS

	const rows = Math.ceil(statics.canonical.height / cell)

	const grid = { cell, columns: COLUMNS, rows, regions: new Uint16Array(COLUMNS * rows) }

	for (let region = 0; region + 1 < rings.regionRing.length; region++) {
		fillRegion(grid, traceRegion(grid, rings, region), region)
	}

	return { ...grid, drawn: countDrawn(grid) }
}

const grounds = new WeakMap<StaticMapGeometry, MapLabelGround | null>()

/** The ground of a geometry, built once. `null` for a map with no geography. @internal */
export function labelGround(statics: StaticMapGeometry): MapLabelGround | null {
	return getOrCompute(grounds, statics, buildGround)
}

/** Whether no region draws in a box. Ground past the frame is open. @internal */
export function isOpen({ cell, columns, rows, drawn }: MapLabelGround, box: MapFrameBox): boolean {
	const left = clamp(Math.floor(box.left / cell), 0, columns)

	const right = clamp(Math.ceil(box.right / cell), 0, columns)

	const top = clamp(Math.floor(box.top / cell), 0, rows) * (columns + 1)

	const bottom = clamp(Math.ceil(box.bottom / cell), 0, rows) * (columns + 1)

	const count = (corner: number) => drawn[corner] as number

	return count(bottom + right) - count(top + right) - count(bottom + left) + count(top + left) === 0
}

/** The region that draws at a point, as `region + 1`, and `0` for open ground. @internal */
export function groundAt(
	{ cell, columns, rows, regions }: MapLabelGround,
	x: number,
	y: number,
): number {
	const column = Math.floor(x / cell)

	const row = Math.floor(y / cell)

	if (column < 0 || row < 0 || column >= columns || row >= rows) return 0

	return regions[row * columns + column] as number
}

/**
 * The one region that draws on the whole of a box, as its index, and `null`
 * where the box is on open ground, past the frame, or on more than one region.
 * @internal
 */
export function regionUnder({ cell, columns, rows, regions }: MapLabelGround, box: MapFrameBox) {
	const left = Math.floor(box.left / cell)

	const right = Math.ceil(box.right / cell)

	const top = Math.floor(box.top / cell)

	const bottom = Math.ceil(box.bottom / cell)

	if (left < 0 || top < 0 || right > columns || bottom > rows) return null

	const under = regions[top * columns + left] as number

	if (under === 0) return null

	for (let row = top; row < bottom; row++) {
		for (let at = row * columns + left; at < row * columns + right; at++) {
			if (regions[at] !== under) return null
		}
	}

	return under - 1
}
