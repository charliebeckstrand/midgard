import type { MapSeriesColor } from 'ui/modules/map'
import type { DateText } from 'ui/server'

/** A series slot of the data-viz palette, with a step for light and for dark mode. */
export type PaletteSlot = MapSeriesColor

/**
 * The color of a party, unique in its country: a slot of the palette, or the
 * color that people know the party by. That is a hex color, or a
 * `light-dark(…)` of two where the color is too dark for dark mode.
 */
export type PartySlot = PaletteSlot | (string & {})

/** One candidate of a race, or of one subregion of a race. */
export type Candidate = {
	name: string
	/** The party, as civicAPI names it, such as `Democratic`. */
	party: string
	/** The color of the party. */
	slot: PartySlot
	votes: number
	/** The share of the votes, from 0 to 100. */
	percent: number
	/** The candidate won a seat, as the reader of the country gives it. */
	winner: boolean
	incumbent: boolean
}

/** The result of a race in one subregion, such as a county, joined to the atlas of the subregions by its id. */
export type RegionResult = {
	/** The id of the subregion in the atlas, such as the FIPS code `13121`. */
	id: string
	name: string
	/** The percent of the expected vote that is in, from 0 to 100. */
	reporting: number
	/**
	 * The count of the subregion ended: its vote is fully in, or its race is fully
	 * in and called. civicAPI leaves many subregions of an ended race at a lower
	 * percent reporting.
	 */
	counted: boolean
	/** The candidates, most votes first. */
	candidates: Candidate[]
}

/** One race, as `race/{id}` gives it. */
export type Race = {
	/** The candidates who advance to another round. */
	finalists?: string[]
	id: number
	/** A special election, such as the Ohio Senate race of 2026. */
	special: boolean
	/** The percent of the expected vote that is in, from 0 to 100. */
	reporting: number
	/** When civicAPI last changed the race, as an ISO time. */
	updated: string
	/** When the polls closed, where civicAPI gives it, with its text in the zone of the region. */
	pollsClose: DateText | null
	/** When civicAPI called the race, where it gives it, with its text in the zone of the region. */
	calledAt: DateText | null
	/** The candidates, most votes first. */
	candidates: Candidate[]
	/**
	 * The seats that the race fills, such as 2 for a Senate race of Brazil. The
	 * part of a race for the whole country in one region fills none, so it has no
	 * winner.
	 */
	seats: number
	/** The subregions of the race. A race of a district gives the subregions inside its district. */
	subregions: RegionResult[]
}

/** The result of one race in one subregion, for the overview of the subregion. */
export type SubregionRace = {
	/** The id of the race, as the national results give it. */
	raceId: number
	reporting: number
	/** The two leaders in the subregion, most votes first. */
	candidates: Candidate[]
}

/** The results of an election in one subregion, such as a county: each race on its ballots. */
export type SubregionResults = {
	id: string
	name: string
	races: SubregionRace[]
}

/** The first round of a race that a runoff decides. */
export type FirstRound = {
	/** The day of the runoff for detail reads of the second round. */
	runoffDate?: string
	/** The original race id when a regional runoff takes its place. */
	raceId?: number
	/** The day of the round, where civicAPI gives it, such as `November 3`. */
	day: DateText | null
	/** The candidates, most votes first. */
	candidates: Candidate[]
}

/** One region of a national race: a state, an electorate, or a district such as `ga-06`. */
export type RegionRace = {
	/** The candidates who advance to another round. */
	finalists?: string[]
	/** The runoff details name a special election. */
	special?: boolean
	/** The key of the region, such as `ga` or `ga-06`. */
	key: string
	/** The id of the race of the region, for `race/{id}`. In a declared result, it names no race of civicAPI. */
	raceId: number
	reporting: number
	/** The candidates, most votes first. */
	candidates: Candidate[]
	/** The seats that the race fills, as `Race` gives them. */
	seats: number
	/** The first round, for a region whose result is from a runoff, or `null`. */
	firstRound: FirstRound | null
}

/** The seats of one party in a chamber. */
export type PartySeats = {
	/** The party, such as `Democratic`. */
	party: string
	/** The plural name, such as `Democrats`. */
	name: string
	slot: PartySlot
	seats: number
}

/**
 * One party in the party vote of a country such as New Zealand. The party vote
 * sets the seats of each party in the chamber. The seats that the party did not
 * win in a region come from its list.
 */
export type PartyVote = {
	party: string
	slot: PartySlot
	votes: number
	/** The share of the party votes, from 0 to 100. */
	percent: number
	/** The seats that the party won in the regions. */
	regionSeats: number
	/** The seats that the party filled from its list. */
	listSeats: number
}

/** A race for the whole country, such as the race for president. */
export type CountryRace = Pick<
	RegionRace,
	'reporting' | 'candidates' | 'seats' | 'firstRound' | 'finalists'
>

/** A national race, as an aggregate such as `race/87528` gives it. */
export type NationalRace = {
	id: number
	/** The election day, where civicAPI gives it, such as `November 3`. */
	day: DateText | null
	updated: string
	/** The seats of each party that holds one, most seats first. */
	parties: PartySeats[]
	/** The one race of an office of the whole country, or `null` for an office with a race in each region. */
	whole: CountryRace | null
	/** The party vote, most votes first, for a chamber whose seats come from it. */
	partyVote?: PartyVote[]
	/** The race of each region, or its part of the race for the whole country. */
	regions: RegionRace[]
}
