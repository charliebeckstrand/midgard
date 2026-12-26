import type { DateText } from 'ui/server'
import { formatDateText } from 'ui/server'
import { NO_PARTY, partySlot } from '../../elections/parties'
import type { Candidate, RegionResult } from '../../types'
import { isFullyIn } from '../../utilities/race-math'

/**
 * The fields of a civicAPI answer that the reader of each country shares. A
 * reader reads each field the screens need into the types of the app, and fails
 * closed: an answer without such a field throws, and the error boundary of the
 * page shows it. A skipped row would change a total with no sign, and an error
 * does not. A field the screens can do without, such as `called_at`, is
 * optional.
 */

/** An answer of civicAPI that does not have the shape the app reads. */
export class CivicShapeError extends Error {
	override name = 'CivicShapeError'
}

/** An object of an answer. */
export type Json = Record<string, unknown>

export function record(value: unknown, path: string): Json {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new CivicShapeError(`${path} is not an object.`)
	}

	return value as Json
}

export function list(value: unknown, path: string): unknown[] {
	if (!Array.isArray(value)) throw new CivicShapeError(`${path} is not a list.`)

	return value
}

export function text(value: unknown, path: string): string {
	if (typeof value !== 'string' || value.trim() === '') {
		throw new CivicShapeError(`${path} is not a text.`)
	}

	// civicAPI writes some names with two spaces, such as "Pete  Ricketts".
	return value.trim().replace(/\s+/g, ' ')
}

export function count(value: unknown, path: string): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
		throw new CivicShapeError(`${path} is not a number.`)
	}

	return value
}

export function flag(value: unknown, path: string): boolean {
	if (typeof value !== 'boolean') throw new CivicShapeError(`${path} is not a flag.`)

	return value
}

export function optionalText(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null
}

/**
 * The format of a time of a race: the day and the time, with the name of the
 * zone, in the locale of the app.
 */
const WHEN = {
	month: 'short',
	day: 'numeric',
	year: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	timeZoneName: 'short',
} as const satisfies Intl.DateTimeFormatOptions

/**
 * A time of a race, with its text in the zone of the region, such as
 * `Nov 3, 2026, 7:00 PM CST`, or `null` where civicAPI gives no time or a
 * time that does not parse. The screens can do without a time, so it does not
 * fail the read.
 *
 * The server writes the text (`formatDateText`), and each browser shows that
 * text, so a reload paints the time and the Drawer does not render again at
 * hydration.
 */
export function raceTime(value: unknown, zone: string): DateText | null {
	const at = optionalText(value)

	return at === null ? null : formatDateText(at, { ...WHEN, timeZone: zone })
}

/** The format of an election day with no year. A day is a date, so it reads in UTC: each zone shows the same day. */
const DAY = {
	month: 'long',
	day: 'numeric',
	timeZone: 'UTC',
} as const satisfies Intl.DateTimeFormatOptions

/** The election day of a race, such as `November 3`, or `null` where civicAPI gives none that parses. */
export function raceDay(value: unknown): DateText | null {
	const at = optionalText(value)

	return at === null ? null : formatDateText(at, DAY)
}

/** The party of a candidate. An empty party is a choice with no party, and any other value throws. */
function readParty(value: unknown, path: string): string {
	if (value === '') return NO_PARTY

	return text(value, path)
}

function readCandidate(country: string, value: unknown, path: string): Candidate {
	const raw = record(value, path)

	const party = readParty(raw.party, `${path}.party`)

	return {
		name: text(raw.name, `${path}.name`),
		party,
		slot: partySlot(country, party),
		votes: count(raw.votes, `${path}.votes`),
		percent: count(raw.percent, `${path}.percent`),
		winner: flag(raw.winner, `${path}.winner`),
		incumbent: flag(raw.incumbent, `${path}.incumbent`),
	}
}

/** The candidates of a race or a region, most votes first. */
export function readCandidates(country: string, value: unknown, path: string): Candidate[] {
	const candidates = list(value, path).map((entry, index) =>
		readCandidate(country, entry, `${path}[${index}]`),
	)

	if (candidates.length === 0) throw new CivicShapeError(`${path} has no candidates.`)

	return candidates.sort((a, b) => b.votes - a.votes)
}

/**
 * The ids of the subregions of a region, by the name of the subregion in the
 * form of {@link foldName}, from the atlas. A reader finds a subregion that
 * civicAPI sends with no id through it.
 */
export type SubregionNames = (regionId: string) => ReadonlyMap<string, string>

/**
 * A name in the form that the atlas lookup keys on: lowercase, with no periods
 * and single spaces. civicAPI writes `St Joseph` where the atlas has `St. Joseph`.
 */
export function foldName(name: string): string {
	return name.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
}

/** The votes of a subregion or a part of one. */
function countedVotes(part: RegionResult): number {
	return part.candidates.reduce((sum, candidate) => sum + candidate.votes, 0)
}

/**
 * Adds the candidates of two parts of one subregion, by name. The percent
 * reporting of the subregion is the share of the expected vote of the parts that
 * is in. The expected vote of a part is its votes over its percent reporting,
 * so a part with 0% reporting has no known expected vote and adds none.
 */
function mergeSubregion(a: RegionResult, b: RegionResult): RegionResult {
	const votes = new Map<string, Candidate>()

	for (const candidate of [...a.candidates, ...b.candidates]) {
		const held = votes.get(candidate.name)

		votes.set(candidate.name, held ? { ...held, votes: held.votes + candidate.votes } : candidate)
	}

	const total = [...votes.values()].reduce((sum, candidate) => sum + candidate.votes, 0)

	const counted = [a, b].filter((part) => part.reporting > 0)

	const expected = counted.reduce(
		(sum, part) => sum + (countedVotes(part) * 100) / part.reporting,
		0,
	)

	const reporting =
		expected === 0
			? a.reporting
			: (counted.reduce((sum, part) => sum + countedVotes(part), 0) * 100) / expected

	return {
		...a,
		reporting,
		counted: a.counted && b.counted,
		candidates: [...votes.values()]
			.map((candidate) => ({
				...candidate,
				percent: total === 0 ? 0 : (candidate.votes / total) * 100,
			}))
			.sort((x, y) => y.votes - x.votes),
	}
}

/** The subregion of the atlas that a row of a race counts in. */
export type RowPlace = { id: string; name: string }

/**
 * The subregions of a race, joined to the atlas by their ids. Rows of one
 * place are parts of one subregion, so their votes add.
 *
 * @param country - The code of the country of the race.
 * @param value - The rows of the race, by the key of each.
 * @param ended - The count of the race ended, so the count of each subregion did too.
 * @param place - The subregion of a row, or `null` for a row that the reader
 * leaves out, because another row holds its votes.
 */
export function readSubregions(
	country: string,
	value: unknown,
	ended: boolean,
	place: (row: Json, name: string, path: string) => RowPlace | null,
): RegionResult[] {
	const path = 'race.region_results'

	const subregions = new Map<string, RegionResult>()

	for (const [slug, entry] of Object.entries(record(value, path))) {
		const at = `${path}.${slug}`

		const row = record(entry, at)

		const found = place(row, text(row.name, `${at}.name`), at)

		if (found === null) continue

		const reporting = count(row.percent_reporting, `${at}.percent_reporting`)

		const subregion: RegionResult = {
			...found,
			reporting,
			counted: ended || isFullyIn(reporting),
			candidates: readCandidates(country, row.candidates, `${at}.candidates`),
		}

		const held = subregions.get(found.id)

		subregions.set(found.id, held ? mergeSubregion(held, subregion) : subregion)
	}

	return [...subregions.values()]
}
