import type { CountryCode } from '../../countries/types'
import { findRegionById } from '../../elections/regions'
import type { Candidate } from '../../types'
import { isCounting, winningCandidates } from '../../utilities/race-math'
import type { Json, RowPlace } from './fields'
import { percent, raceTime, raceUpdate, readCandidates, readSubregions, record } from './fields'
import type { CountryReader } from './types'

/** What the reader of one race needs to know of a country. */
export type RaceRules = {
	/** The code of the country. */
	country: CountryCode
	/** Whether the race is a special election. */
	special: (raw: Json) => boolean
	/** The seats that the race fills. */
	seats: (raw: Json) => number
	/**
	 * The names of the winners, for a country where the mark that civicAPI gives
	 * a candidate is not always a win. Omit it to keep the marks.
	 */
	winners?: (id: number, candidates: readonly Candidate[], seats: number) => ReadonlySet<string>
	/**
	 * The subregion that a row of the race counts in, or `null` for a row whose
	 * votes another row holds.
	 *
	 * @param atlas - The ids of the subregions of the region, by name (`foldName`).
	 */
	place: (
		row: Json,
		name: string,
		path: string,
		atlas: ReadonlyMap<string, string>,
	) => RowPlace | null
}

/** Candidates with the winner mark of the race, and not the mark that civicAPI gives. */
export function markWinners(
	candidates: readonly Candidate[],
	winners: ReadonlySet<string>,
): Candidate[] {
	return candidates.map((candidate) => ({ ...candidate, winner: winners.has(candidate.name) }))
}

/** The winners in a subregion: none. */
const NO_WINNERS: ReadonlySet<string> = new Set()

/** Creates the `readRace` of a country from its rules. */
export function createRaceReader(rules: RaceRules): CountryReader['readRace'] {
	const { country } = rules

	return (id, value, regionId, names) => {
		const raw = record(value, 'race')

		const region = findRegionById(country, regionId)

		if (region === undefined)
			throw new Error(`No region of the country ${country} has the id ${regionId}.`)

		const reporting = percent(raw.percent_reporting, 'race.percent_reporting')

		const seats = rules.seats(raw)

		const listed = readCandidates(country, raw.candidates, 'race.candidates')

		const winners = rules.winners?.(id, listed, seats)

		const candidates = winners === undefined ? listed : markWinners(listed, winners)

		const ended = !isCounting([{ reporting, candidates, seats }])

		const atlas = names(regionId)

		return {
			id,
			special: rules.special(raw),
			finalists:
				seats === 1 && winners?.size === 0
					? winningCandidates(listed).map(({ name }) => name)
					: undefined,
			reporting,
			updated: raceUpdate(raw.last_updated),
			pollsClose: raceTime(raw.polls_close, region.zone),
			calledAt: raceTime(raw.called_at, region.zone),
			candidates,
			seats,
			subregions: readSubregions(country, raw.region_results, ended, (row, name, path) =>
				rules.place(row, name, path, atlas),
			).map((subregion) => ({
				...subregion,
				// A race is not won in a subregion, and civicAPI marks its winner there in only some races.
				candidates: markWinners(subregion.candidates, NO_WINNERS),
			})),
		}
	}
}
