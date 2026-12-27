'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { COUNTRIES } from '../../countries'
import type { Region } from '../../elections/regions'
import { subregionShapesQuery } from '../../queries/region-queries'
import { loadSubregionMap } from './load-subregion-map'

/**
 * Loads the subregion map of a region in the background while the Drawer shows
 * the region: the chunk of the map and the subregion shapes of the region. A
 * race of the region then draws its map with no wait for the network. A country
 * with no subregions has no such map, so it loads nothing.
 *
 * Shapes that the page read on the server fill the entry with no read, as the
 * map does with them (`useSubregionShapes`). The preload can run before the map
 * mounts, so it must not read the shapes that the first paint drew.
 *
 * @param region - The region of the step, or `null` for a closed Drawer.
 * @param shapes - The shapes of the subregions that the page read on the server, or `null`.
 */
export function usePreloadSubregionMap(region: Region | null, shapes: MapFeatureCollection | null) {
	const queryClient = useQueryClient()

	useEffect(() => {
		if (region === null || COUNTRIES[region.country].subregion === null) return

		void loadSubregionMap()

		void queryClient.prefetchQuery({
			...subregionShapesQuery(region),
			initialData: shapes ?? undefined,
		})
	}, [queryClient, region, shapes])
}
