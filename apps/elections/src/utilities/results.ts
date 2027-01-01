import { foldText } from 'ui/core'
import type { MapRegionDetail } from 'ui/modules/map'
import type { CountryCode } from '../countries/types'
import { SPLIT, seatOrder, winnerCategory } from '../elections/parties'
import type { Region } from '../elections/regions'
import { findRegion } from '../elections/regions'
import type { Contest } from '../elections/registry'
import type {
	Candidate,
	CountryRace,
	FirstRound,
	NationalRace,
	PartySeats,
	PartySlot,
	PartyVote,
	Race,
	RegionRace,
	RegionResult,
} from '../types'
import type { DrawerStep } from './elections-url'
import { districtName, districtOfKey, drawerStep } from './elections-url'
import type { Delegation } from './race-math'
import {
	SHARE_DIGITS,
	addCandidates,
	delegation,
	isCalled,
	lead,
	leaders,
	reportingDigits,
	voteLeader,
	winningCandidate,
} from './race-math'

/**
 * The races of a contest as the screens read them: each race with its office,
 * its region, and its district. The national race of a contest gives them.
 */

/** One race of a contest, such as the Georgia Senate race or the 6th District of Georgia. */
export type RaceEntry = {
	/** The search or the runoff details identify a special election. */
	special: boolean
	contest: Contest
	region: Region
	/** The district of a district race, such as `06`, or `null` for a statewide race. */
	district: string | null
	raceId: number
	reporting: number
	/** The candidates, most votes first. */
	candidates: Candidate[]
	/** The seats that the race fills, or 0 for the part of a race for the whole country (see `Race`). */
	seats: number
	/** The first round, for a race that a runoff decides, or `null`. */
	firstRound: FirstRound | null
	/** Whether the race is called. A part of a race for the whole country is called with that race. */
	called: boolean
	/** The lead for the last seat in points, or `null` for an unopposed race or a race with no votes. */
	lead: number | null
}

/** A race in the uncalled table. A share of a national race has no seats of its own. */
export function isOpenRace(entry: RaceEntry): boolean {
	return !entry.called && entry.seats > 0
}

/**
 * The races of a contest from its national race. A region whose key names no
 * region throws, as the parser does for a field it cannot read.
 */
export function readEntries(
	country: CountryCode,
	contest: Contest,
	national: NationalRace,
	specials?: ReadonlySet<number>,
): RaceEntry[] {
	return national.regions.map((race) =>
		readEntry(country, contest, race, isCalled(national.whole ?? race), specials),
	)
}

function readEntry(
	country: CountryCode,
	contest: Contest,
	race: RegionRace,
	called: boolean,
	specials: ReadonlySet<number> | undefined,
): RaceEntry {
	// Only the key of a district holds the key of its region, such as `ga-06`.
	const [key = ''] = contest.depth === 'district' ? race.key.split('-') : [race.key]

	const region = findRegion(country, key)

	if (region === undefined)
		throw new Error(`The race of ${race.key} names no region of the country ${country}.`)

	const district = contest.depth === 'district' ? districtOfKey(race.key) : null

	if (contest.depth === 'district' && district === null) {
		throw new Error(`The race of ${race.key} names no district.`)
	}

	return {
		contest,
		region,
		district,
		raceId: race.raceId,
		special:
			race.special === true || specials?.has(race.firstRound?.raceId ?? race.raceId) === true,
		reporting: race.reporting,
		candidates: race.candidates,
		seats: race.seats,
		firstRound: race.firstRound,
		called,
		lead: lead(race),
	}
}

/**
 * Whether the race of an entry is called: as the race says once it loads. The
 * part of a race for the whole country does not know it, so the entry says it.
 */
export function isRaceCalled(
	entry: Pick<RaceEntry, 'called' | 'seats'>,
	race: Race | undefined,
): boolean {
	return race === undefined || entry.seats === 0 ? entry.called : isCalled(race)
}

/**
 * The race of civicAPI that holds the details of an entry, or `null` for none.
 * The results hold the whole of a declared race, so it needs no read.
 */
export function civicRaceId(entry: RaceEntry | undefined): number | null {
	return entry === undefined || entry.contest.declared !== undefined ? null : entry.raceId
}

/** One call of a race: the race, its winner, and when civicAPI called it. */
export type RaceCall = {
	entry: RaceEntry
	winner: Candidate
	/** When civicAPI called the race. */
	at: string
}

/** The newest calls that have times, and whether some call times could not be read. */
export type CallList = { calls: RaceCall[]; incomplete: boolean }

/** The name of a race without its office: `Georgia`, or `Georgia 6th District`. */
export function entryName(entry: Pick<RaceEntry, 'region' | 'district'>): string {
	return entry.district === null
		? entry.region.name
		: `${entry.region.name} ${districtName(entry.district)}`
}

/** The name of a race among the races of one place: `Senate`, or `House 6th District`. */
export function officeRaceName({
	contest,
	district,
}: Pick<RaceEntry, 'contest' | 'district'>): string {
	return district === null ? contest.label : `${contest.label} ${districtName(district)}`
}

/** The name of a race with its place: `Georgia Senate`, or `Georgia House 6th District`. */
export function raceName(entry: Pick<RaceEntry, 'region' | 'contest' | 'district'>): string {
	return `${entry.region.name} ${officeRaceName(entry)}`
}

/**
 * The texts that name the place of a race in a search: its name, then its
 * codes. A region-wide race has the key of its region, such as the postal code `ga`. A
 * district has its code with and without the leading zero, such as `la-05` and
 * `la-5`, and each of them holds the key. An at-large seat also has the word
 * `District`, which its name leaves out.
 */
export function placeTexts(entry: Pick<RaceEntry, 'region' | 'district'>): string[] {
	const { region, district } = entry

	if (district === null) return [entryName(entry), region.key]

	return [
		entryName(entry),
		`${region.key}-${district}`,
		`${region.key}-${district.replace(/^0/, '')}`,
		...(district === 'al' ? ['District'] : []),
	]
}

/**
 * The letters and digits of the name of a place, folded for a search. civicAPI
 * and the atlas write some names in two ways, such as `St Joseph` and
 * `St. Joseph`, or `La Salle` and `LaSalle`. Thus the periods and the spaces do
 * not count.
 */
export function foldPlace(name: string): string {
	return foldText(name).replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * A text folded for a search of words: with no case, no accents, and no marks,
 * such as an apostrophe, a comma, or a period. A phone types the apostrophe of
 * `O'Connor` as a curly quote. The hyphen stays, because the code of a district
 * has one, such as `la-05`.
 */
export function foldWords(text: string): string {
	return foldText(text).replace(/[^\p{L}\p{N}\s-]/gu, '')
}

/** The words of a query, each folded for a search (`foldWords`). */
export function searchWords(query: string): string[] {
	return foldWords(query).split(/\s+/).filter(Boolean)
}

/**
 * Whether texts match a search: each word of the query is in one of the
 * texts, with no regard to case, accents, or marks (`foldWords`). An empty query
 * matches each text.
 */
export function matchesWords(texts: readonly string[], query: string): boolean {
	const words = searchWords(query)

	if (words.length === 0) return true

	const text = foldWords(texts.join(' '))

	return words.every((word) => text.includes(word))
}

/**
 * The names of the candidates of a race, the leaders first. A race that a
 * runoff decides also gives each candidate of only its first round.
 */
export function candidateNames(entry: RaceEntry): string[] {
	const candidates = [...entry.candidates, ...(entry.firstRound?.candidates ?? [])]

	return [...new Set(candidates.map((candidate) => candidate.name))]
}

/**
 * Whether a race matches a search: each word of the query is in the name or
 * the codes of its place (`placeTexts`), or in the name of one of its
 * candidates (`candidateNames`). An empty query matches each race.
 */
export function matchesSearch(entry: RaceEntry, query: string): boolean {
	return matchesWords([...placeTexts(entry), ...candidateNames(entry)], query)
}

/** The key of a race within its contest, as in the aggregate. */
function placeKey(entry: RaceEntry): string {
	return entry.district === null ? entry.region.key : `${entry.region.key}-${entry.district}`
}

/** The kind of a single race. A detail read can identify another special election. */
export function raceKind(entry: RaceEntry | CountryRace | null, special = false): string | null {
	if (entry === null) return null

	const isSpecial = special || ('special' in entry && entry.special)

	if (entry.firstRound !== null) return isSpecial ? 'Special election runoff' : 'Runoff'

	return isSpecial ? 'Special election' : null
}

/** A region heading names the office only when the view shows one special election or runoff. */
export function regionOverline(entries: readonly RaceEntry[]): string | null {
	const [only] = entries

	if (entries.length !== 1 || only === undefined) return null

	const kind = raceKind(only)

	return kind === null ? null : `${only.contest.label} ${kind.toLowerCase()}`
}

/** A key of a race that is unique in an election, such as `senate:ga` or `house:ga-06`. */
export function entryKey(entry: RaceEntry): string {
	return `${entry.contest.slug}:${placeKey(entry)}`
}

/**
 * The races with the smallest lead, closest first. An unopposed race and a
 * race with no votes have no lead, so they are never close.
 *
 * @param entries - The races to pick from.
 * @param count - The most races to give.
 */
export function closestRaces(entries: readonly RaceEntry[], count: number): RaceEntry[] {
	return entries
		.filter((entry): entry is RaceEntry & { lead: number } => entry.lead !== null)
		.sort((a, b) => a.lead - b.lead)
		.slice(0, count)
}

/** The maximum number of closest races that a page shows, unless it lists each race that is not called. */
export const CLOSEST_COUNT = 6

/**
 * The closest races of a page: of its open races, or of all its races once each
 * of them is called. A part of a race for the whole country is no race of its own.
 */
export function pageClosest(entries: readonly RaceEntry[]): RaceEntry[] {
	const open = entries.filter(isOpenRace)

	return closestRaces(
		open.length > 0 ? open : entries.filter((entry) => entry.seats > 0),
		CLOSEST_COUNT,
	)
}

/** Every race of a list, closest first, then each race with no lead in the order of the list. */
export function closestFirst(entries: readonly RaceEntry[]): RaceEntry[] {
	return [
		...closestRaces(entries, entries.length),
		...entries.filter((entry) => entry.lead === null),
	]
}

/** One group of seats of a seat chart. */
export type SeatGroup = {
	label: string
	seats: number
	slot: PartySlot | 'zinc'
	hollow?: boolean
}

/**
 * The seats of a contest as the groups of a seat chart, in the order of the
 * country (`seatOrder`), then most seats first. The seats that are not called
 * are one hollow group.
 */
export function seatGroups(
	country: CountryCode,
	contest: Contest,
	parties: readonly PartySeats[],
): SeatGroup[] {
	const held = parties.reduce((sum, party) => sum + party.seats, 0)

	const open = Math.max(0, contest.seats - held)

	const groups: (SeatGroup & { order: number })[] = parties.map((party) => ({
		label: party.name,
		seats: party.seats,
		slot: party.slot,
		order: seatOrder(country, party.slot),
	}))

	if (open > 0)
		groups.push({
			label: 'Not called',
			seats: open,
			slot: 'zinc',
			hollow: true,
			order: seatOrder(country, null),
		})

	return groups.sort((a, b) => a.order - b.order).map(({ order: _order, ...group }) => group)
}

/** The name of the row that holds each party with no seat. */
const OTHER_PARTIES = 'Other'

/**
 * The rows of a party vote: each party with a seat, most votes first, then the
 * parties with no seat as one row.
 *
 * @param parties - The party vote, most votes first.
 */
export function partyVoteRows(parties: readonly PartyVote[]): PartyVote[] {
	const seated = parties.filter((party) => party.regionSeats + party.listSeats > 0)

	const others = parties.filter((party) => party.regionSeats + party.listSeats === 0)

	if (others.length === 0) return seated

	return [
		...seated,
		{
			party: OTHER_PARTIES,
			slot: 'zinc',
			votes: others.reduce((sum, party) => sum + party.votes, 0),
			percent: others.reduce((sum, party) => sum + party.percent, 0),
			regionSeats: 0,
			listSeats: 0,
		},
	]
}

/** The seats of each region of a district contest, by region key. */
export function delegations(entries: readonly RaceEntry[]): Map<string, Delegation> {
	const byRegion = new Map<string, Candidate[][]>()

	for (const entry of entries) {
		const districts = byRegion.get(entry.region.key) ?? []

		districts.push(entry.candidates)

		byRegion.set(entry.region.key, districts)
	}

	return new Map([...byRegion].map(([key, districts]) => [key, delegation(districts)]))
}

/** The races of one office, as the Drawer reads them. */
export type OfficeRaces = { contest: Contest; entries: readonly RaceEntry[] }

/**
 * The step that the Drawer shows for the step of an address. A district with no
 * race falls back to its office. An office with no race in the region falls back
 * to the overview of the region, or of the subregion of the step. `null` for a closed Drawer, and for a
 * region with no race, such as the District of Columbia.
 */
export function shownStep(
	results: readonly OfficeRaces[],
	step: DrawerStep | null,
): DrawerStep | null {
	if (step === null) return null

	const entries = regionRaces(results, step.region).flatMap((office) => office.entries)

	if (entries.length === 0) return null

	if (step.office === null) return step

	const races = entries.filter((entry) => entry.contest.slug === step.office)

	if (races.length === 0) return { ...step, office: null, district: null }

	return step.district === null || races.some((entry) => entry.district === step.district)
		? step
		: { ...step, district: null }
}

/** The races of each office in one region, in the order of the registry. */
export function regionRaces(results: readonly OfficeRaces[], region: Region): OfficeRaces[] {
	return results.map(({ contest, entries }) => ({
		contest,
		entries: entries.filter((entry) => entry.region.key === region.key),
	}))
}

/**
 * The race that a step of the Drawer shows in full: the race of a region-wide
 * office, or of a district. The overview and the delegation of a region show no
 * one race, so they give `undefined`, as does a race that the results do not
 * hold.
 */
export function stepEntry(
	results: readonly OfficeRaces[],
	step: DrawerStep,
): RaceEntry | undefined {
	const office = results.find((result) => result.contest.slug === step.office)

	if (office === undefined) return undefined

	if (office.contest.depth === 'district' && step.district === null) return undefined

	return office.entries.find(
		(entry) => entry.region.key === step.region.key && entry.district === step.district,
	)
}

/**
 * The step of the Drawer after a switch to another office of the same region.
 * It keeps the view and the subregion, and drops the district, which belongs to
 * the old office. An office with one race in the region, such as the House of
 * Wyoming, opens on that race. A switch to the office of the step moves nothing.
 *
 * @param races - The races of the region (see {@link regionRaces}).
 * @param step - The step before the switch.
 * @param office - The slug of the office to switch to.
 */
export function switchOffice(
	races: readonly OfficeRaces[],
	step: DrawerStep,
	office: string,
): DrawerStep {
	if (office === step.office) return step

	const entries = races.find(({ contest }) => contest.slug === office)?.entries ?? []

	const district = entries.length === 1 ? (entries[0]?.district ?? null) : null

	return { ...step, office, district }
}

/** The step of the Drawer on the race of an entry: its office in its region, or its district. */
export function entryStep(entry: RaceEntry): DrawerStep {
	return drawerStep(entry.region, { office: entry.contest.slug, district: entry.district })
}

/** The newest update of a set of races, as an ISO time, or `null` for none. */
export function newestUpdate(races: readonly { updated: string }[]): string | null {
	return races.reduce<string | null>(
		(newest, race) =>
			newest === null || Date.parse(race.updated) > Date.parse(newest) ? race.updated : newest,
		null,
	)
}

/**
 * What a map says of a race or a subregion: its two leaders with their shares,
 * and the percent reporting (`reportingDigits`). The percent never rounds up, so a
 * count short of 100 never shows `100%`. A candidate with no votes does not lead, so a race
 * with no votes gives the reporting alone.
 */
export function raceDetail({
	candidates,
	reporting,
}: Pick<RaceEntry, 'candidates' | 'reporting'>): MapRegionDetail[] {
	const { leader, runnerUp } = leaders(candidates)

	return [
		...[leader, runnerUp].flatMap((candidate) =>
			candidate === undefined || candidate.votes === 0
				? []
				: [
						{
							value: `${candidate.percent.toFixed(SHARE_DIGITS)}%`,
							label: candidate.name,
							color: candidate.slot,
						},
					],
		),
		{
			value: `${(Math.trunc(reporting * 10) / 10).toFixed(reportingDigits(reporting))}%`,
			label: 'reporting',
		},
	]
}

/**
 * The category of a region-wide race on the Winner map: the party of the winner,
 * or the lead of the party of the leader while the race is not called. A race
 * that fills more than one seat takes the party of its first winner. The part of
 * a race for the whole country takes the party of its leader, because the race is
 * not won there. A race that is not called has no category before its first votes.
 */
export function raceWinner(
	entry: Pick<RaceEntry, 'region' | 'candidates' | 'called' | 'seats'>,
): string | null {
	const won = entry.called && entry.seats > 0

	const leader = won ? winningCandidate(entry.candidates) : voteLeader(entry.candidates)

	return leader === undefined
		? null
		: winnerCategory(entry.region.country, leader.slot, entry.called)
}

/**
 * The category of a subregion on the subregion map: the party of its leader. It
 * takes the solid tone once its count ended (`counted`), and the soft tone
 * while it counts. A subregion with no votes has no category.
 */
export function subregionWinner(
	country: CountryCode,
	subregion: Pick<RegionResult, 'candidates' | 'counted'>,
): string | null {
	const leader = voteLeader(subregion.candidates)

	return leader === undefined ? null : winnerCategory(country, leader.slot, subregion.counted)
}

/** One subregion of the subregion map: its id, its category, or `null` with no votes yet, and its tooltip lines. */
export type SubregionRow = { id: string; winner: string | null; detail: MapRegionDetail[] }

/**
 * The rows of the subregion map of a race. The page of a region makes them on
 * the server, because the candidates of each subregion are several times their
 * size. Messages shows no link preview for a page over 1 MB.
 */
export function subregionRows(
	country: CountryCode,
	subregions: readonly RegionResult[],
): SubregionRow[] {
	return subregions.map((subregion) => ({
		id: subregion.id,
		winner: subregionWinner(country, subregion),
		detail: raceDetail(subregion),
	}))
}

/**
 * The category of a delegation on the Winner map. A side with more than half
 * of the seats of the region is the winner. A tie of the two largest sides of
 * the called seats is `Split`. Short of that, the side with the most called
 * seats is the winner when every seat is called, and leads while a seat is
 * not. A delegation with no called seat takes the lead of the side that leads
 * the most of its seats, as a region-wide race that is not called does. With no
 * seat called, it has no category for a tie of the leads, for no votes in any
 * seat, or for no seat.
 */
export function delegationWinner(
	country: CountryCode,
	{ parties, leads, called, total }: Delegation,
): string | null {
	const [first, second] = parties

	if (first === undefined) {
		const [leader, runnerUp] = leads

		return leader === undefined || runnerUp?.seats === leader.seats
			? null
			: winnerCategory(country, leader.slot, false)
	}

	const won = first.seats > total / 2

	if (!won && second?.seats === first.seats) return SPLIT

	return winnerCategory(country, first.slot, won || called === total)
}

/**
 * The counties of many races of one office in a state, such as the districts of
 * the House, as one subregion map: the votes of each party in each subregion,
 * added over the races. The count of a subregion ends once it ends in each race
 * there, and the subregion takes the lowest percent reporting of its races.
 * Each party is one row, most votes first, and no row is a winner.
 *
 * @param races - The subregions of each race.
 */
export function partySubregions(races: readonly (readonly RegionResult[])[]): RegionResult[] {
	const byId = new Map<string, RegionResult[]>()

	for (const subregion of races.flat()) {
		byId.set(subregion.id, [...(byId.get(subregion.id) ?? []), subregion])
	}

	return [...byId.values()].flatMap((parts) => {
		const [first] = parts

		if (first === undefined) return []

		return {
			...first,
			reporting: Math.min(...parts.map((part) => part.reporting)),
			counted: parts.every((part) => part.counted),
			candidates: addCandidates(
				parts.flatMap((part) =>
					part.candidates.map((candidate) => ({
						...candidate,
						name: candidate.party,
						winner: false,
						incumbent: false,
					})),
				),
			),
		}
	})
}
