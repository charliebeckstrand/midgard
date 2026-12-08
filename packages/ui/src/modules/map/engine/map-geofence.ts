/**
 * What a zone is, apart from how it draws. It is the circle-to-polygon math a
 * circular geofence starts from, and the room the drawn zone can spare the
 * marks standing on it. One leaf at the engine root rather than a concept
 * directory, because the two are the zone's own rules and nothing else asks
 * them. The ring's path and its keyboard anchor sit with their own kin in
 * `map-geometry/mark.ts`.
 *
 * The circle is built on `d3-geo`'s own rather than on plane trigonometry. A
 * circle on the ground is a small circle of the sphere. A ring stepped in
 * degrees of longitude and latitude therefore reads as an ellipse away from the
 * equator, and breaks at a pole. `geoCircle` steps around the center instead,
 * so the ring holds its shape wherever the center sits.
 *
 * The spare is the zone part of the hit-target rule. Its siblings are
 * `map-region/spare.ts` for the region under the dot, and `map-overlay/spare.ts`,
 * which holds the rule that sizes the target from the two. All three are frame
 * arithmetic with no React in them, which is why they sit here and not beside
 * the mark that registers them.
 */

import { geoCircle } from 'd3-geo'
import {
	AREA_SPARE_FRACTION,
	EARTH_RADIUS_METERS,
	GEOFENCE_CIRCLE_STEPS,
	POINT_HIT_RADIUS,
} from './map-constants'
import type { MapAreaRing } from './map-geometry/mark'
import { areaReach, ringsNear } from './map-geometry/mark'
import type { MapSpareResolver } from './map-overlay/spare'
import type { LngLat } from './types'

/** Degrees in one radian: meters of arc become the angle `geoCircle` takes. @internal */
const DEGREES_PER_RADIAN = 180 / Math.PI

/** Half the sphere in degrees: a ring this wide covers everything and has no boundary. @internal */
const HALF_SPHERE_DEGREES = 180

/**
 * A closed ring of lon/lat around a center, every point one ground distance from
 * it. The ring repeats its first position at the end, which is what a GeoJSON
 * ring is and what {@link ringAnchor} reads.
 *
 * The radius is a ground distance in meters, measured on the mean-radius sphere
 * a cluster's span reads on. One map therefore never holds two ideas of how far
 * a meter is. It is not a frame distance: a geofence covers the same ground
 * however far out the map sits. Every other mark in this module holds its size
 * in device pixels.
 *
 * @param at - The circle's center.
 * @param radius - The ground radius, in meters.
 * @returns The ring, or an empty list where the arguments describe no circle:
 * a radius at or below zero, or one that wraps the sphere. The mark draws
 * nothing from an empty ring, which is the silence a `MapRoute` with no stops
 * keeps.
 *
 * @internal
 */
export function circleRing(at: LngLat, radius: number): LngLat[] {
	if (!(radius > 0)) return []

	const degrees = (radius / EARTH_RADIUS_METERS) * DEGREES_PER_RADIAN

	if (degrees >= HALF_SPHERE_DEGREES) return []

	const { coordinates } = geoCircle()
		.center(at)
		.radius(degrees)
		// The step between adjacent ring points, in degrees of rotation about the
		// center, so the count holds whatever the radius is.
		.precision(360 / GEOFENCE_CIRCLE_STEPS)()

	// GeoJSON positions are `number[]` to the types, and a lon/lat pair in fact;
	// `geoCircle` writes one ring, so the first is the whole shape.
	return (coordinates[0] ?? []) as LngLat[]
}

/**
 * How much reach a zone leaves a dot at a frame position, as the resolver that
 * the zone registers. It is the zone's budget where the dot competes for that
 * ground, and no claim at all where it does not.
 *
 * The budget is one number for the whole zone, measured here once rather than
 * for each dot. Every mark on one zone therefore points alike, whatever the
 * ring runs through. The budget is frame units, so a zoom keeps it, and the
 * resolver applies the scale.
 *
 * A dot takes {@link AREA_SPARE_FRACTION} of the zone's own inscribed room, so
 * the zone keeps at least as much as it gives. That holds at every size, with
 * no threshold anywhere for a reader to land on the wrong side of. The reach is
 * a device-pixel figure, and the room is frame units. The room therefore
 * divides by the zoom scale on the way out.
 *
 * The competing band is a whole finger target wide, so a dot just outside a
 * small zone is budgeted too. Its target would blanket that zone as surely as
 * one standing in the middle of it. Being generous there costs a dot nothing it
 * can see. A zone with room to spare hands back more than a target can use, and
 * `dotTarget` caps it. The whole per-dot cost is the box scan.
 *
 * @param rings - The zone's projected rings, from `projectArea`.
 * @returns The resolver: for a dot's frame position and the frame units per
 * device pixel, the reach in device pixels, `Infinity` where this zone claims
 * nothing.
 *
 * @internal
 */
export function zoneSpare(rings: readonly MapAreaRing[]): MapSpareResolver {
	const reach = areaReach(rings)

	return (at, unitsPerPixel) =>
		ringsNear(rings, at, POINT_HIT_RADIUS * unitsPerPixel)
			? (reach / unitsPerPixel) * AREA_SPARE_FRACTION
			: Number.POSITIVE_INFINITY
}
