import { cacheLife } from 'next/cache'
import { COUNTRIES } from '../countries'
import type { CountryCode } from '../countries/types'
import { findRegion } from '../elections/regions'
import type { Candidate, NationalRace } from '../types'
import { CivicUnavailable, fetchRunoffs } from './civic'
import type { Json } from './readers/fields'
import {
	CivicShapeError,
	foldName,
	isElectionDay,
	list,
	raceId,
	record,
	text,
} from './readers/fields'

type Runoff = {
	id: number
	key: string | null
	date: string
	office: string
	names: string[]
}

function nextDay(date: string): string {
	const at = new Date(date)

	at.setUTCDate(at.getUTCDate() + 1)

	return at.toISOString().slice(0, 10)
}

/** A national result has no key. A row for another place returns undefined. */
function placeKey(
	row: Json,
	country: CountryCode,
	name: string,
	office: string,
): string | null | undefined {
	const state = row.province === null ? null : text(row.province, 'search.province').toLowerCase()
	const province = state?.startsWith(`${country}-`) ? state.slice(3) : state
	const district =
		row.district === null ? null : text(row.district, 'search.district').toLowerCase()

	if (province !== null && !findRegion(country, province)) return undefined

	if (district !== null && (!province || !district.startsWith(`${province}-`))) return undefined

	// Overseas results also omit the province and district of a national race.
	if (province === null && name !== `${COUNTRIES[country].name} ${office} Runoff`) return undefined

	return district ?? province
}

function readMatch(row: Json, country: CountryCode, start: string): Runoff | null {
	if (
		row.country !== country.toUpperCase() ||
		(row.municipality !== null && row.municipality !== undefined)
	)
		return null

	const name = text(row.election_name, 'search.election_name')

	if (!/\brunoff\b/i.test(name)) return null

	const office = text(row.type, 'search.type')
	const at = text(row.election_date, 'search.election_date')
	if (!Number.isFinite(Date.parse(at))) return null

	const day = new Date(at).toISOString().slice(0, 10)
	if (!isElectionDay(at, day) || day < start) return null

	const key = placeKey(row, country, name, office)
	if (key === undefined) return null

	const names = list(row.candidates, 'search.candidates').map((entry) =>
		foldName(text(record(entry, 'candidate').name, 'candidate.name')),
	)

	return {
		id: raceId(row.id, 'search.id'),
		key,
		date: day,
		office,
		names,
	}
}

/** A search gives the office in type. The detail gives it in election_type. */
async function search(country: CountryCode, date: string): Promise<Runoff[] | null> {
	'use cache'

	const start = nextDay(date)
	const matches: Runoff[] = []

	try {
		const read = await fetchRunoffs(country, start)

		if (!read.ok) throw new CivicUnavailable(read.message)

		const result = record(read.raw, 'search')
		const races = list(result.races, 'search.races')

		if (result.count !== races.length) throw new CivicShapeError('Incomplete runoff search.')

		for (const item of races) {
			const match = readMatch(record(item, 'search.races[]'), country, start)
			if (match) matches.push(match)
		}
	} catch (error) {
		if (
			!(
				error instanceof CivicUnavailable ||
				error instanceof CivicShapeError ||
				error instanceof SyntaxError
			)
		)
			throw error

		cacheLife('seconds')
		console.warn(`Could not find runoffs for ${country} on ${date}: ${error.message}`)

		return null
	}

	cacheLife('minutes')

	return matches
}

function sameNames(names: readonly string[], finalists: readonly string[]): boolean {
	if (names.length !== finalists.length) return false

	const expected = new Set(finalists.map(foldName))

	return (
		expected.size === names.length &&
		new Set(names).size === names.length &&
		names.every((name) => expected.has(name))
	)
}

/** A new count can change the order of the finalists. */
export function checkFinalists(
	id: number,
	finalists: readonly string[],
	candidates: readonly Candidate[],
): void {
	const names = candidates.map(({ name }) => foldName(name))

	if (!sameNames(names, finalists))
		throw new CivicShapeError(`Race ${id} has different candidates from the runoff search.`)
}

type Links = { date: string; country: CountryCode; matches: Runoff[]; verified: boolean }

// Keep the order even after a search removes the links. An earlier search
// can still be in flight when a later search finds two matches.
let sequence = 0
const searches = new Map<number, { order: number; links?: Links }>()

function updateLinks(id: number, order: number, links?: Links) {
	const latest = searches.get(id)
	if (latest && latest.order > order) return

	searches.set(id, { order, links })
}

/** Defer the failure to the request, as for an unavailable race. */
async function missingRunoff(id: number, place: string): Promise<string> {
	'use cache'

	cacheLife('seconds')
	const message = `Race ${id} needs one runoff for ${place}.`
	console.warn(message)

	return message
}

/** A failed search can reuse verified links. A new search can invalidate them. */
export async function findRunoffs(
	first: NationalRace,
	country: CountryCode,
	office: string,
	date: string,
): Promise<Runoff[]> {
	const order = ++sequence
	const races = first.whole === null ? first.regions : [{ ...first.whole, key: null }]
	const expected = races.filter((race) => (race.finalists?.length ?? 0) > 1)

	if (expected.length === 0) {
		updateLinks(first.id, order)
		return []
	}

	const results = await search(country, date)
	const last = searches.get(first.id)?.links
	const saved = last?.verified && last.date === date && last.country === country ? last.matches : []
	const rows = results ?? saved
	const matches: Runoff[] = []

	for (const { key, finalists } of expected) {
		const found = rows.filter(
			(row) => row.office === office && row.key === key && sameNames(row.names, finalists ?? []),
		)
		const [match] = found

		if (!match || found.length !== 1) {
			// An outage with no links to remove leaves a pending search in effect.
			if (results !== null || last !== undefined) updateLinks(first.id, order)
			throw new CivicUnavailable(await missingRunoff(first.id, key ?? country))
		}

		matches.push(match)
	}

	if (results !== null) {
		const verified = matches.every((match) =>
			saved.some(
				(row) =>
					row.id === match.id &&
					row.key === match.key &&
					row.date === match.date &&
					sameNames(row.names, match.names),
			),
		)
		updateLinks(first.id, order, { date, country, matches, verified })
	}

	return matches
}

/** A late response cannot restore a link that a newer search removed. */
export function rememberRunoffs(id: number, matches: Runoff[]): void {
	const latest = searches.get(id)?.links

	if (latest?.matches === matches) latest.verified = true
}
