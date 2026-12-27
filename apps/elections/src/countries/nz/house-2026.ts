import { partySlot } from '../../elections/parties'
import type { Candidate, NationalRace, PartySeats, PartyVote, RegionRace } from '../../types'
import { seatCounts, winningCandidates } from '../../utilities/race-math'
import results from './house-2026.json'

/** The share of some votes in a total, from 0 to 100. */
function share(votes: number, total: number): number {
	return (votes / total) * 100
}

/** The votes of a list of candidates or parties, added. */
function sumVotes(rows: readonly { votes: number }[]): number {
	return rows.reduce((sum, { votes }) => sum + votes, 0)
}

/** The race of an electorate. The count is final, so the candidate with the most votes won. */
function readElectorate(
	{ key, candidates }: (typeof results.electorates)[number],
	index: number,
): RegionRace {
	const total = sumVotes(candidates)

	return {
		key,
		raceId: index + 1,
		reporting: 100,
		candidates: candidates
			.toSorted((a, b) => b.votes - a.votes)
			.map(
				(candidate, place): Candidate => ({
					...candidate,
					slot: partySlot('nz', candidate.party),
					percent: share(candidate.votes, total),
					winner: place === 0,
					incumbent: false,
				}),
			),
		seats: 1,
		firstRound: null,
	}
}

/** The party vote, most votes first, with the seats that each party won in the electorates. */
function readPartyVote(races: readonly RegionRace[]): PartyVote[] {
	const total = sumVotes(results.parties)

	const won = seatCounts(races.flatMap(({ candidates }) => winningCandidates(candidates)))

	return results.parties
		.map(({ party, votes, listSeats }) => ({
			party,
			slot: partySlot('nz', party),
			votes,
			percent: share(votes, total),
			regionSeats: won.find((held) => held.party === party)?.seats ?? 0,
			listSeats,
		}))
		.sort((a, b) => b.votes - a.votes)
}

/** The seats of each party that has one, most seats first. */
function readSeats(parties: readonly PartyVote[]): PartySeats[] {
	return parties
		.map(({ party, slot, regionSeats, listSeats }) => ({
			party,
			name: party,
			slot,
			seats: regionSeats + listSeats,
		}))
		.filter(({ seats }) => seats > 0)
		.sort((a, b) => b.seats - a.seats)
}

const regions = results.electorates.map(readElectorate)

const partyVote = readPartyVote(regions)

/**
 * The House of New Zealand of 2026: the final count of the Electoral Commission,
 * with the recounts of 2026-12-08. civicAPI stopped at the count of the election
 * night. The special votes then changed the winner of three electorates, so the
 * app does not read civicAPI for this election.
 */
export const NZ_HOUSE_2026: NationalRace = {
	id: 0,
	day: null,
	updated: results.updated,
	parties: readSeats(partyVote),
	whole: null,
	partyVote,
	regions,
}
