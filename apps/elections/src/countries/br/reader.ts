import type { Json, RowPlace } from '../../server/readers/fields'
import {
	CivicShapeError,
	count,
	foldName,
	percent,
	raceDay,
	raceId,
	raceUpdate,
	readCandidates,
	readRegionRace,
	record,
	text,
} from '../../server/readers/fields'
import { createRaceReader, markWinners } from '../../server/readers/race'
import type { CountryReader, RegionRead } from '../../server/readers/types'
import type { Candidate, NationalRace, PartySeats, Race, RegionRace } from '../../types'
import { seatCounts, winningCandidates } from '../../utilities/race-math'
import { newestUpdate } from '../../utilities/results'
import { BR } from './country'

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

/** Whether a race is for president, the one office of the whole country. */
function isPresident(raw: Json): boolean {
	return raw.election_type === 'President'
}

/** A state elects no president, so its part of the race has no winner. */
const NO_WINNERS: ReadonlySet<string> = new Set()

const readRace = createRaceReader({
	country: 'br',
	special: () => false,
	seats: (raw) => {
		if (isPresident(raw)) return 0

		// A runoff for governor gives no count of seats and fills one.
		if (raw.election_type === 'Governor' && raw.seats === undefined) return 1

		return count(raw.seats, 'race.seats')
	},
	winners: (id, candidates, seats) =>
		seats === 0 ? NO_WINNERS : winnerNames(id, candidates, seats),
	place: readMunicipality,
})

/**
 * The ids of the race of each state, from the aggregate of an office. The race
 * for president names its candidates in each state, so it needs no other race.
 */
function regionRaceIds(value: unknown): number[] {
	const raw = record(value, 'race')

	return isPresident(raw) ? [] : [...stateRaces(raw).values()]
}

/** The seats of each party that won one, most seats first. */
function wonSeats(races: readonly Race[]): PartySeats[] {
	return seatCounts(races.flatMap((race) => winningCandidates(race.candidates))).map((held) => ({
		...held,
		name: held.party,
	}))
}

/** The key of each state, by its name. */
const STATE_KEYS: ReadonlyMap<string, string> = new Map(
	BR.regions.map((state) => [state.name, state.key]),
)

function stateKey(row: Json, path: string): string {
	const key = STATE_KEYS.get(text(row.name, `${path}.name`))

	if (key === undefined) throw new CivicShapeError(`${path} names no state of Brazil.`)

	return key
}

/** Check the aggregate before a repeated race can cause a second read. */
function stateRaces(raw: Json): Map<string, number> {
	const regions = record(raw.region_results, 'race.region_results')
	const states = new Map<string, number>()
	const ids = new Set<number>()

	for (const [slug, entry] of Object.entries(regions)) {
		const path = `race.region_results.${slug}`
		const row = record(entry, path)
		const id = raceId(row.election_id, `${path}.election_id`)
		const key = stateKey(row, path)

		if (states.has(key)) throw new CivicShapeError(`${path} repeats region ${key}.`)

		if (ids.has(id)) throw new CivicShapeError(`${path} repeats race id ${id}.`)

		states.set(key, id)
		ids.add(id)
	}

	return states
}

/**
 * The part of each state in the race for president. The votes from abroad are in
 * no state, so their row is left out. The totals of the race count them.
 */
function readStateParts(value: unknown): RegionRace[] {
	return Object.entries(record(value, 'race.region_results')).flatMap(([slug, entry]) => {
		const path = `race.region_results.${slug}`

		const row = record(entry, path)

		if (text(row.type, `${path}.type`) === 'Abroad') return []

		const key = stateKey(row, path)
		const part = readRegionRace('br', key, row, path, 0)

		return [
			{
				...part,
				candidates: markWinners(part.candidates, NO_WINNERS),
			},
		]
	})
}

/** The race for president: one race for the whole country, with the part of each state. */
function readPresident(id: number, raw: Json): NationalRace {
	const candidates = readCandidates('br', raw.candidates, 'race.candidates')
	const winners = winnerNames(id, candidates, 1)

	return {
		id,
		day: raceDay(raw.election_date),
		updated: raceUpdate(raw.last_updated),
		parties: [],
		whole: {
			reporting: percent(raw.percent_reporting, 'race.percent_reporting'),
			candidates: markWinners(candidates, winners),
			finalists:
				winners.size === 0 ? winningCandidates(candidates).map(({ name }) => name) : undefined,
			seats: 1,
			firstRound: null,
		},
		regions: readStateParts(raw.region_results),
	}
}

function readNationalRace(id: number, value: unknown, reads: readonly RegionRead[]): NationalRace {
	const raw = record(value, 'race')

	if (isPresident(raw)) return readPresident(id, raw)

	const updated = raceUpdate(raw.last_updated)

	const expected = stateRaces(raw)

	if (reads.length !== expected.size)
		throw new CivicShapeError(`Race ${id} has the wrong number of state results.`)

	const races = reads.map(({ region, race }) => {
		if (region.country !== 'br' || expected.get(region.key) !== race.id) {
			throw new CivicShapeError(
				`Race ${race.id} does not match region ${region.key} of race ${id}.`,
			)
		}

		expected.delete(region.key)

		return race
	})

	return {
		id,
		day: raceDay(raw.election_date),
		updated: newestUpdate([{ updated }, ...races]) ?? updated,
		parties: wonSeats(races),
		whole: null,
		regions: reads.map(({ region, race }) => ({
			key: region.key,
			raceId: race.id,
			finalists: race.finalists,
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
 * the race of each state. The race for president is the exception.
 */
export const BR_READER: CountryReader = { readRace, readNationalRace, regionRaceIds }
