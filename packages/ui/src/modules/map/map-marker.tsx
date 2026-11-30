'use client'

import { useCallback, useId, useMemo } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { useMapPlat } from './context'
import { markTargets } from './engine/map-cluster/crowd'
import { ownGround } from './engine/map-cluster/ground'
import { PIN_RADIUS, ROUTE_STROKE_WIDTH } from './engine/map-constants'
import { lineAnchor, linePath } from './engine/map-geometry/mark'
import { MARKER_DRAW, MARKER_END_POP, POINT_POP } from './engine/map-motion'
import type { MapEntryDot } from './engine/map-overlay/entry'
import type { LngLat, MapPoint2D } from './engine/types'
import { dotHitProps, MapDot, MapDotClip } from './map-dot'
import { MapDotHalo, MapHalo } from './map-halo'
import { lineHitProps, MapLine } from './map-line'
import { type MapOverlayProps, useMapOverlay } from './use-map-overlay'

/** Props for {@link MapMarker}. */
export type MapMarkerProps = MapOverlayProps & {
	/** The journey's origin pin. */
	start: LngLat
	/** The journey's destination pin. */
	end: LngLat
	/**
	 * The connecting geometry: a {@link fetchOsrmRoute} answer's `route.path`.
	 * A straight line when omitted or empty (a totals-only routed leg).
	 */
	path?: LngLat[]
}

/**
 * An origin and a destination pin with the route connecting them. It is the
 * map's origin → destination mark, registered in the plat's legend as one
 * toggleable, focusable entry. Both pins are solid dots in the marker's slot
 * color.
 *
 * A hover on any part raises the tooltip with the marker's name and detail, and
 * isolates the pair. Every other mark recedes, as under its legend entry's
 * focus. With `onClick` set, every part answers a click, and the
 * keyboard cursor picks the marker with Enter or Space. The plat's
 * `selectedOverlays` halo both pins and the leg between them, for as long as they
 * name this mark.
 *
 * Another mark's dot can stand close enough that a pin's target would overlap it.
 * The pin's circle is then clipped to the ground nearer to the pin, as a
 * {@link MapPoint}'s is. The contested middle divides once, along the line midway
 * between the two, and does not go to whichever mark drew last.
 *
 * @remarks Renders only inside {@link MapPlat}. Pins and connector are stated in
 * device pixels, so a zoom widens the ground under them and never the marks
 * themselves. Under the plat's `animate` the journey plays in travel order. The
 * origin pin pops, the connector draws itself in from it, then the destination
 * pin pops as the line lands. Direction therefore reads from the reveal. A pin
 * whose position the projection drops is omitted; the connector still draws
 * through the surviving geometry.
 */
export function MapMarker({ start, end, path, ...shared }: MapMarkerProps) {
	// Keyed on the ordinates rather than on the tuples: an inline `start={[15, 5]}`
	// is a fresh array every render, and this feeds the projection memo below as a
	// dependency (keyed on the tuples, that memo would never hold for such a
	// caller, and a marker with no routed path would re-project and re-stringify
	// its whole connector on each render of the parent).
	const [startLng, startLat] = start

	const [endLng, endLat] = end

	const pins = useMemo<[LngLat, LngLat]>(
		() => [
			[startLng, startLat],
			[endLng, endLat],
		],
		[startLng, startLat, endLng, endLat],
	)

	const points = useMemo<LngLat[]>(() => (path && path.length > 0 ? path : pins), [path, pins])

	// The projector, read here rather than off the registration below: the stop this marker
	// registers depends on whether it draws, so the leg and the pins resolve before the
	// registration does.
	const { project } = useMapPlat()

	// Memoized so a re-render for the dim, the pick, or the zoom scale does not
	// re-project and re-stringify the whole connector.
	// `points` holds through the memo above whatever shape the caller writes, and
	// `project` identity holds until the measured refit.
	const d = useMemo(() => linePath(points, project), [points, project])

	// Memoized rather than called inline, because `projectPoint` hands back a fresh
	// `{ x, y }` per call, so an unmemoized pin is a new identity every render and
	// the target memo below, whose deps they are, would never hold.
	const from = useMemo(() => project(pins[0]), [project, pins])

	const to = useMemo(() => project(pins[1]), [project, pins])

	// A marker that draws no leg and no pin takes no stop, so the cursor only stands where the map
	// draws. Keyed on whether it draws, so a refit keeps the identity.
	const drawn = d !== '' || from !== null || to !== null

	// The keyboard stands on the middle of the leg, and the dot pool holds the two pins. Each is
	// held on what it reads, because a new identity of `dots` tells the plat's pool that the pins
	// moved.
	const stops = useCallback(() => (drawn ? lineAnchor(points) : []), [drawn, points])

	const dots = useCallback(
		(): MapEntryDot[] => pins.map((at) => ({ at, radius: PIN_RADIUS })),
		[pins],
	)

	const {
		slot,
		hidden,
		spare,
		unitsPerPixel,
		animate,
		dim,
		selected,
		onPointerLeave,
		neighbors,
		hit,
	} = useMapOverlay({
		...shared,
		kind: 'marker',
		swatch: 'line',
		stops,
		dots,
	})

	// The shared rule, over the pair at once: the pins are each other's
	// neighbors, so a short leg is this mark's own crowding case (a target on one
	// end covering the other would take that pin's readout with it).
	//
	// Memoized above the guard rather than resolved below it. Below, a toggled-off
	// marker paid nothing. But the mark re-renders each time its dim changes,
	// which a crossing onto or off any mark does, and `spare` is a grid walk per
	// pin.
	const [startTarget, endTarget] = useMemo(
		() =>
			markTargets(
				[
					{ at: from, radius: PIN_RADIUS },
					{ at: to, radius: PIN_RADIUS },
				],
				unitsPerPixel,
				spare,
			),
		[from, to, unitsPerPixel, spare],
	)

	const clipId = useId()

	// The ground each pin keeps against the other marks' dots, as `MapPoint` reads its own, and the
	// id of the clip that bounds it. `undefined` where no neighbor is close enough to want any. The
	// two pins of this mark are not each other's neighbors here, since `markTargets` above already
	// divides a short leg. Memoized above the guard, for the reason `MapPoint` gives.
	const [startClip, endClip] = useMemo(() => {
		const others = neighbors()

		const clip = (pin: MapPoint2D | null, id: string) => {
			const ground =
				pin === null ? null : ownGround({ at: pin, radius: PIN_RADIUS }, others, unitsPerPixel)

			return ground === null ? undefined : { id, ground }
		}

		return [clip(from, `${clipId}-start-hit`), clip(to, `${clipId}-end-hit`)] as const
	}, [from, to, neighbors, unitsPerPixel, clipId])

	if (slot === undefined || hidden || !drawn) return null

	const paint = k.series[slot]

	// Joined once: the three shapes below all draw in it.
	const stroke = cn(...paint.stroke)

	return (
		<>
			{/* One pick, three shapes. A marker is its pair of pins and the leg
			    between them. The halo therefore marks all of what the mark draws,
			    rather than the one anchor its stop sits at. */}
			{selected && (
				<>
					{d !== '' && (
						<MapHalo
							slot="map-marker-selected"
							d={d}
							width={ROUTE_STROKE_WIDTH}
							scale={unitsPerPixel}
						/>
					)}

					{from && (
						<MapDotHalo
							slot="map-marker-start-selected"
							at={from}
							radius={PIN_RADIUS}
							scale={unitsPerPixel}
						/>
					)}

					{to && (
						<MapDotHalo
							slot="map-marker-end-selected"
							at={to}
							radius={PIN_RADIUS}
							scale={unitsPerPixel}
						/>
					)}
				</>
			)}

			<g data-slot="map-marker" className={dim} onPointerLeave={onPointerLeave}>
				{d !== '' && (
					<MapLine
						slot="map-marker-path"
						d={d}
						scale={unitsPerPixel}
						className={stroke}
						animate={animate}
						transition={MARKER_DRAW}
					/>
				)}

				{from && (
					<MapDot
						slot="map-marker-start"
						at={from}
						radius={PIN_RADIUS}
						scale={unitsPerPixel}
						className={stroke}
						animate={animate}
						transition={POINT_POP}
					/>
				)}

				{to && (
					<MapDot
						slot="map-marker-end"
						at={to}
						radius={PIN_RADIUS}
						scale={unitsPerPixel}
						className={stroke}
						animate={animate}
						transition={MARKER_END_POP}
					/>
				)}

				{d !== '' && (
					<path
						{...lineHitProps({ slot: 'map-marker-hit', d, scale: unitsPerPixel, hit: hit() })}
					/>
				)}

				{from && (
					<circle
						{...dotHitProps({
							slot: 'map-marker-start-hit',
							at: from,
							hit: hit(),
							scale: unitsPerPixel,
							target: startTarget,
							clip: startClip?.id,
						})}
					/>
				)}

				{to && (
					<circle
						{...dotHitProps({
							slot: 'map-marker-end-hit',
							at: to,
							hit: hit(),
							scale: unitsPerPixel,
							target: endTarget,
							clip: endClip?.id,
						})}
					/>
				)}

				{startClip && <MapDotClip {...startClip} />}

				{endClip && <MapDotClip {...endClip} />}
			</g>
		</>
	)
}
