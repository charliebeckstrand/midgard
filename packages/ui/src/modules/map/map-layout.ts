/**
 * The classes that lay out the map frame: the frame, and the band of the plot
 * and a side legend. {@link MapFrame} and {@link MapSkeleton} read the one rule,
 * so the skeleton reserves the box that the map takes. The skeleton renders on
 * the server, so this file has no `'use client'`.
 */

import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import type { MapLegendRail } from './engine/map-legend/plan'
import type { MapLegendPlacement } from './engine/types'

/**
 * The classes of the frame, a query container. A side legend therefore lays out
 * against the map's own width and not the viewport's: a map in a narrow column
 * stacks its legend on a wide screen too. The floor (`min-w-48`, the rail's own
 * width) stops a squeezed container from shrinking the map to a speck.
 *
 * A free-form `fill` frame takes the height of its container (`h-full`), so the
 * plot has a real height to grow into. Every other mode reserves the height from
 * the width of the plot, and needs none.
 *
 * @internal
 */
export function mapFrameLayout(fill: boolean): string {
	return cn('@container flex min-w-48 flex-col', k.frame, fill && 'h-full')
}

/**
 * The classes of the band of the plot and a side legend: the grid of
 * {@link k.legend.rail}. With no legend at the side, the plot has the one
 * column.
 *
 * @internal
 */
export function sideBand(placement: MapLegendPlacement, rail: MapLegendRail | null): string {
	if (rail === null) return cn('grid grid-cols-1', k.frame)

	return cn(
		k.legend.rail.band,
		'@lg:items-center',
		k.frame,
		k.legend.rail[rail],
		k.legend.rail[placement === 'left' ? 'left' : 'right'],
	)
}
