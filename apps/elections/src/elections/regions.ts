import { foldText } from 'ui/core'
import { COUNTRIES } from '../countries'
import type { CountryCode } from '../countries/types'

/**
 * The regions of each country, in two levels: the regions of the country, such
 * as the states of the US, and the subregions in each, such as its counties.
 * The screens take each word for a place from its level, never from a literal.
 *
 * The regions are in the folder of their country (`countries`). They are few, so
 * they are in the code of the browser. The subregions are many, so the server
 * holds them (`server/subregions.ts`).
 *
 * A district is not a region: it is a seat, which a race fills.
 */

/** One level of the regions of a country, such as its states. */
export type RegionLevel = {
	/** The name of the level in lower case, such as `state` or `county`. */
	slug: string
	/** The name of one region of the level, such as `County`. */
	label: string
	/** The name of many regions of the level, such as `Counties`. */
	plural: string
}

/** A region of a country, such as a state of the US or an electorate of New Zealand. */
export type Region = {
	country: CountryCode
	/** The key of the region in an address and in the results, such as `ga`. */
	key: string
	name: string
	/** The id of its shape in the atlas of the country, such as the FIPS code `13`. */
	id: string
	/** The IANA time zone of the region, such as `America/Chicago`. */
	zone: string
}

/** A subregion, such as a county of the US. */
export type Subregion = {
	/** The id in the results and in the atlas, such as the FIPS code `13121`. */
	id: string
	name: string
	/** The key of the region that holds it, such as `ga`. */
	parent: string
}

/** The size of the square that holds the outline of a subregion, in units of its path. */
export const OUTLINE_SIZE = 48

/** A subregion with its outline, as the search shows it. */
export type SubregionShape = Subregion & {
	/** The path data of the outline, in a square of {@link OUTLINE_SIZE} units. */
	path: string
}

/**
 * The segment of a region in the URL: its name in lower case with no accents,
 * and with a hyphen for each space, such as `new-york` or `sao-paulo`.
 */
export function regionSlug(region: Region): string {
	return foldText(region.name).replaceAll(' ', '-')
}

/**
 * Whether the regions of a country have pages. The page of a region is a map of
 * its subregions, so a region with no subregions has none.
 */
export function hasRegionPages(country: CountryCode): boolean {
	return COUNTRIES[country].subregion !== null
}

/** The regions of each country, by one of their texts. */
function indexRegions(text: (region: Region) => string): ReadonlyMap<string, Region> {
	return new Map(
		Object.values(COUNTRIES).flatMap(({ regions }) =>
			regions.map((region) => [`${region.country}:${text(region)}`, region] as const),
		),
	)
}

const byKey = indexRegions((region) => region.key)

const byId = indexRegions((region) => region.id)

const bySlug = indexRegions(regionSlug)

/** The region of a key, such as `ga`, or `undefined` for a key that names none in the country. */
export function findRegion(country: CountryCode, key: string): Region | undefined {
	return byKey.get(`${country}:${key}`)
}

/** The region of the id of a shape, such as `13`, or `undefined` for an id that names none in the country. */
export function findRegionById(country: CountryCode, id: string): Region | undefined {
	return byId.get(`${country}:${id}`)
}

/** The region of a segment of the URL, such as `new-york`, or `undefined` for a segment that names none in the country. */
export function findRegionBySlug(country: CountryCode, slug: string): Region | undefined {
	return bySlug.get(`${country}:${slug}`)
}
