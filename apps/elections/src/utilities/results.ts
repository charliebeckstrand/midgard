import { foldText } from 'ui/core'
import type { MapRegionDetail } from 'ui/modules/map'
import { SPLIT, seatOrder, slotLabel } from '../elections/parties'
import type { Region } from '../elections/regions'
import { findRegion } from '../elections/regions'
import type { Contest } from '../elections/registry'
import type {
	Candidate,
	FirstRound,
	NationalRace,
	PartySeats,
	PartySlot,
	Race,
	RegionRace,
	RegionResult,
} from '../types'
import type { DrawerStep } from './elections-url'
import { districtName, districtOfKey, drawerStep } from './elections-url'
import type { Delegation } from './race-math'
import {
	SHARE_DIGITS,
	delegation,
	isCalled,
	lead,
	leaders,
	voteLeader,
	winningCandidate,
} from './race-math'

/**
 * The races of a contest as the screens read them: each race with its office,
 * its region, and its district. The national race of a contest gives them.
 */

/** One race of a contest, such as the Georgia Senate race or the 6th District of Georgia. */
export type RaceEntry = {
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

/**
 * The races of a contest from its national race. A region whose key names no
 * region throws, as the parser does for a field it cannot read.
 */
export function readEntries(
	country: string,
	contest: Contest,
	national: NationalRace,
): RaceEntry[] {
	return national.regions.map((race) =>
		readEntry(country, contest, race, isCalled(national.whole ?? race)),
	)
}

function readEntry(
	country: string,
	contest: Contest,
	race: RegionRace,
	called: boolean,
): RaceEntry {
	const [key = ''] = race.key.split('-')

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

/** One call of a race: the race, its winner, and when civicAPI called it. */
export type RaceCall = {
	entry: RaceEntry
	winner: Candidate
	/** When civicAPI called the race. */
	at: string
}

/** The name of a race without its office: `Georgia`, or `Georgia 6th District`. */
export function entryName(entry: Pick<RaceEntry, 'region' | 'district'>): string {
	return entry.district === null
		? entry.region.name
		: `${entry.region.name} ${districtName(entry.district)}`
}

/**
 * The texts that name the place of a race in a search: its name, then its
 * codes. A region-wide race has the key of its region, such as the postal code `ga`. A
 * district has its code with and without the leading zero, such as `la-05` and
 * `la-5`, and each of them holds the key.
 */
export function placeTexts(entry: Pick<RaceEntry, 'region' | 'district'>): string[] {
	const { region, district } = entry

	if (district === null) return [entryName(entry), region.key]

	return [
		entryName(entry),
		`${region.key}-${district}`,
		`${region.key}-${district.replace(/^0/, '')}`,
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

/** The words of a query, each folded for a search (`foldText`). */
export function searchWords(query: string): string[] {
	return foldText(query).split(/\s+/).filter(Boolean)
}

/**
 * Whether texts match a search: each word of the query is in one of the
 * texts, with no regard to case or accents. An empty query matches each text.
 */
export function matchesWords(texts: readonly string[], query: string): boolean {
	const words = searchWords(query)

	if (words.length === 0) return true

	const text = foldText(texts.join(' '))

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

/** A key of a race that is unique in an election, such as `senate:ga` or `house:ga-06`. */
export function entryKey(entry: RaceEntry): string {
	const place = entry.district === null ? entry.region.key : `${entry.region.key}-${entry.district}`

	return `${entry.contest.slug}:${place}`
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
	country: string,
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
 * and the percent reporting, cut to a whole number so that a count short of
 * 100 never shows `100%`. A candidate with no votes does not lead, so a race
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
		{ value: `${Math.trunc(reporting)}%`, label: 'reporting' },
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

	const side = leader === undefined ? undefined : slotLabel(entry.region.country, leader.slot)

	if (side === undefined) return null

	return entry.called ? side : `${side} lead`
}

/**
 * The category of a subregion on the subregion map: the party of its leader. It
 * takes the solid tone once its count ended (`counted`), and the soft tone
 * while it counts. A subregion with no votes has no category.
 */
export function subregionWinner(
	country: string,
	subregion: Pick<RegionResult, 'candidates' | 'counted'>,
): string | null {
	const leader = voteLeader(subregion.candidates)

	const side = leader === undefined ? undefined : slotLabel(country, leader.slot)

	if (side === undefined) return null

	return subregion.counted ? side : `${side} lead`
}

/** One subregion of the subregion map: its id, its category, or `null` with no votes yet, and its tooltip lines. */
export type SubregionRow = { id: string; winner: string | null; detail: MapRegionDetail[] }

/**
 * The rows of the subregion map of a race. The page of a region makes them on
 * the server, because the candidates of each subregion are several times their
 * size. Messages shows no link preview for a page over 1 MB.
 */
export function subregionRows(
	country: string,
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
	country: string,
	{ parties, leads, called, total }: Delegation,
): string | null {
	const [first, second] = parties

	if (first === undefined) {
		const [leader, runnerUp] = leads

		const side = leader === undefined ? undefined : slotLabel(country, leader.slot)

		if (side === undefined || (runnerUp !== undefined && runnerUp.seats === leader?.seats)) {
			return null
		}

		return `${side} lead`
	}

	const side = slotLabel(country, first.slot)

	if (first.seats > total / 2) return side ?? null

	if (second !== undefined && second.seats === first.seats) return SPLIT

	if (side === undefined) return null

	return called === total ? side : `${side} lead`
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
	const byId = new Map<string, { subregion: RegionResult; votes: Map<string, Candidate> }>()

	for (const subregions of races) {
		for (const subregion of subregions) {
			const held = byId.get(subregion.id) ?? {
				subregion: { ...subregion, candidates: [] },
				votes: new Map<string, Candidate>(),
			}

			held.subregion.reporting = Math.min(held.subregion.reporting, subregion.reporting)

			held.subregion.counted = held.subregion.counted && subregion.counted

			for (const candidate of subregion.candidates) {
				const party = held.votes.get(candidate.party)

				held.votes.set(candidate.party, {
					name: candidate.party,
					party: candidate.party,
					slot: candidate.slot,
					votes: (party?.votes ?? 0) + candidate.votes,
					percent: 0,
					winner: false,
					incumbent: false,
				})
			}

			byId.set(subregion.id, held)
		}
	}

	return [...byId.values()].map(({ subregion, votes }) => {
		const total = [...votes.values()].reduce((sum, party) => sum + party.votes, 0)

		const candidates = [...votes.values()]
			.map((party) => ({ ...party, percent: total === 0 ? 0 : (party.votes / total) * 100 }))
			.sort((a, b) => b.votes - a.votes)

		return { ...subregion, candidates }
	})
}
