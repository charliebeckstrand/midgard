/**
 * Which region a position lands in, over a grid that keeps the question cheap.
 * A caller asks it once per thing it places, and the atlas behind it is a county
 * one: thousands of rings. A walk of the features would therefore cost
 * thousands of `geoContains` calls for each.
 *
 * The grid holds bounding boxes rather than geometry. A box is a conservative
 * test. A position outside it is outside the region for certain, and a position
 * inside it still has to face `geoContains`. So the grid never decides the
 * answer. It only takes the candidates down to the two or three whose boxes
 * cover the cell. The exact test settles those.
 *
 * The boxes come from a plain walk of the coordinates rather than from
 * `geoBounds`. A prefilter needs a box that is never too small, not one that is
 * exactly right. The plain walk is the faster of the two. A region crossing the
 * antimeridian (an Alaska borough) reads as spanning every longitude under
 * that walk. {@link featureBounds} therefore gives such a region every
 * longitude. That is too wide rather than too narrow, so it stays correct and
 * merely joins the oversized list below.
 *
 * Geometry rather than any one consumer's concern. The coverage frame places a
 * ZIP code. A geocoded result placed, or a measure rolled up by region, is the
 * same question asked by something else.
 */

import { geoContains } from 'd3-geo'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import { bucket, cellKey } from '../map-cluster/grid'
import type { LngLat, MapFeature } from '../types'

/** A conservative lon/lat box around a shape. @internal */
export type MapBounds = { west: number; south: number; east: number; north: number }

/**
 * The grid's cell size in degrees. A US county mostly fits inside one cell, so a
 * lookup usually reads a handful of candidates and a region claims a handful of
 * cells.
 *
 * @internal
 */
const CELL_DEGREES = 1

/**
 * How many cells one region can claim before it goes in the oversized list
 * instead. A box spanning the world would otherwise write 64,800 entries, which
 * is what an antimeridian-crossing region reads as under the walk above. The
 * oversized list is tested on every lookup, so it must stay short. It does,
 * because only a handful of regions are ever that wide.
 *
 * @internal
 */
const MAX_CELLS_PER_REGION = 64

/**
 * A spatial index over a feature list:
 *
 * - The regions whose box covers each grid cell.
 * - The regions too wide to bucket.
 * - Every box for the exact test to shortcut on.
 *
 * @internal
 */
export type MapRegionIndex = {
	cells: Map<number, number[]>
	oversized: number[]
	bounds: (MapBounds | null)[]
}

/** Widens a box to hold one position. @internal */
function extend(box: MapBounds, lon: number, lat: number): void {
	if (lon < box.west) box.west = lon

	if (lon > box.east) box.east = lon

	if (lat < box.south) box.south = lat

	if (lat > box.north) box.north = lat
}

/**
 * Widens a box to hold every position under a coordinates node, at whatever
 * depth they sit. A ring nests one deep, a polygon two, a multipolygon three.
 * The recursion reads the depth off the data rather than off the geometry type,
 * so one walk serves all three.
 *
 * @internal
 */
function walk(node: unknown, box: MapBounds): void {
	if (!Array.isArray(node)) return

	if (typeof node[0] === 'number') {
		const [lon, lat] = node as number[]

		if (lon !== undefined && lat !== undefined) extend(box, lon, lat)

		return
	}

	for (const child of node) walk(child, box)
}

/**
 * How far poleward a great-circle edge can reach inside a box: the latitude
 * `edge` moves to. `geoContains` joins two vertices along a great circle, and
 * that arc bulges poleward of both. An edge that spans at most `width` degrees
 * of longitude, between vertices no farther poleward than `edge`, peaks at or
 * under `atan(tan(edge) / cos(width / 2))`. An edge on the equator side of 0
 * cannot bulge past its vertices, and an edge 180 degrees wide or more can
 * reach the pole.
 *
 * @internal
 */
function poleward(edge: number, width: number): number {
	if (edge <= 0 || edge >= 90) return edge

	if (width >= 180) return 90

	const radians = Math.PI / 180

	return Math.atan(Math.tan(edge * radians) / Math.cos((width / 2) * radians)) / radians
}

/**
 * The conservative box around a feature's coordinates, or `null` where it has
 * none. A plain min/max walk, so it costs a fraction of what the spherical
 * measurements over the same coordinates cost. The walk stops at the vertices.
 * Thus the north and south edges then move poleward by the most that a
 * great-circle edge of the box's width can bulge ({@link poleward}).
 *
 * Longitude is a circle, and the walk reads it as a line. A region that crosses
 * the antimeridian reads as wider than half the globe, and its ground is then
 * outside the range that the walk found. An atlas in [0, 360) states longitudes
 * that no position in [-180, 180] can match. The box of each covers every
 * longitude.
 *
 * @internal
 */
export function featureBounds(shape: MapFeature): MapBounds | null {
	const geometry = shape.geometry

	// A sphere and a geometry collection carry no coordinates of their own, and
	// neither bounds to anything a placement could read.
	if (geometry === null || !('coordinates' in geometry)) return null

	const box: MapBounds = {
		west: Number.POSITIVE_INFINITY,
		south: Number.POSITIVE_INFINITY,
		east: Number.NEGATIVE_INFINITY,
		north: Number.NEGATIVE_INFINITY,
	}

	walk(geometry.coordinates, box)

	if (!Number.isFinite(box.west) || !Number.isFinite(box.south)) return null

	if (box.east - box.west > 180 || box.west < -180 || box.east > 180) {
		box.west = -180

		box.east = 180
	}

	const width = box.east - box.west

	box.north = poleward(box.north, width)

	box.south = -poleward(-box.south, width)

	return box
}

/** The grid column a longitude falls in, or the grid row a latitude falls in. @internal */
function cellAt(degrees: number): number {
	return Math.floor(degrees / CELL_DEGREES)
}

/**
 * Builds the index over a feature list. One pass over the coordinates, so it
 * costs what reading the atlas once costs and nothing per lookup afterwards.
 *
 * @internal
 */
export function buildRegionIndex(features: MapFeature[]): MapRegionIndex {
	const cells = new Map<number, number[]>()

	const oversized: number[] = []

	const bounds = features.map(featureBounds)

	bounds.forEach((box, region) => {
		if (box === null) return

		// The corner cells, not the box's own width in cells: a box narrower than
		// one cell still spans two of them wherever it crosses the line between
		// them, and a region bucketed by its width alone would be missing from the
		// cell its own ground covers.
		const firstColumn = cellAt(box.west)

		const lastColumn = cellAt(box.east)

		const firstRow = cellAt(box.south)

		const lastRow = cellAt(box.north)

		if ((lastColumn - firstColumn + 1) * (lastRow - firstRow + 1) > MAX_CELLS_PER_REGION) {
			oversized.push(region)

			return
		}

		for (let row = firstRow; row <= lastRow; row++) {
			for (let column = firstColumn; column <= lastColumn; column++) {
				bucket(cells, cellKey(column, row)).push(region)
			}
		}
	})

	return { cells, oversized, bounds }
}

// The index per decoded feature list. Building it walks every coordinate in the
// atlas, which on a county one is the same order of work as drawing it, so a
// second map over the same atlas (or a remount of the first) must not pay it
// again. The feature list keys it, so the entry outlives every refit: a bounding
// box is geographic, not projected.
//
// Beside `cachedRegionCentroids` in `cache.ts` by rights, and here instead so
// that `cache.ts` does not have to import this file to hold one memo for it.
const indexes = new WeakMap<MapFeature[], MapRegionIndex>()

/**
 * The index over a feature list, memoized on the list and built on the first
 * read. Nothing on the map's own mount path reads it, so a map that places
 * nothing never builds one.
 *
 * @internal
 */
export function cachedRegionIndex(features: MapFeature[]): MapRegionIndex {
	return getOrCompute(indexes, features, buildRegionIndex)
}

/** Whether a box holds a position: the cheap test before the exact one. @internal */
function within(box: MapBounds | null, [lon, lat]: LngLat): boolean {
	return box !== null && lon >= box.west && lon <= box.east && lat >= box.south && lat <= box.north
}

/** Whether two boxes meet: the cheap test the query below filters its cells with. @internal */
function overlaps(box: MapBounds | null, other: MapBounds): boolean {
	return (
		box !== null &&
		box.west <= other.east &&
		box.east >= other.west &&
		box.south <= other.north &&
		box.north >= other.south
	)
}

/**
 * Which region holds a position, as an index into the feature list, or `-1`
 * where none does. The first region whose ring contains the position wins;
 * atlas regions do not overlap, so there is never a second.
 *
 * @param index - The built grid.
 * @param features - The same feature list the grid was built over.
 * @param at - The position to place.
 * @returns The region's index, or `-1`.
 *
 * @internal
 */
export function regionAt(index: MapRegionIndex, features: MapFeature[], at: LngLat): number {
	const holder = (candidates: number[]): number => {
		for (const region of candidates) {
			if (!within(index.bounds[region] ?? null, at)) continue

			const geometry = features[region]?.geometry

			if (geometry != null && geoContains(geometry, at)) return region
		}

		return -1
	}

	const found = holder(index.cells.get(cellKey(cellAt(at[0]), cellAt(at[1]))) ?? [])

	return found === -1 ? holder(index.oversized) : found
}

/**
 * Every region whose box meets a box, as indices into the feature list. A
 * conservative answer over conservative boxes: it can name a region the shape
 * does not touch, and never miss one it does.
 *
 * That one-sided error is what makes it useful. A caller cannot conclude from
 * this that a region holds a shape, but it can conclude that no region outside
 * the result does. Where every named region agrees on something, the exact test
 * can only agree with them, and never has to run.
 *
 * Yielded rather than collected, because the caller that reads it for agreement
 * stops at the first disagreement. A set would test and hold every candidate
 * before that caller looked at two of them. A region can be yielded twice, where
 * its box covers two of the cells the query walks. That costs a reader looking
 * for agreement nothing, since a repeat agrees with itself. Wrap in a `Set` if
 * you need each once.
 *
 * @internal
 */
export function* regionsMeeting(index: MapRegionIndex, box: MapBounds): Generator<number> {
	// The wide regions face the same box test as the bucketed ones. Yielded
	// unfiltered they would join every result, and a caller reading the result for
	// agreement would never find any.

	// One closure per call rather than one generator per cell (see the loop below).
	const meets = (region: number) => overlaps(index.bounds[region] ?? null, box)

	for (const region of index.oversized) {
		if (meets(region)) yield region
	}

	const firstColumn = cellAt(box.west)

	const lastColumn = cellAt(box.east)

	const lastRow = cellAt(box.north)

	// The loop is written out at both sites rather than delegated to a shared inner
	// generator. `yield*` builds a generator per delegation, and a query box can
	// span tens of cells, so the helper cost one object per cell to save four lines.
	for (let row = cellAt(box.south); row <= lastRow; row++) {
		for (let column = firstColumn; column <= lastColumn; column++) {
			for (const region of index.cells.get(cellKey(column, row)) ?? []) {
				if (meets(region)) yield region
			}
		}
	}
}
