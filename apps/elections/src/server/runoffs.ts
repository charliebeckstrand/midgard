import type { Candidate, NationalRace, PartySeats, Race, RegionRace } from '../types'
import { winningCandidates } from '../utilities/race-math'
import { newestUpdate } from '../utilities/results'

/** Index regions in source order. A repeated key or race id throws. */
function indexRegions(race: NationalRace) {
	const regions = new Map<string, RegionRace>()
	const ids = new Set<number>()

	for (const region of race.regions) {
		if (regions.has(region.key)) throw new Error(`Race ${race.id} repeats region ${region.key}.`)

		if (ids.has(region.raceId)) throw new Error(`Race ${race.id} repeats race id ${region.raceId}.`)

		regions.set(region.key, region)
		ids.add(region.raceId)
	}

	return { regions, ids }
}

/**
 * Gives each region the result of its runoff and keeps its first round.
 * The seats of the winners of the runoff replace the seats of the previous
 * winners of that region. A runoff with no winner leaves its seats open.
 *
 * A runoff of a region that the national race does not hold throws, because a
 * skipped runoff would change a total with no sign.
 *
 * @param national - The national race, with the first round of each region.
 * @param runoffs - The runoff of each region that has one, by the key of the region.
 */
export function applyRunoffs(
	national: NationalRace,
	runoffs: ReadonlyMap<string, Race & { date?: string }>,
): NationalRace {
	const { regions, ids } = indexRegions(national)

	if (runoffs.size === 0) return national

	const previous: Candidate[] = []
	const winners: Candidate[] = []

	for (const [key, runoff] of runoffs) {
		const region = regions.get(key)

		if (region === undefined) {
			throw new Error(`The race ${national.id} has no region ${key} for the runoff ${runoff.id}.`)
		}

		if (runoff.id !== region.raceId && ids.has(runoff.id)) {
			throw new Error(`Race ${national.id} repeats race id ${runoff.id}.`)
		}

		ids.add(runoff.id)

		const before = winningCandidates(region.candidates)
		const after = winningCandidates(runoff.candidates)

		if (
			region.seats !== runoff.seats ||
			before.length > region.seats ||
			after.length > runoff.seats
		) {
			throw new Error(
				`The seats of runoff ${runoff.id} do not agree with region ${key} of race ${national.id}.`,
			)
		}

		previous.push(...before)
		winners.push(...after)

		regions.set(key, {
			...region,
			raceId: runoff.id,
			finalists: undefined,
			special: runoff.special,
			reporting: runoff.reporting,
			candidates: runoff.candidates,
			seats: runoff.seats,
			firstRound: region.firstRound ?? {
				raceId: region.raceId,
				runoffDate: runoff.date,
				day: national.day,
				candidates: region.candidates,
			},
		})
	}

	return {
		...national,
		updated: newestUpdate([national, ...runoffs.values()]) ?? national.updated,
		parties: reconcileSeats(national, previous, winners),
		regions: [...regions.values()],
	}
}

/**
 * Keep the national totals for seats outside the runoffs. Remove all previous
 * calls first, so a new seat cannot hide a missing seat in the original totals.
 */
function reconcileSeats(
	national: NationalRace,
	previous: readonly Candidate[],
	winners: readonly Candidate[],
): PartySeats[] {
	const parties = national.parties.map((party) => ({ ...party }))

	for (const { party } of previous) {
		const held = parties.find((row) => row.party === party)

		if (held === undefined || held.seats === 0) {
			throw new Error(`Race ${national.id} has no seat to remove for ${party}.`)
		}

		held.seats -= 1
	}

	for (const { party, slot } of winners) {
		const held = parties.find((row) => row.party === party)

		if (held === undefined) {
			parties.push({ party, name: party, slot, seats: 1 })
		} else if (held.seats === Number.MAX_SAFE_INTEGER) {
			throw new Error(`Race ${national.id} has too many seats for ${party}.`)
		} else {
			held.seats += 1
		}
	}

	return parties.filter((row) => row.seats > 0).sort((a, b) => b.seats - a.seats)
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

	const { regions } = indexRegions(first)

	const runoffDate =
		runoff.day === null ? undefined : new Date(runoff.day.at).toISOString().slice(0, 10)

	return {
		...runoff,
		id: first.id,
		day: first.day,
		updated: newestUpdate([first, runoff]) ?? runoff.updated,
		whole: {
			...runoff.whole,
			firstRound: { day: first.day, candidates: first.whole.candidates },
		},
		regions: Array.from(indexRegions(runoff).regions.values(), (region) => {
			const round = regions.get(region.key)

			if (round === undefined) {
				throw new Error(`The race ${first.id} has no region ${region.key} for its runoff.`)
			}

			return { ...region, firstRound: { runoffDate, day: first.day, candidates: round.candidates } }
		}),
	}
}
