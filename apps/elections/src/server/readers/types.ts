import type { Region } from '../../elections/regions'
import type { NationalRace, Race } from '../../types'
import type { SubregionNames } from './fields'

/** The race of a region, with its region. */
export type RegionRead = { region: Region; race: Race }

/**
 * How the app reads the civicAPI answers of one country. The answers of each
 * country have their own form: what a row of a race is, how a subregion names
 * its shape, and what the aggregate of an office holds.
 */
export type CountryReader = {
	/**
	 * Reads one race, as `race/{id}` gives it. The times of the race get their
	 * text in the zone of the region here, on the server.
	 *
	 * @param id - The id of the race.
	 * @param value - The answer of civicAPI.
	 * @param regionId - The id of the region of the race in the atlas.
	 * @param names - The subregions of each region by name, for a row with no id.
	 */
	readRace: (id: number, value: unknown, regionId: string, names: SubregionNames) => Race
	/**
	 * The ids of the races that {@link CountryReader.readNationalRace} needs
	 * beside the aggregate, or none where the aggregate holds the candidates of
	 * each region.
	 */
	regionRaceIds: (value: unknown) => number[]
	/**
	 * Reads a national race, as an aggregate gives it: the seats of each party,
	 * and the race of each region.
	 *
	 * @param races - The races of `regionRaceIds`.
	 */
	readNationalRace: (id: number, value: unknown, races: readonly RegionRead[]) => NationalRace
}
