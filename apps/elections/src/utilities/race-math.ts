import type { IntlShape } from 'ui/primitives/intl'
import { partyCode } from '../elections/parties'
import type { Candidate, NationalRace, PartySlot } from '../types'

/**
 * The numbers of a race that the screens show, from its two leading
 * candidates. They are computed here once, so every screen reads one rule.
 */

/** The leading candidate and the runner-up, of any party. A race with one candidate has no runner-up. */
export function leaders(candidates: readonly Candidate[]): {
	leader: Candidate | undefined
	runnerUp: Candidate | undefined
} {
	return { leader: candidates[0], runnerUp: candidates[1] }
}

/**
 * The candidate that leads the count, or `undefined` before a vote is in: a
 * candidate with no votes does not lead, although it is first in the list.
 */
export function voteLeader(candidates: readonly Candidate[]): Candidate | undefined {
	const [first] = candidates

	return first === undefined || first.votes === 0 ? undefined : first
}

/** The candidates that won a race, most votes first. A race that fills more than one seat has more than one. */
export function winningCandidates(candidates: readonly Candidate[]): Candidate[] {
	return candidates.filter((candidate) => candidate.winner)
}

/** The winner of a race with the most votes, or `undefined` for a race with no winner. */
export function winningCandidate(candidates: readonly Candidate[]): Candidate | undefined {
	return candidates.find((candidate) => candidate.winner)
}

/** The candidates of a race, and the seats that it fills. */
export type ContestedRace = { candidates: readonly Candidate[]; seats: number }

/**
 * Whether the race is called: each seat that it fills has a winner. The part of
 * a race for the whole country fills none, so it has nothing to call.
 */
export function isCalled({ candidates, seats }: ContestedRace): boolean {
	return winningCandidates(candidates).length >= seats
}

/**
 * The percent reporting of a full count. civicAPI ends the count of a race at
 * 99.9, and never at 100.
 */
const FULL_REPORTING = 99.9

/** Whether the expected vote of a race or a subregion is fully in. */
export function isFullyIn(reporting: number): boolean {
	return reporting >= FULL_REPORTING
}

/** A race with the percent of its expected vote that is in. */
export type CountedRace = ContestedRace & {
	reporting: number
	/** Whether the race is called, where a wider race decides it (see `RaceEntry`). */
	called?: boolean
}

/** The races of one office: the national race, and its race or its part in each region. */
export type CountedOffice = {
	national: Pick<NationalRace, 'whole'>
	entries: readonly CountedRace[]
}

/**
 * The races whose counts decide whether the count of the offices goes on. A race
 * for the whole country counts votes that no region has, such as the votes from
 * abroad, so it is one of them.
 */
export function countedRaces(offices: readonly CountedOffice[]): CountedRace[] {
	return offices.flatMap(({ national, entries }) =>
		national.whole === null ? entries : [national.whole, ...entries],
	)
}

/** Whether votes are still counted: one of the races is not fully in, or not called. */
export function isCounting(races: readonly CountedRace[]): boolean {
	return races.some((race) => !isFullyIn(race.reporting) || !(race.called ?? isCalled(race)))
}

/**
 * The candidate in the last place that takes a seat, and the next one, who takes
 * none. In a race for one seat, and in the part of a race that fills none, they
 * are the leader and the runner-up.
 */
function lastSeat({ candidates, seats }: ContestedRace): {
	last: Candidate | undefined
	next: Candidate | undefined
} {
	const place = Math.max(seats, 1)

	return { last: candidates[place - 1], next: candidates[place] }
}

/**
 * The lead for the last seat of a race, in points: of the leader over the
 * runner-up in a race for one seat. It is `null` for a race with no votes, and
 * for a race with no more candidates than seats, which is unopposed.
 */
export function lead(race: ContestedRace): number | null {
	const { last, next } = lastSeat(race)

	if (last === undefined || last.votes === 0 || next === undefined) return null

	return last.percent - next.percent
}

/**
 * The lead as text, such as `D+12.4`, with the code of the party in the lead. An
 * unopposed race reads `Unopposed`, and a race of more candidates than seats
 * with no votes gives `null`.
 *
 * @param country - The code of the country of the race.
 */
export function marginLabel(country: string, race: ContestedRace): string | null {
	const { last, next } = lastSeat(race)

	if (next === undefined) return 'Unopposed'

	const points = lead(race)

	if (points === null || last === undefined) return null

	return `${partyCode(country, last.party)}+${points.toFixed(1)}`
}

/** A count of seats of one party. */
type PartyCount = { party: string; slot: PartySlot; seats: number }

/** The seats of a delegation that each party won, and the seats not called yet. */
export type Delegation = {
	/** The seats won by each party, most seats first. */
	parties: PartyCount[]
	/** The seats not called that each party leads (`voteLeader`), most seats first. */
	leads: PartyCount[]
	called: number
	total: number
}

/** Adds one seat to the count of the party of a candidate. */
function addSeat(counts: Map<string, PartyCount>, candidate: Candidate) {
	const held = counts.get(candidate.party)

	counts.set(candidate.party, {
		party: candidate.party,
		slot: candidate.slot,
		seats: (held?.seats ?? 0) + 1,
	})
}

/** The counts of a map, most seats first. */
function bySeats(counts: Map<string, PartyCount>): PartyCount[] {
	return [...counts.values()].sort((a, b) => b.seats - a.seats)
}

/** The delegation of a region from the races of its districts. */
export function delegation(districts: readonly (readonly Candidate[])[]): Delegation {
	const won = new Map<string, PartyCount>()

	const led = new Map<string, PartyCount>()

	for (const candidates of districts) {
		const winner = winningCandidate(candidates)

		const leader = voteLeader(candidates)

		if (winner !== undefined) addSeat(won, winner)
		else if (leader !== undefined) addSeat(led, leader)
	}

	const parties = bySeats(won)

	return {
		parties,
		leads: bySeats(led),
		called: parties.reduce((sum, party) => sum + party.seats, 0),
		total: districts.length,
	}
}

/** The suffixes of a name that are not the surname, such as `Jr.` or `III`. */
const NAME_SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i

/**
 * The words of a name with no suffix. A comma separates words, as in
 * `Stewart Cathey, Jr.`, so no word keeps it.
 */
function nameWords(name: string): string[] {
	return name.split(/[\s,]+/).filter((word) => word !== '' && !NAME_SUFFIX.test(word))
}

/**
 * The initials of a candidate for an avatar, such as `JO` for Jon Ossoff, or
 * `NB` for Nick Begich III. A word that does not start with a letter, such as
 * a nickname in quotes, gives no initial.
 */
export function initials(name: string): string {
	const words = nameWords(name).filter((word) => /^\p{L}/u.test(word))

	const first = words[0]?.charAt(0) ?? ''

	const last = words.length > 1 ? (words.at(-1)?.charAt(0) ?? '') : ''

	return `${first}${last}`.toUpperCase()
}

/**
 * The decimals of the share of a candidate on each screen. Two decimals show
 * the gap of a close race, where one decimal can show two equal shares.
 */
export const SHARE_DIGITS = 2

/**
 * A share from 0 to 100 as text in the locale of the app (`en`), such as
 * `59.0%`. The `roundingMode` of `Intl.NumberFormat` sets how the last digit
 * rounds; the default is `halfExpand`. The unit `percent` formats the share
 * itself: a division by 100 adds a binary error, such as `53.3 / 100`, which
 * is `0.5329999999999999` and truncates to `53.2%`.
 */
export function percentText(
	format: IntlShape['formatNumber'],
	value: number,
	digits: number,
	roundingMode?: Intl.NumberFormatOptions['roundingMode'],
): string {
	return format(value, {
		style: 'unit',
		unit: 'percent',
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		roundingMode,
	})
}

/** The surname of a candidate, such as `Ossoff` for Jon Ossoff, or `Begich` for Nick Begich III. */
export function surname(name: string): string {
	return nameWords(name).at(-1) ?? name
}
