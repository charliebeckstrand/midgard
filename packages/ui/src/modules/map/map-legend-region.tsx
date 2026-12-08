'use client'

import { k } from '../../recipes/kata/map'
import type { MapLegendRange } from './engine/map-legend/plan'
import type { MapLegendProps } from './map-legend'
import { MapLegend } from './map-legend'
import { MapRangeLegend } from './map-range-legend'

/** Props for {@link MapLegendRegion}: the binned switchboard, or the range scale bar when `range` is set. @internal */
type MapLegendRegionProps = Omit<MapLegendProps, 'panel'> & {
	/** Mount the box at all; `false` renders nothing (legend off). */
	show: boolean
	/** Lay the entries out as the side panel: its column is the frame's `k.legend.rail`. */
	aside: boolean
	/** When set, paint the continuous color-scale bar (range mode) instead of the switchboard. */
	range: MapLegendRange | null
}

/**
 * The legend beside or under the plot: the continuous scale bar in range mode,
 * else the binned switchboard in its reserved box. The box owns one row of
 * height. Beside the map, the frame's grid gives it the fixed column of the
 * side panel. The toolbar mounts inside it only once it has buttons, so the
 * frame holds steady while overlay entries load in.
 *
 * @internal
 */
export function MapLegendRegion({ range, show, aside, ...legend }: MapLegendRegionProps) {
	if (range) return <MapRangeLegend {...range} />

	if (!show) return null

	return (
		<div data-slot="map-legend-box" className={k.legend.row}>
			{legend.items.length > 0 && <MapLegend {...legend} panel={aside} />}
		</div>
	)
}
