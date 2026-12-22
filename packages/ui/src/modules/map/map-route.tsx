'use client'

import { useCallback, useMemo } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { useMapPlat } from './context'
import { OVERLAY_SWATCH, ROUTE_STROKE_WIDTH } from './engine/map-constants'
import { lineAnchor, linePath } from './engine/map-geometry/mark'
import type { LngLat } from './engine/types'
import { MapEntry } from './map-entry'
import { MapHalo } from './map-halo'
import { MapLine, lineHitProps } from './map-line'
import type { MapOverlayProps } from './use-map-overlay'
import { useMapOverlay } from './use-map-overlay'

/** Props for {@link MapRoute}. */
export type MapRouteProps = MapOverlayProps & {
	/**
	 * Waypoints in travel order, drawn as straight segments. Optional when a
	 * `path` is supplied: a routed leg already carries its geometry.
	 * @defaultValue []
	 */
	stops?: LngLat[]
	/**
	 * Street-following geometry that hugs the road instead of cutting straight
	 * between waypoints: a {@link fetchOsrmRoute}
	 * answer's `route.path`. Wins over `stops` when both are given and it has geometry;
	 * an empty `path` (a totals-only routed leg) falls back to `stops`.
	 */
	path?: LngLat[]
}

/** A route with no stops, shared so its identity holds across renders. @internal */
const NO_STOPS: LngLat[] = []

/**
 * A route drawn over the geography: a round-joined polyline through its
 * stops, or along a street-following `path`. It registers in the plat's
 * legend as its own toggleable, focusable entry. A hover on the line raises
 * the tooltip with the route's name and detail, and isolates the route.
 * Every other mark recedes, as under its legend entry's focus.
 *
 * A wide invisible hit stroke keeps the thin line aimable. With `onClick` set, that
 * stroke answers a click and the keyboard cursor picks the route with Enter
 * or Space. The plat's `selectedOverlays` halo the whole line for as long as
 * they name this mark.
 *
 * @remarks Renders only inside {@link MapPlat}. The line's width is stated in
 * CSS pixels, so a zoom widens the ground the route covers and never the
 * line. Under the plat's `animate` the route draws itself in along its length,
 * the same draw as the lines of a chart.
 */
export function MapRoute({ stops, path, ...shared }: MapRouteProps) {
	// The drawn geometry: a routed `path` with coordinates wins; an empty one (a
	// `false`-overview leg carries totals but no line) falls back to the stops.
	// Memoized, and empty through one shared array, so the stops below and the
	// path keep their identity until the route moves.
	const points = useMemo(
		() => (path && path.length > 0 ? path : (stops ?? NO_STOPS)),
		[path, stops],
	)

	// The projector, read here rather than off the registration below: the stop
	// this route registers depends on whether its path draws, so the path has to
	// resolve before the registration does.
	const { project } = useMapPlat()

	// Memoized so a re-render for the dim, the pick, or the zoom scale does not
	// re-project and re-stringify the whole polyline;
	// `project` identity holds until the measured refit, and `path` / `stops`
	// are the caller's stable refs.
	const d = useMemo(() => linePath(points, project), [points, project])

	// A route that draws no line (one stop, or fewer than two that project) takes
	// no stop, so the cursor only stands where the map draws. The stop is a frame
	// point, so a refit moves it and gives it a new identity.
	const drawn = d !== ''

	const anchor = useCallback(
		() => (drawn ? lineAnchor(points, project) : []),
		[drawn, points, project],
	)

	const { slot, hidden, unitsPerPixel, animate, dim, selected, onPointerLeave, hit } =
		useMapOverlay({
			...shared,
			kind: 'route',
			swatch: OVERLAY_SWATCH.route,
			stops: anchor,
			drawn,
		})

	if (hidden || !drawn) return null

	return (
		<>
			{selected && (
				<MapHalo slot="map-route-selected" d={d} width={ROUTE_STROKE_WIDTH} scale={unitsPerPixel} />
			)}

			<MapEntry animate={animate} className={dim} onPointerLeave={onPointerLeave}>
				<MapLine
					slot="map-route"
					d={d}
					scale={unitsPerPixel}
					className={cn(...k.series[slot].stroke)}
					animate={animate}
				/>

				<path {...lineHitProps({ slot: 'map-route-hit', d, scale: unitsPerPixel, hit: hit() })} />
			</MapEntry>
		</>
	)
}
