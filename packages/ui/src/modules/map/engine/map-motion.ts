/**
 * The timings of the map module's mount reveals, composed from the ugoki
 * `mark` family and tempo primitives (via `kata/map`). That is the same source
 * the chart module composes its reveals from. Charts and maps animating side by
 * side therefore read as one family. The entry class of each mark
 * (`k.entry`) states its timing in CSS, and `map-entry.test.ts` holds the two
 * equal. A mark reads the delays here. Kept apart from `map-constants.ts` so
 * the metric constants stay an import-free leaf for the geometry and
 * projection modules.
 */

import { k } from '../../../recipes/kata/map'

const { duration, ease, mark } = k.motion

/**
 * The region color wash, on the mount reveal and on a legend toggle. The region
 * layer's transition classes name the same duration step. @internal
 */
export const REGION_FADE = { duration: duration[400], ease: ease.out } as const

/**
 * Stroke reveal (`pathLength` 0 → 1), matching the chart's line draw: a route's
 * line, and a geofence boundary, which lands the way a line does. @internal
 */
export const ROUTE_DRAW = mark.draw

/** A point's pop from its center: the chart's pop tempo, staggered instead of held. @internal */
export const POINT_POP = mark.pop

/**
 * The delay of the pop of the dot at `index` in a run of `count` dots: the
 * shared stagger of the mark family (`mark.stagger.delay`). The set reveals in
 * sequence and in one beat, the same as a run of chart bars.
 *
 * @internal
 */
export function pointDelay(index: number, count: number): number {
	return mark.stagger.delay(index, count)
}

/**
 * A geofence's wash, held until its boundary has drawn. The outline traces the
 * zone, then the fill settles inside it, so the shape reads before the color
 * does. The region fade's tempo, because the wash is the same kind of fill-in.
 *
 * @internal
 */
export const GEOFENCE_WASH = { ...REGION_FADE, delay: ROUTE_DRAW.duration } as const

/** A marker's connector draw, held until the start pin (a `POINT_POP`) has popped. @internal */
export const MARKER_DRAW = { ...ROUTE_DRAW, delay: POINT_POP.duration } as const

/**
 * A marker's end pin, held until the start pin has popped and the connector
 * has drawn. The order is start pin → line → end pin, so the journey plays in
 * travel order.
 *
 * @internal
 */
export const MARKER_END_POP = {
	...POINT_POP,
	delay: POINT_POP.duration + ROUTE_DRAW.duration,
} as const
