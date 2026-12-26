import type { Candidate, NationalRace, PartySeats, Race } from '../types'
import { winningCandidate } from '../utilities/race-math'
import { newestUpdate } from '../utilities/results'

/**
 * Gives each region with a runoff the result of the runoff, and the seat to the
 * party of its winner. The region keeps its first round.
 *
 * @remarks
 * A national race counts the seats of each region that is called. The first
 * round of a runoff is not called, so the national race holds no seat for the
 * region. A region that is called already has its seat, and adds none.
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

/**
 * Gives a race for the whole country the result of its runoff. The race, and
 * the part of each region, keep their first round.
 *
 * A region that only one of the two rounds holds throws, because a skipped
 * region would change the map with no sign.
 *
 * @param first - The first round.
 * @param runoff - The runoff.
 */
export function applyCountryRunoff(first: NationalRace, runoff: NationalRace): NationalRace {
	if (
		first.whole === null ||
		runoff.whole === null ||
		first.regions.length !== runoff.regions.length
	) {
		throw new Error(`The race ${runoff.id} is not the runoff of the race ${first.id}.`)
	}

	const regions = new Map(first.regions.map((region) => [region.key, region]))

	return {
		...runoff,
		id: first.id,
		day: first.day,
		updated: newestUpdate([first, runoff]) ?? runoff.updated,
		whole: {
			...runoff.whole,
			firstRound: { day: first.day, candidates: first.whole.candidates },
		},
		regions: runoff.regions.map((region) => {
			const round = regions.get(region.key)

			if (round === undefined) {
				throw new Error(`The race ${first.id} has no region ${region.key} for its runoff.`)
			}

			return { ...region, firstRound: { day: first.day, candidates: round.candidates } }
		}),
	}
}
