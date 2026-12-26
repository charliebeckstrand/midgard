import type { Seed } from 'shared/queries'
import type { Candidate, CountyResult, Race } from '../types'

/** A candidate in one county: the index in the candidates of the race, the votes, the percent, and the winner mark. */
type CountyTally = [index: number, votes: number, percent: number, winner: boolean]

/**
 * A race as the page sends it to the Drawer. Each county of a race repeats the
 * name, the party, and the color of each candidate, such as the 152 candidates
 * of the New Jersey Senate. Messages shows no link preview for a page over
 * 1 MB, so a county here holds only its counts.
 */
export type PackedRace = Omit<Race, 'counties'> & {
	counties: (Omit<CountyResult, 'candidates'> & {
		/** A candidate that the race does not hold in the same form stays whole. */
		candidates: (CountyTally | Candidate)[]
	})[]
}

/** Packs the counties of a race. {@link unpackRace} gives the same race back. */
export function packRace(race: Race): PackedRace {
	const indexes = new Map(race.candidates.map((candidate, index) => [candidate.name, index]))

	const pack = (candidate: Candidate): CountyTally | Candidate => {
		const index = indexes.get(candidate.name) ?? -1

		const held = race.candidates[index]

		const same =
			held?.party === candidate.party &&
			held.slot === candidate.slot &&
			held.incumbent === candidate.incumbent

		return same ? [index, candidate.votes, candidate.percent, candidate.winner] : candidate
	}

	return {
		...race,
		counties: race.counties.map((county) => ({
			...county,
			candidates: county.candidates.map(pack),
		})),
	}
}

/** The race of a {@link packRace}, with the candidates of each county in full. */
export function unpackRace(race: PackedRace): Race {
	const unpack = (packed: CountyTally | Candidate): Candidate[] => {
		if (!Array.isArray(packed)) return [packed]

		const [index, votes, percent, winner] = packed

		const held = race.candidates[index]

		return held === undefined ? [] : [{ ...held, votes, percent, winner }]
	}

	return {
		...race,
		counties: race.counties.map((county) => ({
			...county,
			candidates: county.candidates.flatMap(unpack),
		})),
	}
}

/** The seed that each packed seed gave. */
const unpacked = new WeakMap<Seed<PackedRace>, Seed<Race>>()

/**
 * The seed of a race from its packed seed. One packed seed always gives the
 * same object, because `seededQuery` finds the last data of a race by the
 * identity of its seed when the reader goes back to the page.
 */
export function unpackSeed(packed: Seed<PackedRace>): Seed<Race> {
	const held = unpacked.get(packed)

	if (held !== undefined) return held

	const seed = { data: unpackRace(packed.data), readAt: packed.readAt }

	unpacked.set(packed, seed)

	return seed
}
