import type { MapGeography } from 'ui/modules/map'
import type { Region, RegionLevel } from '../elections/regions'
import type { CountryReader } from '../server/readers/types'
import type { NationalRace, PaletteSlot, PartySlot } from '../types'

/**
 * The countries of the app, by the lowercase ISO 3166-1 alpha-2 code. Each
 * record of the countries has one entry for each code, so a country with a
 * missing part is a type error.
 */
export type CountryCode = 'br' | 'nz' | 'us'

/** A party with a color of its own. */
export type Party = {
	/** The party, as civicAPI names it, such as `Democratic`. */
	party: string
	/**
	 * Its color. The palette green also marks a call, so only a party with green
	 * in its name takes it. A party that people know by a green takes that green.
	 */
	slot: PartySlot
}

/** A party of the two {@link CountryParties.sides}. Its stripes on a split region take a slot of the palette. */
export type Side = Party & { slot: PaletteSlot }

/** The parties of a country. */
export type CountryParties = {
	/** The parties with a color of their own, in the order of the map legend. */
	parties: readonly Party[]
	/** Each other party: one name on the map legend, and one color. */
	other: Party
	/** The names that civicAPI gives a candidate with no party. They take zinc. */
	none: ReadonlySet<string>
	/**
	 * Two parties that face each other, such as the two of the US. The first
	 * starts the seat chart and the map legend, and the second ends them. A
	 * country with no such pair lists its parties by their seats.
	 */
	sides?: readonly [start: Side, end: Side]
	/** The code of a party in a margin, such as `D` for `Democratic`. */
	code: (party: string) => string
}

/** A source of the data of a country, as the footer names it. */
export type Source = {
	name: string
	href: string
	/** Whether the name takes `the` before it, such as `the IBGE`. */
	article: boolean
}

/** What the screens know of a country. The browser has it for each country. */
export type Country = {
	/** The name of the country, such as `United States`. */
	name: string
	/** The level of its regions, such as the states. */
	region: RegionLevel
	/**
	 * The level of the subregions in each region, with the form of the id of each.
	 * `null` for a country whose results have no level under the region, such as
	 * the electorates of New Zealand. Its regions then have no map and no page.
	 */
	subregion: (RegionLevel & { id: RegExp }) | null
	/** Whether the key of a region is a code that readers know, such as a postal code, which the national map draws. */
	codes: boolean
	/** The regions of the country, by name. */
	regions: readonly Region[]
	/** The parties: the color of each, its place on the map legend and the seat chart, and its code. */
	parties: CountryParties
	/** The source of the results, for the footer. */
	results: Source
	/** The source of the shapes of the maps, for the footer. */
	maps: Source
	/**
	 * Whether civicAPI gives the time of the polls and of the call of a race.
	 * With no times, the screens leave out each part that shows one.
	 */
	times: boolean
}

/** A topology, and the name of its object that holds the shapes. */
export type Atlas = { topology: MapGeography; object: string }

/**
 * An atlas of the regions of a country. The regions of some countries cover the
 * land more than once, such as the general and the Māori electorates of New
 * Zealand. Such a country has one atlas for each cover.
 */
export type RegionAtlas = Atlas & {
	/** The name of the atlas in the switch over the national map. A country with one atlas has none. */
	label?: string
}

/** The subregions of a country, and how to read the id of each. */
export type SubregionAtlas = {
	/** The topologies that hold the subregions: one for the country, or one for each region. */
	atlases: readonly Atlas[]
	/** The id of the region that holds a subregion, such as `13` for the county `13121`. */
	regionId: (id: string) => string
	/** Whether a subregion is a city that is not part of a county. */
	city: (id: string) => boolean
}

/** What only the server knows of a country. */
export type CountryServer = {
	/** Reads the civicAPI answers of the country, or `null` for a country with only declared results. */
	reader: CountryReader | null
	/** The declared results that the repository holds, by the name that a contest gives (`declared`). */
	declared: Readonly<Record<string, NationalRace>>
	/** The shapes of the subregions, which are too large for the browser, or `null` for a country with none. */
	subregions: SubregionAtlas | null
}
