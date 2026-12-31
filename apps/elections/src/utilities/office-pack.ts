import { findRegion } from '../elections/regions'
import type { Candidate, FirstRound } from '../types'
import type { OfficeRaces, RaceEntry } from './results'
import { isOpenRace } from './results'

type PackedCandidate = [
	name: string,
	party: string,
	slot: Candidate['slot'],
	votes: number,
	percent: number,
	winner: boolean,
	incumbent: boolean,
]

type PackedEntry = [
	country: RaceEntry['region']['country'],
	key: string,
	district: string | null,
	raceId: number,
	reporting: number,
	candidates: PackedCandidate[],
	seats: number,
	firstRound: FirstRound | null,
	called: boolean,
	lead: number | null,
	special: boolean,
]

/** The layout sends the contest once for all the packed entries of an office. */
export type PackedOffice = {
	contest: OfficeRaces['contest']
	entries: readonly (PackedEntry | RaceEntry)[]
}

function packEntry(entry: RaceEntry): PackedEntry | RaceEntry {
	// React can refer to the same object in the uncalled table and the closest
	// races. A separate tuple for an open race would send its candidates twice.
	if (isOpenRace(entry)) return entry

	const { region, district, raceId, reporting, candidates, seats, firstRound, called, lead } = entry

	return [
		region.country,
		region.key,
		district,
		raceId,
		reporting,
		candidates.map(({ name, party, slot, votes, percent, winner, incumbent }) => [
			name,
			party,
			slot,
			votes,
			percent,
			winner,
			incumbent,
		]),
		seats,
		firstRound,
		called,
		lead,
		entry.special,
	]
}

/** Omit repeated field names from the races in the initial page response. */
export function packOffices(races: readonly OfficeRaces[]): PackedOffice[] {
	return races.map(({ contest, entries }) => ({ contest, entries: entries.map(packEntry) }))
}

/** Restore each race for the map, search and Drawer in the shared layout. */
export function unpackOffices(races: readonly PackedOffice[]): OfficeRaces[] {
	return races.map(({ contest, entries }) => ({
		contest,
		entries: entries.map((entry) => {
			if (!Array.isArray(entry)) return entry

			const [
				country,
				key,
				district,
				raceId,
				reporting,
				candidates,
				seats,
				firstRound,
				called,
				lead,
				special,
			] = entry

			const region = findRegion(country, key)

			if (region === undefined) throw new Error(`Unknown region ${key} of ${country}.`)

			return {
				contest,
				region,
				district,
				raceId,
				reporting,
				candidates: candidates.map(([name, party, slot, votes, percent, winner, incumbent]) => ({
					name,
					party,
					slot,
					votes,
					percent,
					winner,
					incumbent,
				})),
				seats,
				firstRound,
				called,
				lead,
				special,
			}
		}),
	}))
}
