import type { DateText } from 'ui/server'
import { formatDateText } from 'ui/server'
import { NO_PARTY } from '../../countries/no-party'
import type { CountryCode } from '../../countries/types'
import { partySlot } from '../../elections/parties'
import type { Candidate, RegionRace, RegionResult } from '../../types'
import { addCandidates, isFullyIn, totalVotes } from '../../utilities/race-math'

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
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
		throw new CivicShapeError(`${path} must be a nonnegative safe integer.`)
	}

	return value
}

export function raceId(value: unknown, path: string): number {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
		throw new CivicShapeError(`${path} must be a positive safe integer.`)
	}

	return value
}

export function percent(value: unknown, path: string): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
		throw new CivicShapeError(`${path} must be a number from 0 to 100.`)
	}

	return value
}

export function flag(value: unknown, path: string): boolean {
	if (typeof value !== 'boolean') throw new CivicShapeError(`${path} is not a flag.`)

	return value
}

/**
 * The district of a race, such as `ga-06`, or `null` for a statewide race.
 * civicAPI gives some statewide races their state again as the district, such as
 * `AZ` for the governor of Arizona.
 *
 * @param state - The key of the state of the race, such as `az`.
 */
export function districtCode(raw: Json, state: string | null): string | null {
	if (raw.district === null || raw.district === undefined) return null

	const code = text(raw.district, 'race.district').toLowerCase()

	return code === state ? null : code
}

export function optionalText(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null
}

/** A date and a clock time with seconds and an explicit zone. */
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

/** Date.parse can move February 30 into March. Require the same day after parsing. */
export function isCalendarDay(day: string): boolean {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(day) &&
		Number.isFinite(Date.parse(day)) &&
		new Date(day).toISOString().slice(0, 10) === day
	)
}

function isIsoTime(at: string): boolean {
	return ISO_TIME.test(at) && Number.isFinite(Date.parse(at)) && isCalendarDay(at.slice(0, 10))
}

/** The day of a round uses UTC, as the election day on the screen does. */
export function isElectionDay(value: unknown, expected: string): boolean {
	return (
		value === expected ||
		(typeof value === 'string' &&
			isIsoTime(value) &&
			new Date(value).toISOString().slice(0, 10) === expected)
	)
}

/** The time of the last update, which the app needs to compare results. */
export function raceUpdate(value: unknown): string {
	const at = text(value, 'race.last_updated')

	if (!isIsoTime(at)) {
		throw new CivicShapeError('race.last_updated must be an ISO time with a time zone.')
	}

	return at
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

function readCandidate(country: CountryCode, value: unknown, path: string): Candidate {
	const raw = record(value, path)

	const party = readParty(raw.party, `${path}.party`)

	return {
		name: text(raw.name, `${path}.name`),
		party,
		slot: partySlot(country, party),
		votes: count(raw.votes, `${path}.votes`),
		percent: percent(raw.percent, `${path}.percent`),
		winner: flag(raw.winner, `${path}.winner`),
		incumbent: flag(raw.incumbent, `${path}.incumbent`),
	}
}

/** The candidates of a race or a region, most votes first. */
export function readCandidates(country: CountryCode, value: unknown, path: string): Candidate[] {
	const candidates = list(value, path).map((entry, index) =>
		readCandidate(country, entry, `${path}[${index}]`),
	)

	if (candidates.length === 0) throw new CivicShapeError(`${path} has no candidates.`)

	return candidates.sort((a, b) => b.votes - a.votes)
}

/** The race of a region in a national race, or its part of a race for the whole country, from its row. */
export function readRegionRace(
	country: CountryCode,
	key: string,
	row: Json,
	path: string,
	seats: number,
): RegionRace {
	return {
		key,
		raceId: raceId(row.election_id, `${path}.election_id`),
		reporting: percent(row.percent_reporting, `${path}.percent_reporting`),
		candidates: readCandidates(country, row.candidates, `${path}.candidates`),
		seats,
		firstRound: null,
	}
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

/**
 * Adds the candidates of two parts of one subregion, by name. The percent
 * reporting of the subregion is the share of the expected vote of the parts that
 * is in. The expected vote of a part is its votes over its percent reporting,
 * so a part with 0% reporting has no known expected vote and adds none.
 */
function mergeSubregion(a: RegionResult, b: RegionResult): RegionResult {
	const counted = [a, b].filter((part) => part.reporting > 0)

	const expected = counted.reduce(
		(sum, part) => sum + (totalVotes(part.candidates) * 100) / part.reporting,
		0,
	)

	const reporting =
		expected === 0
			? a.reporting
			: (totalVotes(counted.flatMap((part) => part.candidates)) * 100) / expected

	return {
		...a,
		reporting,
		counted: a.counted && b.counted,
		candidates: addCandidates([...a.candidates, ...b.candidates]),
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
	country: CountryCode,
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

		const reporting = percent(row.percent_reporting, `${at}.percent_reporting`)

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
