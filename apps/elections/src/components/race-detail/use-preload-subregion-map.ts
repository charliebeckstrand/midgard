'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import type { MapFeatureCollection } from 'ui/modules/map'
import { COUNTRIES } from '../../countries'
import type { Region } from '../../elections/regions'
import { subregionShapesQuery } from '../../queries/region-queries'
import { loadSubregionMap } from './load-subregion-map'

/**
 * Start the map code and shapes together on a card before a pick, or when a
 * race opens directly. The hidden map in the overview runs its own effects
 * only when visible. The preload uses the shapes from the page when available.
 */
export function usePreloadSubregionMap() {
	const client = useQueryClient()

	return useCallback(
		(region: Region, shapes?: MapFeatureCollection | null) => {
			if (COUNTRIES[region.country].subregion === null) return

			// A speculative load can fail. The map requests the chunk again when it mounts.
			void loadSubregionMap().catch(() => undefined)

			void client.prefetchQuery({
				...subregionShapesQuery(region),
				initialData: shapes ?? undefined,
			})
		},
		[client],
	)
}
