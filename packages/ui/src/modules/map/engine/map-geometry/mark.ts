/**
 * What the overlay marks draw:
 *
 * - One lon/lat projected to the frame and back.
 * - The path strings a dot, a polyline, and a closed ring paint from it.
 * - The anchor each shape offers the keyboard cursor.
 * - How much room an area's own face holds.
 *
 * Held apart from `region.ts` because the marks project point by point through a
 * closure the plat hands down. The region layer instead projects whole features
 * through `d3-geo`'s own path generator.
 *
 * The area primitives (`featureRings`, `projectArea`, `areaReach`, `boxNear`,
 * `ringsNear`) now answer three subsystems rather than one:
 *
 * - The geofence that first wanted them.
 * - The ZIP dissolve, which reads `featureRings`.
 * - The region half of the hit-target rule, which reads `areaReach` and
 *   `boxNear` over the rings that `geoPath` drew.
 *
 * The last two draw no mark. They stay here rather than moving to an `area.ts`,
 * because each is built on a private walk the marks share. `projectArea` rides
 * `projectRun`, `ringsPath` rides `polylineCommands`, and `areaAnchor` rides
 * `ringAnchor`. The split would import back into this file for
 * its own internals, and buy a boundary that does not hold.
 *
 * That point-by-point walk is what bounds the ring of a mark. It draws each edge
 * straight in the frame, where `geoPath` would resample the edge along the
 * sphere and clip it at the antimeridian. A geofence over a metro or a state
 * reads the same either way, and one that wraps the world does not. The marks
 * therefore keep the cheap walk. The region layer and the region half of the
 * hit-target rule keep the exact one.
 */

import type { GeoPermissibleObjects, GeoProjection } from 'd3-geo'
import { geoCentroid } from 'd3-geo'
import { noop } from '../../../../utilities/noop'
import { roundFrame } from '../map-projection/frame'
import type {
	LngLat,
	MapFeature,
	MapPoint2D,
	MapPointShape,
	MapPolygons,
	MapProjector,
} from '../types'
import { SPHERE, ringArea } from './winding'

/**
 * {@link projectPoint} run backwards: a frame position to the lon/lat it draws
 * from, or `null` where the projection cannot invert the position at all.
 *
 * `albers-usa` inverts every position. `d3-geo`'s `geoAlbersUsa` sends a
 * position outside the Alaska and Hawaii insets through the lower-48 conic.
 * Thus a position between the insets comes back as a lon/lat and not as `null`.
 * The one caller reads through the lower-48 piece alone (`invertingPiece`,
 * `map-projection/resolve`).
 *
 * @internal
 */
export function unprojectPoint(projection: GeoProjection, at: MapPoint2D): LngLat | null {
	const inverted = projection.invert?.([at.x, at.y])

	if (inverted == null) return null

	const [lon, lat] = inverted

	// `d3-geo` hands back a fresh pair, so it is returned rather than copied.
	return Number.isFinite(lon) && Number.isFinite(lat) ? inverted : null
}

/**
 * Whether a geometry draws as area rings alone: a `Polygon` or a `MultiPolygon`.
 * It is the one area test of the module. The region buffer records only such a
 * geometry, and the ZIP dissolve keeps only such a code, for a topology and for
 * a feature collection alike. A type test, so a `MultiPolygon` with no polygons
 * passes.
 *
 * @internal
 */
export function drawsArea(geometry: { type?: string } | null | undefined): boolean {
	return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon'
}

/**
 * A feature's rings, in the polygon-then-ring shape both area geometries flatten
 * to. Empty for a feature that draws no area: a point, a line, a sphere, or a
 * geometry collection.
 *
 * Beside {@link projectArea} and {@link areaAnchor} rather than inside its
 * caller, because the flattening is the same question wherever an area is read.
 * The ZIP dissolve asks it of a matched code.
 *
 * @internal
 */
export function featureRings(shape: MapFeature): MapPolygons {
	const geometry = shape.geometry

	if (geometry === null) return []

	if (geometry.type === 'Polygon') return [geometry.coordinates as MapPolygons[number]]

	if (geometry.type === 'MultiPolygon') return geometry.coordinates as MapPolygons

	return []
}

/**
 * Projects one lon/lat to frame coordinates, or `null` where the projection
 * has no image for it:
 *
 * - The US composite drops points outside its insets.
 * - A position with a coordinate that is not finite, such as a failed geocode,
 *   has no place. Mercator puts the south pole at infinity.
 * - A projection with a clip angle, such as `geoOrthographic`, shows one side of
 *   the globe ({@link clipsAway}).
 *
 * @internal
 */
export function projectPoint(projection: GeoProjection, position: LngLat): MapPoint2D | null {
	const projected = projection(position)

	if (projected === null) return null

	const [x, y] = projected

	if (!Number.isFinite(x) || !Number.isFinite(y)) return null

	return clipsAway(projection, position) ? null : { x, y }
}

/**
 * Whether the clip angle of a projection hides a position. A call of a `d3-geo`
 * projection runs no clip, so a position on the far side of the globe gets the
 * image of the near side. The stream of the projection runs the clip, as
 * `geoPath` does for the regions. Only a projection with a clip angle pays for
 * the stream.
 *
 * @internal
 */
function clipsAway(projection: GeoProjection, position: LngLat): boolean {
	// The composite projections have no `clipAngle`, though the type names it.
	if (!projection.clipAngle?.()) return false

	let clipped = true

	projection
		.stream({
			point: () => {
				clipped = false
			},
			lineStart: noop,
			lineEnd: noop,
			polygonStart: noop,
			polygonEnd: noop,
		})
		.point(position[0], position[1])

	return clipped
}

/**
 * The frame points a run of lon/lat projects to, with the ones the projector
 * drops left out. The shared half of every path below, so an open line and a
 * closed ring can never disagree about which points survive.
 *
 * @internal
 */
function projectRun(points: LngLat[], project: MapProjector): MapPoint2D[] {
	return points.flatMap((point) => {
		const at = project(point)

		return at ? [at] : []
	})
}

/** The `M…L…` command run through projected frame points. @internal */
function polylineCommands(points: MapPoint2D[]): string {
	return points
		.map((at, index) => `${index === 0 ? 'M' : 'L'}${roundFrame(at.x)},${roundFrame(at.y)}`)
		.join('')
}

/**
 * A polyline's SVG path through the projected points, skipping any the
 * projector drops; empty when fewer than two survive. Takes the projector as
 * a closure: the shape {@link MapPlat} provides its overlays through
 * context.
 *
 * @internal
 */
export function linePath(points: LngLat[], project: MapProjector): string {
	const projected = projectRun(points, project)

	if (projected.length < 2) return ''

	return polylineCommands(projected)
}

/**
 * The middle of a drawn line, as the stop list a line-shaped mark registers. The
 * cursor lands on the mark rather than at one end, where several routes out of
 * one depot would stack on the shared origin. A list, and empty where no point
 * of the line projects, so a caller passes the result straight through.
 *
 * Of the points that project, an odd count takes its middle point. An even one
 * takes the midpoint of the two middle points. The common two-point line
 * therefore anchors between its ends, rather than on one of them. That is a
 * `MapMarker` with no routed path, or a two-stop `MapRoute`.
 *
 * The midpoint is a frame point, on the plane where {@link linePath} draws the
 * line, and not a lon/lat midpoint. The line is straight in the frame, so a frame
 * midpoint is on it under each projection. A lon/lat midpoint can be a position
 * that the projection has no image for. Under `albers-usa`, the midpoint of
 * Honolulu and Los Angeles is in the Pacific, outside each inset, and the line
 * got no stop.
 *
 * @internal
 */
export function lineAnchor(points: LngLat[], project: MapProjector): MapPoint2D[] {
	const projected = projectRun(points, project)

	// One form for both parities: an odd count reads the same point twice, and
	// its midpoint with itself is itself.
	const before = projected[Math.floor((projected.length - 1) / 2)]

	const after = projected[Math.floor(projected.length / 2)]

	if (before === undefined || after === undefined) return []

	return [{ x: (before.x + after.x) / 2, y: (before.y + after.y) / 2 }]
}

/**
 * How near two positions must be, in degrees, to count as the same point: about
 * a tenth of a millimeter on the ground. A ring's closing repeat is the literal
 * first position where a caller wrote it out, and one rounding step away where a
 * generator traced it. The test that finds it must therefore hold for both.
 *
 * @internal
 */
const SAME_POSITION_EPSILON = 1e-9

/**
 * The centroid of a geometry, or `null` where it has none: empty rings, or parts
 * that cancel (antipodal points, a ring about a pole). Such a center is `NaN`,
 * and a reader that stood on it would project nowhere.
 *
 * @param object - The geometry to center.
 * @param centroid - The measure: `d3-geo`'s spherical one by default.
 * @internal
 */
export function finiteCentroid(
	object: GeoPermissibleObjects,
	centroid: (object: GeoPermissibleObjects) => [number, number] = geoCentroid,
): LngLat | null {
	const [lon, lat] = centroid(object)

	return Number.isFinite(lon) && Number.isFinite(lat) ? [lon, lat] : null
}

/**
 * The middle of a closed ring, as the stop list an area-shaped mark registers.
 * The cursor stands in the zone rather than on one corner of it. A list, and
 * empty where the ring has no points, so a caller passes the result straight
 * through: {@link lineAnchor}'s contract for the shape that encloses.
 *
 * The center is the spherical centroid of the ring's own vertices, not of the
 * area they enclose. It needs no winding to be right. A `Polygon` centroid
 * instead reads a backwards ring as the whole world outside it, and centers on
 * the far side of the earth. A geofence stands where its outline stands, so the
 * vertices answer the question the cursor asks.
 *
 * The closing repeat is dropped first, or it would weight that one side twice.
 * Vertices that cancel (a ring about a pole) leave no center, and the first
 * vertex stands in, which is a position the projection can draw. A lone point
 * reads as its own repeat and falls through that same door. It therefore anchors
 * on itself exactly, rather than on a centroid round trip.
 *
 * @internal
 */
export function ringAnchor(ring: LngLat[]): LngLat[] {
	const first = ring[0]

	if (first === undefined) return []

	const last = ring.at(-1)

	const closed =
		last !== undefined &&
		Math.abs(last[0] - first[0]) < SAME_POSITION_EPSILON &&
		Math.abs(last[1] - first[1]) < SAME_POSITION_EPSILON

	const coordinates = closed ? ring.slice(0, -1) : ring

	const center = finiteCentroid({ type: 'MultiPoint', coordinates })

	return center === null ? [first] : [center]
}

/**
 * A frame-space box around a projected ring: the cheap reject a reader tries
 * before it walks a ring's edges. That is how a zone tells a dot standing
 * nowhere near it from one competing for its ground. Frame coordinates, so it is
 * named for the frame's own axes rather than for the compass, which
 * `map-geometry/locate`'s lon/lat box is.
 *
 * @internal
 */
export type MapFrameBox = { left: number; top: number; right: number; bottom: number }

/**
 * One of an area's projected rings: the frame points it draws through, and the
 * box that bounds them. The two travel together rather than in parallel arrays,
 * so a ring can never be measured against another ring's bounds.
 *
 * @internal
 */
export type MapAreaRing = {
	points: MapPoint2D[]
	box: MapFrameBox
}

/**
 * Whether one box holds a position once grown by `margin`. It is the test
 * {@link ringsNear} runs per ring. It is stated once, so a caller holding a
 * single box can ask it without wrapping that box in a list.
 *
 * @internal
 */
export function boxNear(box: MapFrameBox, at: MapPoint2D, margin: number): boolean {
	return (
		at.x >= box.left - margin &&
		at.x <= box.right + margin &&
		at.y >= box.top - margin &&
		at.y <= box.bottom + margin
	)
}

/**
 * Whether any of an area's rings draws within `margin` frame units of a
 * position. It is the cheap reject, on the boxes {@link projectArea} already
 * measured, before anything walks an edge. It is how a zone tells a dot standing
 * nowhere near it from one competing for its ground.
 *
 * The margin grows every box rather than shrinking the question, so one call
 * answers both readings a caller could want. `0` asks which rings the position
 * could fall inside, and a reach asks which it could be crowded by.
 *
 * A box holding the position does not mean the ring does: a box is a superset of
 * the shape inside it. That is the whole of what this claims, and it is why the
 * answer is a reject rather than a placement.
 *
 * @param rings - The projected rings, from {@link projectArea}.
 * @param at - The frame position to place.
 * @param margin - How far outside a box still counts, in frame units.
 * @returns Whether the position falls in any grown box.
 *
 * @internal
 */
export function ringsNear(rings: readonly MapAreaRing[], at: MapPoint2D, margin: number): boolean {
	// A loop rather than `some`: every dot on a map asks this of every zone, and a
	// callback would be a fresh allocation per call rather than per zone.
	for (const { box } of rings) {
		if (boxNear(box, at, margin)) return true
	}

	return false
}

/** The box around a run of frame points, walked as they are collected. @internal */
function boundPoints(points: readonly MapPoint2D[]): MapFrameBox {
	const box = {
		left: Number.POSITIVE_INFINITY,
		top: Number.POSITIVE_INFINITY,
		right: Number.NEGATIVE_INFINITY,
		bottom: Number.NEGATIVE_INFINITY,
	}

	for (const at of points) {
		if (at.x < box.left) box.left = at.x

		if (at.x > box.right) box.right = at.x

		if (at.y < box.top) box.top = at.y

		if (at.y > box.bottom) box.bottom = at.y
	}

	return box
}

/**
 * The frame rings an area projects to: every ring of every polygon, with the
 * points the projector drops left out. Any ring left under three of them is
 * dropped whole, three being the fewest an area can hold. An inset that clips
 * half a territory away therefore keeps the half it kept.
 *
 * The rings come back as points rather than as a string, because two readers ask
 * the same geometry two questions. {@link ringsPath} draws it, and
 * {@link areaReach} measures how much room it holds. Projecting once for both is
 * what keeps the drawn shape and the ground it answers for from ever disagreeing.
 *
 * Each ring carries its own bounds, measured on the walk that collects it. That
 * is free here, and what lets a zone reject a dot it stands nowhere near without
 * touching an edge of it.
 *
 * @internal
 */
export function projectArea(polygons: MapPolygons, project: MapProjector): MapAreaRing[] {
	const rings: MapAreaRing[] = []

	for (const polygon of polygons) {
		for (const ring of polygon) {
			const points = projectRun(ring, project)

			if (points.length >= 3) rings.push({ points, box: boundPoints(points) })
		}
	}

	return rings
}

/**
 * The SVG path through projected rings, each closed, in one string.
 *
 * The rings concatenate and nothing marks which is which, because nothing has
 * to. The mark paints under the even-odd fill rule, where a ring inside another
 * ring is a hole whichever way either one winds. That is what lets a dissolved
 * shape draw exactly as it arrives. A merged topology hands back its rings in
 * the winding its arcs held, and no pass has to sort outers from inners or
 * rewind either.
 *
 * @internal
 */
export function ringsPath(rings: readonly MapAreaRing[]): string {
	let path = ''

	for (const ring of rings) path += `${polylineCommands(ring.points)}Z`

	return path
}

/**
 * How far into the area a mark can stand before its widest part reaches the
 * boundary. It is the radius of the largest circle the shape holds, near enough.
 * It is `2 · area / perimeter`, which is that radius exactly for a circle (the
 * form `circleRing` draws, and so most zones on a map). It reads a long thin
 * corridor as its width rather than its diagonal. That is where a bounding box
 * goes wrong by an order of magnitude.
 *
 * The largest part answers for the whole, the way {@link areaAnchor} stands on
 * it. A territory in two distant clusters has no single measure, and the
 * cluster a reader is looking at is the one with room in it.
 *
 * Zero where nothing drew. Signed area is taken absolute rather than summed, so
 * the winding a dissolved topology arrived in cannot flip the answer. This asks
 * how much room the shape has, not which side of it is in.
 *
 * Every ring counts, holes included. A zone drawn as a band around a large hole
 * therefore reads the room its outer ring would hold, rather than the band's own
 * width. The cause is the shape this reads, not the winding. {@link projectArea}
 * flattens the polygons to one ring list, because {@link ringsPath} needs no more
 * than that. Which ring opened a polygon is therefore gone before this measures.
 *
 * A band needs that grouping: the outer ring's area less its holes', over the
 * whole boundary. The grouping costs the flat list that every other reader here
 * wants. The reading errs generous, so the dot keeps more of its target rather
 * than less. A zone of that shape is rare enough to leave the grouping unbuilt.
 *
 * @param rings - The projected rings, from {@link projectArea}.
 * @returns The inscribed reach in frame units, `0` for an area with no extent.
 *
 * @internal
 */
export function areaReach(rings: readonly Pick<MapAreaRing, 'points'>[]): number {
	let widest = 0

	for (const ring of rings) {
		const { points } = ring

		let twiceArea = 0

		let perimeter = 0

		for (let index = 0, prev = points.length - 1; index < points.length; prev = index++) {
			const to = points[index]

			const from = points[prev]

			if (to === undefined || from === undefined) continue

			twiceArea += from.x * to.y - to.x * from.y

			const runX = to.x - from.x

			const runY = to.y - from.y

			// `Math.hypot` buys overflow safety these viewport-sized coordinates never
			// need, at several times the cost of the products: the chart module's own
			// verdict (`chart-geometry/scatter.ts`), and this is the only transcendental
			// in a walk that reads every vertex of a dissolved territory.
			perimeter += Math.sqrt(runX * runX + runY * runY)
		}

		if (perimeter > 0) widest = Math.max(widest, Math.abs(twiceArea) / perimeter)
	}

	return widest
}

/**
 * The middle of an area's largest polygon, as the stop list a multi-part mark
 * registers. {@link ringAnchor}'s contract for the shape that holds more than
 * one part.
 *
 * The largest part rather than the whole. A territory of two distant clusters
 * has no middle that stands on it. The cursor must land on the mark, and not
 * between its pieces. Size is read as the enclosed area of the outer ring, and
 * read winding-blind. A backwards ring measures as the whole sphere less its own
 * area, so the smaller of the two readings is the one the ring means. A
 * dissolved shape therefore needs no rewinding pass to be measured.
 *
 * @internal
 */
export function areaAnchor(polygons: MapPolygons): LngLat[] {
	// One part has nothing to be measured against, and every circle and lone
	// boundary in the module arrives here as one. Measuring anyway would put a
	// spherical area pass in front of a case that had never paid one.
	if (polygons.length <= 1) return ringAnchor(polygons[0]?.[0] ?? [])

	let widest: LngLat[] | undefined

	let widestArea = -1

	for (const polygon of polygons) {
		const outer = polygon[0]

		if (outer === undefined || outer.length === 0) continue

		const area = ringArea(outer)

		const enclosed = Math.min(area, SPHERE - area)

		if (enclosed > widestArea) {
			widestArea = enclosed

			widest = outer
		}
	}

	return widest === undefined ? [] : ringAnchor(widest)
}

/**
 * A dot's SVG path: a zero-length segment whose round cap paints the circle.
 *
 * Drawn as a stroke (not a `<circle>`) because only a stroke width could ride
 * CSS pixels through `vector-effect="non-scaling-stroke"`. The marks size
 * themselves now (`MapDot`), so the two shapes would draw alike. Swapping still
 * moves the pop-in, the halo, and the hit geometry with it.
 *
 * @internal
 */
export function dotPath(at: MapPoint2D): string {
	return `M${roundFrame(at.x)},${roundFrame(at.y)}l0,0`
}

/**
 * The share of a square dot's width that each corner rounds over. The share
 * matches the square `Swatch` at its base size, a 2 px corner on a 10 px box.
 * The corner grows with the width of the dot, so a dot keeps its shape when
 * its width changes.
 *
 * @internal
 */
export const SQUARE_DOT_CORNER = 0.2

/**
 * A square dot with rounded corners, `width` frame units across, as a path and
 * the stroke width that paints it. The path is a closed square, and its round
 * joins are the corners. The stroke is as wide as two corner radii, so a
 * square of side `width` less that stroke has outer edges `width` apart. A
 * zero-length segment at the center fills the hole inside the stroke, with its
 * square cap. The two subpaths therefore paint one solid box, through the same
 * stroke-painted model as {@link dotPath}.
 *
 * @internal
 */
export function squareDotStroke(at: MapPoint2D, width: number): { d: string; strokeWidth: number } {
	const strokeWidth = width * SQUARE_DOT_CORNER * 2

	const half = (width - strokeWidth) / 2

	const [left, top, right, bottom] = [at.x - half, at.y - half, at.x + half, at.y + half].map(
		roundFrame,
	)

	return {
		d: `M${left},${top}H${right}V${bottom}H${left}Z${dotPath(at)}`,
		strokeWidth,
	}
}

/**
 * How far a dot of `radius` paints from its center at the widest, in the units
 * of `radius`. A circle reaches its radius. A square reaches past the circle
 * inside it, at its rounded corners. The straight edge of {@link squareDotStroke}
 * stops one corner radius short of each side, and the round join adds that
 * radius back on the diagonal.
 *
 * `dotTarget` floors a fine target at this reach, so no part of the drawn
 * shape is outside its own target.
 *
 * @internal
 */
export function dotReach(radius: number, shape: MapPointShape = 'circle'): number {
	if (shape === 'circle') return radius

	const corner = radius * SQUARE_DOT_CORNER * 2

	return (radius - corner) * Math.SQRT2 + corner
}

/**
 * The arcs of a ring split into shares, one SVG path for each share. The ring
 * centers on `at`, at `radius` frame units, and the first share starts at the
 * top. The shares go clockwise, each one as long as its part of the whole.
 *
 * A share longer than half the ring is two arcs of half its length. An arc that
 * starts and ends at one point draws nothing. The rounded ends of a whole ring,
 * or of a share near it, meet.
 *
 * @param at - The center of the ring, in frame units.
 * @param radius - The radius of the ring, in frame units.
 * @param shares - The size of each share, as a count. Only the ratios count.
 * @returns One `d` for each share, in the order of `shares`.
 * @internal
 */
export function ringArcs(at: MapPoint2D, radius: number, shares: readonly number[]): string[] {
	const total = shares.reduce((sum, share) => sum + share, 0)

	const point = (turn: number) => {
		const angle = turn * 2 * Math.PI - Math.PI / 2

		return `${roundFrame(at.x + radius * Math.cos(angle))},${roundFrame(at.y + radius * Math.sin(angle))}`
	}

	// No arc is longer than half the ring, so the large-arc flag is always 0.
	const arc = (end: number) => `A${roundFrame(radius)},${roundFrame(radius)} 0 0 1 ${point(end)}`

	let start = 0

	return shares.map((share) => {
		const turn = total === 0 ? 0 : share / total

		const end = start + turn

		const d =
			turn > 0.5
				? `M${point(start)}${arc(start + turn / 2)}${arc(end)}`
				: `M${point(start)}${arc(end)}`

		start = end

		return d
	})
}
