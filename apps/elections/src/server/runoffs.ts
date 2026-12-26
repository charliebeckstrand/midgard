import type { Candidate, NationalRace, PartySeats, Race } from '../types'
import { winningCandidate } from '../utilities/race-math'
import { newestUpdate } from '../utilities/results'

/**
 * Gives each region with a runoff the result of the runoff, and the seat to the
 * party of its winner. The region keeps its first round.
 *
 * @remarks
 * civicAPI counts one seat for each region that it called. It never calls the
 * first round of a runoff, so the national race holds no seat for the region. A
 * region that the national race did call already has its seat, and adds none.
 *
 * A runoff of a region that the national race does not hold throws, because a
 * skipped runoff would change a total with no sign.
 *
 * @param national - The national race, with the first round of each region.
 * @param runoffs - The runoff of each region that has one, by the key of the region.
 */
export function applyRunoffs(
	national: NationalRace,
	runoffs: ReadonlyMap<string, Race>,
): NationalRace {
	const regions = new Map(national.regions.map((region) => [region.key, region]))

	let parties = national.parties

	for (const [key, runoff] of runoffs) {
		const region = regions.get(key)

		if (region === undefined) {
			throw new Error(`The race ${national.id} has no region ${key} for the runoff ${runoff.id}.`)
		}

		const winner = winningCandidate(runoff.candidates)

		if (winner !== undefined && winningCandidate(region.candidates) === undefined) {
			parties = addSeat(parties, winner)
		}

		regions.set(key, {
			...region,
			raceId: runoff.id,
			reporting: runoff.reporting,
			candidates: runoff.candidates,
			seats: runoff.seats,
			firstRound: { day: national.day, candidates: region.candidates },
		})
	}

	return {
		...national,
		updated: newestUpdate([national, ...runoffs.values()]) ?? national.updated,
		parties: parties.toSorted((a, b) => b.seats - a.seats),
		regions: [...regions.values()],
	}
}

/** Adds one seat to the party of a winner. A party that held no seat joins the list under its own name. */
function addSeat(parties: readonly PartySeats[], { party, slot }: Candidate): PartySeats[] {
	if (!parties.some((held) => held.party === party)) {
		return [...parties, { party, name: party, slot, seats: 1 }]
	}

	return parties.map((held) => (held.party === party ? { ...held, seats: held.seats + 1 } : held))
}
