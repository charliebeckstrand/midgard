'use client'

import { useState } from 'react'
import { cn } from '../../core/cn'
import { useHydrated } from '../../hooks/use-hydrated'
import { k } from '../../recipes/kata/map'
import { ROUTE_HIT_WIDTH, ROUTE_STROKE_WIDTH } from './engine/map-constants'
import { entryDelay } from './map-entry'
import type { MapOverlayHit } from './use-map-overlay'

/** What {@link lineHitProps} needs to build one band. @internal */
type MapLineHitSpec = {
	/** The band's `data-slot` name. */
	slot: string
	/** The path it traces, which is the line's own. */
	d: string
	/**
	 * Whether the mark's own face is a target too, not just the band around its
	 * edge. A zone is a place, so pointing anywhere inside it names it. A route is
	 * a line, and a fill across the ground it spans would swallow every mark
	 * between its ends.
	 */
	face?: boolean
	/** Frame units per device pixel under the plat's zoom; the band's width converts through it. */
	scale: number
	/** The mark's own hit props: `useMapOverlay`'s `hit()` return. */
	hit: MapOverlayHit
}

/** What {@link MapLine} draws. @internal */
type MapLineProps = {
	/** The `data-slot` naming this line: each mark keeps its own part name. */
	slot: string
	/** The path the line traces. */
	d: string
	/**
	 * The stroke's device-pixel width.
	 * @defaultValue {@link ROUTE_STROKE_WIDTH}
	 */
	width?: number
	/** Frame units per device pixel under the plat's zoom; the drawn width converts through it. */
	scale: number
	/** The resolved currentColor stroke class carrying the mark's slot color. */
	className: string
	/** Whether the line draws itself in, in the entry window of its mark (`MapEntry`). */
	animate: boolean
	/** How long the draw waits, in seconds. */
	delay?: number
}

/**
 * The stroked line the map's line-shaped marks draw: a route's whole polyline,
 * a marker's leg between its pins, and a geofence's closed boundary. All three
 * take the same round cap and join, and the same self-drawing reveal.
 *
 * A zone states a `width` of its own, because it reads as context behind the
 * marks rather than as another route drawn around them. A marker's leg gives a
 * `delay`, so it draws after its start pin pops. Nothing else varies.
 *
 * `className` rather than the kata paint object, so this file takes no
 * dependency on the series color vocabulary and stays a shape.
 *
 * @remarks The width is stated in device pixels and converted to frame units
 * here, through {@link MapLineProps.scale}: the multiply `MapDot` takes, and
 * for the reason recorded there. The draw is why a line cares twice over. The
 * draw moves the dash along a `pathLength` of 1 (`k.entry.line.draw`), as a
 * line of a chart draws. A dash under a non-scaling stroke covers only 1/k of
 * its path, so a zoomed route would lose its far end.
 *
 * The gap of the dash starts longer than the line, so a held draw paints no
 * cap at the far end, and does not show the destination before the line gets
 * to it. Under reduced motion the line mounts whole.
 *
 * A line that the server drew takes no dash. The canonical frame of the server
 * scales to meet the box and its strokes do not scale, so a dash would cover
 * only a part of the line there. Such a line does not enter either
 * (`MapEntry`). A line that the client mounts takes the dash, and its box is
 * measured before its first paint.
 *
 * @internal
 */
export function MapLine({
	slot,
	d,
	width = ROUTE_STROKE_WIDTH,
	scale,
	className,
	animate,
	delay,
}: MapLineProps) {
	const hydrated = useHydrated()

	// Whether the client mounted the line, which its first render decides.
	const [mounted] = useState(hydrated)

	const draws = animate && mounted

	return (
		<path
			data-slot={slot}
			d={d}
			fill="none"
			// The draw moves the dash along a length of 1, from none to the whole line.
			pathLength={draws ? 1 : undefined}
			strokeDasharray={draws ? '1 1' : undefined}
			strokeWidth={width * scale}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={cn(className, draws && k.entry.line.draw)}
			style={entryDelay(draws, delay)}
		/>
	)
}

/**
 * The invisible target a line-shaped mark answers on: the band around its
 * stroke, and (for a mark that encloses ground) its face as well. Props
 * rather than a component, which is `dotHitProps`'s discipline and for the
 * reason its doccomment records: a fiber per hit shape was measured and
 * rejected.
 *
 * The band is {@link ROUTE_HIT_WIDTH} in device pixels, WCAG 2.5.8's minimum.
 * The constant explains that a line takes it in place of the 44px a dot claims.
 * It converts to frame units the way the drawn line does. A zoom therefore
 * widens the ground the mark covers, and never the target itself. The `hit`
 * props spread last, so the handlers of the mark win.
 *
 * @internal
 */
export function lineHitProps({ slot, d, scale, hit, face = false }: MapLineHitSpec) {
	return {
		'data-slot': slot,
		d,
		// A face target fills under the even-odd rule, the wash's own, so the ground
		// it claims is the shape a reader can point at: a hole answers no pointer,
		// and the region under it keeps its own hover.
		fill: face ? 'transparent' : 'none',
		fillRule: face ? ('evenodd' as const) : undefined,
		stroke: 'transparent',
		strokeWidth: ROUTE_HIT_WIDTH * scale,
		pointerEvents: face ? ('all' as const) : ('stroke' as const),
		...hit,
	}
}
