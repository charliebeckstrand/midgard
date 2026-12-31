'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { COUNTRIES } from '../../countries'
import type { Region } from '../../elections/regions'
import { subregionShapesQuery } from '../../queries/region-queries'
import { loadSubregionMap } from './load-subregion-map'

/**
 * Load the map code and shapes together when the race offers a map. The
 * overview hides the map in an Activity, so the map's own effects wait until
 * it becomes visible. Other steps of the Drawer need neither download.
 *
 * Shapes that the page read on the server fill the entry with no read, as the
 * map does with them (`useSubregionShapes`). The preload can run before the map
 * mounts, so it must not read the shapes that the first paint drew.
 *
 * @param region - The region of the race.
 * @param shapes - The shapes of the subregions that the page read on the server, or `null`.
 */
export function usePreloadSubregionMap(region: Region, shapes: MapFeatureCollection | null) {
	const queryClient = useQueryClient()

	useEffect(() => {
		if (COUNTRIES[region.country].subregion === null) return

		void loadSubregionMap()

		void queryClient.prefetchQuery({
			...subregionShapesQuery(region),
			initialData: shapes ?? undefined,
		})
	}, [queryClient, region, shapes])
}
