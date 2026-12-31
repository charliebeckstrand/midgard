import type { Seed } from 'shared/queries'
import type { Candidate, Race, RegionResult } from '../types'

/** A candidate in one subregion: the index in the candidates of the race, the votes, the percent, and the winner mark. */
type SubregionTally = [index: number, votes: number, percent: number, winner: boolean]

/**
 * A race as the page sends it to the Drawer. Each subregion of a race repeats
 * the name, the party, and the color of each candidate. The New Jersey Senate
 * has 152 candidates. Messages shows no link preview for a page over 1 MB, so a
 * subregion here holds only its counts.
 */
export type PackedRace = Omit<Race, 'subregions'> & {
	subregions: (Omit<RegionResult, 'candidates'> & {
		/** A candidate that the race does not hold in the same form stays whole. */
		candidates: (SubregionTally | Candidate)[]
	})[]
}

/** Packs the subregions of a race. {@link unpackRace} gives the same race back. */
export function packRace(race: Race): PackedRace {
	const indexes = new Map(race.candidates.map((candidate, index) => [candidate.name, index]))

	const pack = (candidate: Candidate): SubregionTally | Candidate => {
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
		subregions: race.subregions.map((subregion) => ({
			...subregion,
			candidates: subregion.candidates.map(pack),
		})),
	}
}

/** The race of a {@link packRace}, with the candidates of each subregion in full. */
export function unpackRace(race: PackedRace): Race {
	const unpack = (tallies: (SubregionTally | Candidate)[]): Candidate[] => {
		const candidates: Candidate[] = []

		for (const tally of tallies) {
			if (!Array.isArray(tally)) {
				candidates.push(tally)

				continue
			}

			const [index, votes, percent, winner] = tally

			const held = race.candidates[index]

			if (held !== undefined) candidates.push({ ...held, votes, percent, winner })
		}

		return candidates
	}

	return {
		...race,
		subregions: race.subregions.map((subregion) => ({
			...subregion,
			candidates: unpack(subregion.candidates),
		})),
	}
}

/** The seed that each packed seed gave. */
const unpacked = new WeakMap<Seed<PackedRace>, Seed<Race>>()

/**
 * The seed of a race from its packed seed. One packed seed always gives the
 * same object. `seededQuery` finds the last data of a race by the identity of
 * its seed when the reader goes back to the page.
 */
export function unpackSeed(packed: Seed<PackedRace>): Seed<Race> {
	const held = unpacked.get(packed)

	if (held !== undefined) return held

	const seed = { data: unpackRace(packed.data), readAt: packed.readAt }

	unpacked.set(packed, seed)

	return seed
}
