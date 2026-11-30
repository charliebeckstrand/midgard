/**
 * The standing pick on an overlay mark, drawn behind the mark it marks. It is
 * the mark's own shape in the selection ink, widened by
 * {@link MARK_SELECTED_HALO}, so the neutral shows as a band around the edge.
 * Behind rather than over, so the mark's color, its count, and its geometry all
 * read through untouched. It is the region ring's `fill="none"` discipline, in
 * the one form a stroke-painted mark allows.
 *
 * A halo draws outside its mark's dim wrapper. A pick made before the pointer
 * arrived therefore still marks its mark while the pointer isolates elsewhere.
 * The halo never answers the pointer: the mark's own hit shape stays the sole
 * target, so the hover resolve can't read one mark twice.
 *
 * Widths are stated in device pixels, like every other mark spec, and convert to
 * frame units through the plat's zoom scale: the multiply {@link MapDot}
 * records. A halo takes the same `scale` its mark took. The band around the edge
 * therefore holds at every view, rather than closing up as the mark grows.
 */

import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { MARK_SELECTED_HALO } from './engine/map-constants'
import type { MapPoint2D, MapPointShape } from './engine/types'
import { MapDot } from './map-dot'

/** The selection ink, off the pointer: one treatment for both halo shapes. @internal */
const HALO = cn('pointer-events-none', ...k.selected)

/** Props for {@link MapHalo}. @internal */
type MapHaloProps = {
	/** The halo's `data-slot` name, naming the mark it stands behind. */
	slot: string
	/** The mark's own path data: the halo traces it, so the two can never diverge. */
	d: string
	/** The mark's own stroke width in device pixels; the halo takes it plus the clear space either side. */
	width: number
	/** Frame units per device pixel under the plat's zoom; the drawn width converts through it. */
	scale: number
}

/** A picked line's halo: a route, a marker's connector, a geofence's boundary. @internal */
export function MapHalo({ slot, d, width, scale }: MapHaloProps) {
	return (
		<path
			data-slot={slot}
			d={d}
			fill="none"
			strokeWidth={(width + MARK_SELECTED_HALO * 2) * scale}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={HALO}
		/>
	)
}

/** Props for {@link MapDotHalo}. @internal */
type MapDotHaloProps = {
	/** The halo's `data-slot` name, naming the mark it stands behind. */
	slot: string
	/** The dot's projected frame position. */
	at: MapPoint2D
	/** The dot's own radius in device pixels; the halo takes it plus the clear space. */
	radius: number
	/** The dot's own shape, which the halo takes too. */
	shape?: MapPointShape | undefined
	/** Frame units per device pixel under the plat's zoom, passed through to the dot. */
	scale: number
}

/**
 * A picked dot's halo: a point, a marker pin, one of a `MapPoints` set. It is
 * the dot itself, one clear space wider and in the selection ink. Drawing it
 * through {@link MapDot} keeps the dot's own spec in the one file that owns it.
 * That spec is the zero-length capped stroke, and the one multiply that
 * converts its radius. A square dot therefore gets a square halo.
 *
 * @internal
 */
export function MapDotHalo({ slot, at, radius, shape, scale }: MapDotHaloProps) {
	return (
		<MapDot
			slot={slot}
			at={at}
			radius={radius + MARK_SELECTED_HALO}
			shape={shape}
			scale={scale}
			className={HALO}
		/>
	)
}
