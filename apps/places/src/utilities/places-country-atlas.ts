import { queryOptions } from '@tanstack/react-query'
import { geoArea, geoBounds } from 'd3-geo'
import type { MapFeatureCollection, MapPolygons, MapTopology } from 'ui/modules/map'
import { atlasBounded, atlasRegions } from './places-atlas'
import type { BoundedRegion } from './places-geography'
import { boundRegions, decodeRegions, namedRegion, nearParts } from './places-geography'
import { PUERTO_RICO, UNITED_STATES, drawnRegions } from './places-view'

/**
 * The territories that the atlases of the countries have as countries and the states atlas has
 * as regions of the United States. A record there is in the United States, so
 * none of them has a map of its own.
 */
const UNITED_STATES_TERRITORIES = new Set([
	'American Samoa',
	'Guam',
	'N. Mariana Is.',
	PUERTO_RICO,
	'U.S. Virgin Is.',
])

/**
 * How far from the box of the country at home ({@link HOME_KM}) a part of that country still draws
 * on the map of the country, in kilometers.
 *
 * A country can hold land across an ocean. The fine atlas draws the Caribbean
 * islands of the Netherlands, and a frame that fits them shows the Netherlands
 * 23 times smaller. The islands that a reader expects are nearer: Rhodes,
 * Shetland, Jeju, and Okinawa draw. Madeira, the Canary Islands, and the
 * Galápagos do not.
 */
const NEAR_KM = 500

/**
 * How far from the box of its largest part a part of a country in the world map
 * is still at home, in kilometers. The world map draws French Guiana as a part
 * of France, and a frame that fits the two shows mostly ocean. Svalbard and
 * Papua are nearer than this to the largest part of their country.
 */
const HOME_KM = 2000

/** The geometry of the countries: where each one is, and what the map of one country draws. */
export type CountryAtlas = {
	/** Each country beside its box, to find the country of a record. */
	bounded: () => readonly BoundedRegion[]
	/**
	 * What the map of the country `name` draws, as a collection of one, or `null`
	 * where the atlas does not have that country. A country keeps its identity
	 * from call to call, because the map fits again for a new one.
	 */
	map: (name: string) => MapFeatureCollection | null
}

/** Keeps the map that `cut` gives for each country. */
function heldMaps(cut: (name: string) => MapFeatureCollection | null): CountryAtlas['map'] {
	const maps = new Map<string, MapFeatureCollection | null>()

	return (name) => {
		const held = maps.get(name)

		if (held !== undefined) return held

		const map = cut(name)

		maps.set(name, map)

		return map
	}
}

/**
 * The regions with each territory under the name of the United States. A record
 * off the coast of a territory thus takes the United States, and not the next
 * foreign island.
 */
function territoriesJoined(regions: readonly BoundedRegion[]): readonly BoundedRegion[] {
	return regions.map((region) =>
		UNITED_STATES_TERRITORIES.has(region.name) ? { ...region, name: UNITED_STATES } : region,
	)
}

/** The parts of a country in the world map that are at home ({@link HOME_KM}). */
function homeParts(name: string): MapFeatureCollection | null {
	const country = namedRegion(atlasRegions('countries'), name)

	const geometry = country?.features[0]?.geometry

	if (country === null || geometry?.type !== 'MultiPolygon') return country

	const parts = (geometry.coordinates as MapPolygons).map((coordinates) => ({
		type: 'Polygon' as const,
		coordinates: coordinates as [number, number][][],
	}))

	const largest = parts.reduce((held, part) => (geoArea(part) > geoArea(held) ? part : held))

	return nearParts(country, geoBounds(largest), HOME_KM)
}

/** The world map of {@link WORLD_COUNTRIES}, measured on the first record that asks. */
let world: readonly BoundedRegion[] | undefined

/**
 * The countries as the world map draws them. The app has them from the first
 * render, and it uses them until {@link countryAtlasQuery} settles. They lack
 * the countries of `SMALL_COUNTRIES`.
 */
export const WORLD_COUNTRIES: CountryAtlas = {
	bounded: () => {
		world ??= territoriesJoined(atlasBounded('countries'))

		return world
	},
	map: heldMaps(homeParts),
}

/** The {@link CountryAtlas} of the fine topology. */
function fineAtlas(topology: MapTopology): CountryAtlas {
	const regions = drawnRegions(decodeRegions(topology, 'countries'))

	if (regions === null) throw new Error('The atlas of the countries holds no regions')

	let bounded: readonly BoundedRegion[] | undefined

	return {
		bounded: () => {
			bounded ??= territoriesJoined(boundRegions(regions))

			return bounded
		},
		map: heldMaps((name) => {
			if (UNITED_STATES_TERRITORIES.has(name)) return null

			const fine = namedRegion(regions, name)

			const [home] = boundRegions(WORLD_COUNTRIES.map(name))

			return fine === null || home === undefined ? fine : nearParts(fine, home.bounds, NEAR_KM)
		}),
	}
}

/** The load of the fine atlas, held so that each caller gets the same maps. */
let load: Promise<CountryAtlas> | undefined

/**
 * Loads the countries at 50m, the fine cut of `world-atlas`: a coastline that
 * holds at the zoom of a city, and the small countries that the 110m world
 * leaves out, such as Singapore. The 10m cut is five times larger again.
 *
 * It is a chunk of its own, because it is larger than the rest of the geometry
 * together and a reader of the world does not need it. A failed load leaves
 * nothing, so the next call tries again. Its error is the text that the app shows.
 */
export function loadCountryAtlas(): Promise<CountryAtlas> {
	load ??= import('world-atlas/countries-50m.json').then(
		(module) => fineAtlas(module.default),
		(error: unknown) => {
			load = undefined

			throw new Error('The map of this country did not load. Check the connection and try again.', {
				cause: error,
			})
		},
	)

	return load
}

/**
 * The query of the fine atlas in the browser. The atlas never changes, so the
 * query runs one time and keeps its answer.
 *
 * The query cache of a render on the server is empty, and so is the cache at
 * hydration. The two renders thus both draw {@link WORLD_COUNTRIES}.
 */
export const countryAtlasQuery = queryOptions({
	queryKey: ['country-atlas'],
	queryFn: loadCountryAtlas,
	staleTime: Number.POSITIVE_INFINITY,
	gcTime: Number.POSITIVE_INFINITY,
	structuralSharing: false,
})
