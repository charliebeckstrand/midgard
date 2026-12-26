import { partySlot } from '../../elections/parties'
import { findRegionById } from '../../elections/regions'
import type { NationalRace, PartySeats, Race, RegionRace } from '../../types'
import { isCounting } from '../../utilities/race-math'
import type { Json, RowPlace, SubregionNames } from './fields'
import {
	CivicShapeError,
	count,
	foldName,
	list,
	raceDay,
	raceTime,
	readCandidates,
	readSubregions,
	record,
	text,
} from './fields'
import type { CountryReader } from './types'

/** The seats that each race of the US fills. */
const SEATS = 1

/** The 5-digit FIPS code of a county. */
const FIPS = /^\d{5}$/

/**
 * The counties of Alaska that the atlas does not have, by the county that holds
 * them in the atlas. civicAPI reports Chugach and Copper River, and the atlas
 * still draws the Valdez-Cordova Census Area that they replaced in 2019.
 */
const MERGED: Readonly<Record<string, RowPlace>> = {
	'02063': { id: '02261', name: 'Valdez-Cordova' },
	'02066': { id: '02261', name: 'Valdez-Cordova' },
}

/**
 * The FIPS code of a row of a race: its own code, the code of the atlas county
 * of its name for a `County` row with none, or `null` for a part of a county.
 * A `County` row with no code, no atlas county, and no votes is also `null`,
 * because it changes no total. Chicago is such a row in the House districts of
 * Illinois, and Cook holds its votes.
 */
function readCountyFips(
	row: Json,
	name: string,
	path: string,
	atlas: ReadonlyMap<string, string>,
): string | null {
	if (typeof row.fips === 'string' && FIPS.test(row.fips)) return row.fips

	if (text(row.type, `${path}.type`) !== 'County') return null

	const fips = atlas.get(foldName(name))

	if (fips !== undefined) return fips

	const candidates = readCandidates('us', row.candidates, `${path}.candidates`)

	if (candidates.every((candidate) => candidate.votes === 0)) return null

	throw new CivicShapeError(`${path} names no county of the atlas.`)
}

/**
 * The county of a row of a race. A row with a FIPS code is a county, a parish, a
 * borough, or a city. A row of the type `County` with no code takes the code of
 * the atlas county of the same name in its state, and one with no such county
 * and no votes is left out. Every other row is a part that a county row already
 * holds, so the reader leaves it out. Such a part is a town, a township, a
 * planning region, a state house district, or the overseas votes.
 */
function readCounty(
	row: Json,
	name: string,
	path: string,
	atlas: ReadonlyMap<string, string>,
): RowPlace | null {
	const fips = readCountyFips(row, name, path, atlas)

	return fips === null ? null : (MERGED[fips] ?? { id: fips, name })
}

/**
 * Reads one race, as `race/{id}` gives it. The times of the race get their
 * text in the zone of the state here, on the server (see {@link raceTime}).
 *
 * @param id - The id of the race.
 * @param value - The answer of civicAPI.
 * @param stateFips - The 2-digit FIPS code of the state of the race.
 * @param names - The county codes of each state by name, for a county with no code.
 */
function readRace(id: number, value: unknown, stateFips: string, names: SubregionNames): Race {
	const raw = record(value, 'race')

	const state = findRegionById('us', stateFips)

	if (state === undefined) throw new Error(`No state of the US has the FIPS code ${stateFips}.`)

	const reporting = count(raw.percent_reporting, 'race.percent_reporting')

	const candidates = readCandidates('us', raw.candidates, 'race.candidates')

	const ended = !isCounting([{ reporting, candidates, seats: SEATS }])

	const atlas = names(stateFips)

	return {
		id,
		special: /\bspecial\b/i.test(text(raw.election_name, 'race.election_name')),
		reporting,
		updated: text(raw.last_updated, 'race.last_updated'),
		pollsClose: raceTime(raw.polls_close, state.zone),
		calledAt: raceTime(raw.called_at, state.zone),
		candidates,
		seats: SEATS,
		subregions: readSubregions('us', raw.region_results, ended, (row, name, path) =>
			readCounty(row, name, path, atlas),
		),
	}
}

/** The seats of each party of a national race that holds one, most seats first. */
function readParties(value: unknown): PartySeats[] {
	return list(value, 'race.candidates')
		.map((entry, index) => {
			const path = `race.candidates[${index}]`

			const raw = record(entry, path)

			const party = text(raw.party, `${path}.party`)

			return {
				party,
				name: text(raw.name, `${path}.name`),
				slot: partySlot('us', party),
				seats: count(raw.seats, `${path}.seats`),
			}
		})
		.filter((party) => party.seats > 0)
		.sort((a, b) => b.seats - a.seats)
}

function readRegion(key: string, value: unknown): RegionRace {
	const path = `race.region_results.${key}`

	const raw = record(value, path)

	return {
		key,
		raceId: count(raw.election_id, `${path}.election_id`),
		reporting: count(raw.percent_reporting, `${path}.percent_reporting`),
		candidates: readCandidates('us', raw.candidates, `${path}.candidates`),
		seats: SEATS,
		firstRound: null,
	}
}

/**
 * Reads a national race, as an aggregate such as `race/87528` gives it: the
 * seats of each party, and the race of each region.
 */
function readNationalRace(id: number, value: unknown): NationalRace {
	const raw = record(value, 'race')

	return {
		id,
		day: raceDay(raw.election_date),
		updated: text(raw.last_updated, 'race.last_updated'),
		parties: readParties(raw.candidates),
		whole: null,
		regions: Object.entries(record(raw.region_results, 'race.region_results')).map(
			([key, region]) => readRegion(key, region),
		),
	}
}

/**
 * The reader of the US. Its aggregate names the candidates of each region, so a
 * national race needs no other race.
 */
export const US_READER: CountryReader = { readRace, readNationalRace, regionRaceIds: () => [] }
