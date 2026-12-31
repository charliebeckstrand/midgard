'use client'

import type { QueryClient } from '@tanstack/react-query'
import { queryOptions, skipToken, useQueries, useQuery } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import type { MapFeatureCollection } from 'ui/modules/map'
import { fetchSubregionResults, fetchSubregionShapes, fetchSubregions } from '../api/region-api'
import { COUNTRIES } from '../countries'
import type { CountryCode } from '../countries/types'
import type { Region, SubregionShape } from '../elections/regions'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import type { SubregionResults } from '../types'
import { useResultSeed } from './result-queries'
import type { SearchReads } from './search-reads'
import { searchReads } from './search-reads'

/**
 * The read of the shapes of the subregions of a region. The shapes do not change
 * while the app runs, so a region reads them once. The card and the Drawer
 * use the same query to share a pending or completed read with the map.
 */
export function subregionShapesQuery(region: Region) {
	return queryOptions({
		queryKey: ['subregion-shapes', region.country, region.key],
		queryFn: ({ signal }) => fetchSubregionShapes(region, signal),
		staleTime: Number.POSITIVE_INFINITY,
	})
}

/**
 * The shapes of the subregions of a region, for the map of the Drawer and of the
 * page of the region. The shapes do not change while the app runs, so shapes
 * that the page read on the server fill the entry with no read. They go in as
 * a plain `initialData` and not through `seededQuery`: the Drawer prefetch and
 * the page of the region share the entry, and a `gcTime` of `0` drops it
 * (CONVENTIONS §6.4).
 *
 * @param seed - The shapes of the region that the page read on the server, or `null`.
 */
export function useSubregionShapes(region: Region, seed: MapFeatureCollection | null) {
	return useQuery({ ...subregionShapesQuery(region), initialData: seed ?? undefined })
}

/** The read of the subregions of a country, which do not change while the app runs. */
function subregionsQuery(country: CountryCode) {
	return queryOptions({
		queryKey: ['subregions', country],
		queryFn: ({ signal }) => fetchSubregions(country, signal),
		staleTime: Number.POSITIVE_INFINITY,
	})
}

/**
 * The subregions of some countries, by the code of the country, for a search. A
 * country that is not read yet, whose read failed, or that has no subregions is
 * not in the map.
 *
 * @returns The subregions, the loading state, and a way to retry failed reads.
 */
export function useSubregions(countries: readonly CountryCode[]): SearchReads & {
	subregions: ReadonlyMap<CountryCode, readonly SubregionShape[]>
} {
	const read = countries.filter((country) => COUNTRIES[country].subregion !== null)

	const reads = useQueries({ queries: read.map(subregionsQuery) })

	return {
		subregions: new Map(
			reads.flatMap(({ data }, index) => {
				const country = read[index]

				return data === undefined || country === undefined ? [] : [[country, data] as const]
			}),
		),
		...searchReads(reads),
	}
}

/**
 * The name of a subregion that the search read before, or `undefined`. Thus a
 * pick in the search shows the name of the subregion before its results load.
 */
export function cachedSubregionName(
	client: QueryClient,
	country: CountryCode,
	id: string,
): string | undefined {
	return client
		.getQueryData(subregionsQuery(country).queryKey)
		?.find((subregion) => subregion.id === id)?.name
}

/**
 * The results of an election in a subregion, for its overview in the Drawer, or
 * no read for `null`. The data is `null` for a subregion that the region does
 * not have. `seed` is the read of the page for the step of the address, and a
 * newer seed replaces the data, as the race of the Drawer does (`useRace`).
 *
 * @param enabled - Whether to read. With `false`, the data is only what a read
 * before it left in the cache.
 */
export function useSubregionResults(
	election: Election,
	region: Region | null,
	subregion: string | null,
	seed: Seed<SubregionResults | null> | null,
	enabled: boolean,
) {
	const queryKey = ['subregion-results', electionPath(election), region?.key, subregion]

	const options = useResultSeed(queryKey, seed)

	return useQuery({
		queryKey,
		queryFn:
			region === null || subregion === null
				? skipToken
				: ({ signal }) => fetchSubregionResults(election, region, subregion, signal),
		enabled: enabled && region !== null && subregion !== null,
		...options,
	})
}
