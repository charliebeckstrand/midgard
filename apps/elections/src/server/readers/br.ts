import { findRegionById } from '../../elections/regions'
import type { Candidate, NationalRace, PartySeats, Race } from '../../types'
import { isCounting, winningCandidates } from '../../utilities/race-math'
import { newestUpdate } from '../../utilities/results'
import type { Json, RowPlace, SubregionNames } from './fields'
import {
	CivicShapeError,
	count,
	foldName,
	raceDay,
	raceTime,
	readCandidates,
	readSubregions,
	record,
	text,
} from './fields'
import type { CountryReader, RegionRead } from './types'

/**
 * The municipalities that the atlas does not have, by the name that civicAPI
 * gives them. Boa Esperança do Norte is new: it was a part of Sorriso and of
 * Nova Ubiratã, and the atlas still draws the older borders. Its votes count in
 * Sorriso.
 */
const MERGED: Readonly<Record<string, RowPlace>> = {
	'boa esperança do norte': { id: '5107925', name: 'Sorriso' },
}

/**
 * The winners that the electoral court confirmed and that civicAPI does not
 * have, by the id of the race. They count only while civicAPI marks more
 * winners than the race has seats.
 *
 * The first round for governor of Rio de Janeiro: civicAPI still marks the two
 * candidates of a runoff. The court (TRE-RJ) annulled the votes of a candidate,
 * and on 2026-10-15 it confirmed Douglas Ruas with more than half of the valid
 * votes, so there was no runoff.
 * https://www.correiobraziliense.com.br/politica/2026/10/7521556-tre-rj-confirma-douglas-ruas-como-governador-eleito-no-primeiro-turno.html
 */
const CONFIRMED: Readonly<Record<number, readonly string[]>> = {
	130889: ['Douglas Ruas dos Santos'],
}

/**
 * The names of the winners of a race. In a first round with no majority,
 * civicAPI marks both candidates of the runoff as winners. Thus a race with more
 * marks than seats has no winner yet, or the winners of {@link CONFIRMED}.
 */
function winnerNames(
	id: number,
	candidates: readonly Candidate[],
	seats: number,
): ReadonlySet<string> {
	const marked = winningCandidates(candidates).map((candidate) => candidate.name)

	return new Set(marked.length > seats ? CONFIRMED[id] : marked)
}

/** Candidates with the winner mark of the race, and not the mark that civicAPI gives. */
function markWinners(candidates: readonly Candidate[], winners: ReadonlySet<string>): Candidate[] {
	return candidates.map((candidate) => ({ ...candidate, winner: winners.has(candidate.name) }))
}

/**
 * The municipality of a row of a race, by its name in the atlas of its state,
 * because the row has no code. The row of the whole state is `null`.
 */
function readMunicipality(
	row: Json,
	name: string,
	path: string,
	atlas: ReadonlyMap<string, string>,
): RowPlace | null {
	if (text(row.type, `${path}.type`) !== 'Municipality') return null

	const key = foldName(name)

	const id = atlas.get(key)

	const place = id === undefined ? MERGED[key] : { id, name }

	if (place === undefined) throw new CivicShapeError(`${path} names no municipality of the atlas.`)

	return place
}

function readRace(id: number, value: unknown, stateCode: string, names: SubregionNames): Race {
	const raw = record(value, 'race')

	const state = findRegionById('br', stateCode)

	if (state === undefined) throw new Error(`No state of Brazil has the code ${stateCode}.`)

	const reporting = count(raw.percent_reporting, 'race.percent_reporting')

	// A runoff gives no count of seats, and it fills one.
	const seats = count(raw.seats ?? 1, 'race.seats')

	const listed = readCandidates('br', raw.candidates, 'race.candidates')

	const winners = winnerNames(id, listed, seats)

	const candidates = markWinners(listed, winners)

	const ended = !isCounting([{ reporting, candidates, seats }])

	const atlas = names(stateCode)

	return {
		id,
		special: false,
		reporting,
		updated: text(raw.last_updated, 'race.last_updated'),
		pollsClose: raceTime(raw.polls_close, state.zone),
		calledAt: raceTime(raw.called_at, state.zone),
		candidates,
		seats,
		subregions: readSubregions('br', raw.region_results, ended, (row, name, path) =>
			readMunicipality(row, name, path, atlas),
		).map((subregion) => ({
			...subregion,
			candidates: markWinners(subregion.candidates, winners),
		})),
	}
}

/** The ids of the race of each state, from the aggregate of an office. */
function regionRaceIds(value: unknown): number[] {
	const regions = record(record(value, 'race').region_results, 'race.region_results')

	return Object.entries(regions).map(([key, region]) => {
		const path = `race.region_results.${key}`

		return count(record(region, path).election_id, `${path}.election_id`)
	})
}

/** The seats of each party that won one, most seats first. */
function wonSeats(races: readonly Race[]): PartySeats[] {
	const parties = new Map<string, PartySeats>()

	for (const { party, slot } of races.flatMap((race) => winningCandidates(race.candidates))) {
		const seats = (parties.get(party)?.seats ?? 0) + 1

		parties.set(party, { party, name: party, slot, seats })
	}

	return [...parties.values()].sort((a, b) => b.seats - a.seats)
}

function readNationalRace(id: number, value: unknown, reads: readonly RegionRead[]): NationalRace {
	const raw = record(value, 'race')

	const updated = text(raw.last_updated, 'race.last_updated')

	const races = reads.map((read) => read.race)

	return {
		id,
		day: raceDay(raw.election_date),
		updated: newestUpdate([{ updated }, ...races]) ?? updated,
		parties: wonSeats(races),
		regions: reads.map(({ region, race }) => ({
			key: region.key,
			raceId: race.id,
			reporting: race.reporting,
			candidates: race.candidates,
			seats: race.seats,
			firstRound: null,
		})),
	}
}

/**
 * The reader of Brazil. Its aggregate gives the votes of each party in each
 * state, with no candidate and no winner, so a national race takes both from
 * the race of each state.
 */
export const BR_READER: CountryReader = { readRace, readNationalRace, regionRaceIds }
