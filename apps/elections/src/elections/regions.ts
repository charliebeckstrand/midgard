import { foldText } from 'ui/core'
import { BR } from './br-regions'
import { US } from './us-regions'

/**
 * The regions of each country, in two levels: the regions of the country, such
 * as the states of the US, and the subregions in each, such as its counties.
 * The screens take each word for a place from its level, never from a literal.
 *
 * A new country is one more entry of {@link COUNTRIES}, with the parts that the
 * README lists. The regions are few, so they
 * are in the code of the browser. The subregions are many, so the server holds
 * them (`server/subregions.ts`).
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

/** A region of a country, such as a state of the US. */
export type Region = {
	/** The lowercase ISO 3166-1 alpha-2 code of the country, such as `us`. */
	country: string
	/** The key of the region in an address and in civicAPI, such as `ga`. */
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

/** The two levels of a country, and its regions. */
export type CountryRegions = {
	region: RegionLevel
	/** The level of the subregions, with the form of the id of each. */
	subregion: RegionLevel & { id: RegExp }
	/** The regions of the country, by name. */
	regions: readonly Region[]
}

/** The regions of each country, by its code. */
const COUNTRIES: Readonly<Record<string, CountryRegions>> = { br: BR, us: US }

/** Whether the app has the regions of a country. */
export function hasRegions(country: string): boolean {
	return Object.hasOwn(COUNTRIES, country)
}

/** The levels and the regions of a country. A country of an election must have them, so a code with none throws. */
export function countryRegions(country: string): CountryRegions {
	const found = COUNTRIES[country]

	if (found === undefined) throw new Error(`The country ${country} has no regions.`)

	return found
}

/**
 * The segment of a region in the URL: its name in lower case with no accents,
 * and with a hyphen for each space, such as `new-york` or `sao-paulo`.
 */
export function regionSlug(region: Region): string {
	return foldText(region.name).replaceAll(' ', '-')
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
export function findRegion(country: string, key: string): Region | undefined {
	return byKey.get(`${country}:${key}`)
}

/** The region of the id of a shape, such as `13`, or `undefined` for an id that names none in the country. */
export function findRegionById(country: string, id: string): Region | undefined {
	return byId.get(`${country}:${id}`)
}

/** The region of a segment of the URL, such as `new-york`, or `undefined` for a segment that names none in the country. */
export function findRegionBySlug(country: string, slug: string): Region | undefined {
	return bySlug.get(`${country}:${slug}`)
}
