import { cacheLife } from 'next/cache'
import { isCountryCode } from '../countries'
import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import { isSpecialElection } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import { ELECTIONS } from '../elections/registry'
import type { NationalRace, Race } from '../types'
import type { CountedRace } from '../utilities/race-math'
import { isCounting } from '../utilities/race-math'
import type { RaceEntry } from '../utilities/results'
import { CivicUnavailable, fetchRace, fetchSpecialElections } from './civic'
import { raceDetails } from './race-details'
import type { Json } from './readers/fields'
import {
	CivicShapeError,
	districtCode,
	isCalendarDay,
	isElectionDay,
	list,
	raceId,
	record,
} from './readers/fields'
import type { CountryReader, RegionRead } from './readers/types'
import { checkFinalists, findRunoffs, rememberRunoffs } from './runoff-search'
import { applyCountryRunoff, applyRunoffs } from './runoffs'
import { subregionNames } from './subregion-names'

/**
 * Sets the cache life of a read from the count of its races. A count that goes
 * on, or a race that has no winner, reads again each minute. Races that are
 * fully in and called hold for hours.
 */
function countLife(races: readonly CountedRace[]): void {
	cacheLife(isCounting(races) ? 'minutes' : 'hours')
}

/** Cache the IDs separately from vote counts. A search failure must not hide results. */
export async function specialElectionIds(date: string): Promise<ReadonlySet<number>> {
	'use cache'

	const ids = new Set<number>()

	try {
		const read = await fetchSpecialElections(date)

		if (!read.ok) throw new CivicUnavailable(read.message)

		const answer = record(read.raw, 'search')
		const races = list(answer.races, 'search.races')

		if (answer.count !== races.length) throw new CivicShapeError('Incomplete search results.')

		for (const row of races) {
			const race = record(row, 'search.races[]')

			if (
				race.country === 'US' &&
				isElectionDay(race.election_date, date) &&
				isSpecialElection(race)
			)
				ids.add(raceId(race.id, 'search.races[].id'))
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

		console.warn(`Could not identify special elections on ${date}: ${error.message}`)
		cacheLife('seconds')

		return new Set<number>()
	}

	cacheLife('hours')

	return ids
}

/** A read of the cache of a race: the parsed race, or the message of a failure of civicAPI. */
type Read<T> = { ok: true; value: T } | { ok: false; message: string }

/**
 * Keeps a failure of civicAPI in the cache for one minute at most.
 *
 * @remarks
 * A prerender leaves out an entry with this short life, so a page that reads
 * the race prerenders without it and reads it on a request. Thus the build
 * does not fail while civicAPI is down, and the static shell keeps no failure.
 * A failure that throws in the cache fails the build, also when a caller
 * catches it. The warning puts each race that a build leaves out in the build
 * log. On a request, it shows at most once for each life of the failure.
 */
function failed(message: string): Read<never> {
	cacheLife('seconds')

	console.warn(message)

	return { ok: false, message }
}

/** Gives the race of a read, or throws its failure outside the cache so the caller can omit an optional read. */
async function unwrap<T>(read: Promise<Read<T>>): Promise<T> {
	const result = await read

	if (!result.ok) throw new CivicUnavailable(result.message)

	return result.value
}

/** The first round date of a registered aggregate. */
function electionDay(aggregate: number): string {
	const election = ELECTIONS.find(({ contests }) =>
		contests.some((contest) => contest.aggregate === aggregate),
	)

	if (!election) throw new Error(`Race ${aggregate} has no election in the registry.`)

	if (!isCalendarDay(election.date))
		throw new Error(`Race ${aggregate} has an invalid election date.`)

	return election.date
}

/** A race of one office. Each round has its own cache life and its own date. */
export async function nationalRace(
	id: number,
	country: CountryCode,
	electionType: string,
): Promise<NationalRace> {
	const date = electionDay(id)
	const first = await unwrap(cachedNationalRace(id, country, electionType, date))
	const matches = await findRunoffs(first, country, electionType, date)

	if (matches.length === 0) return first

	const [whole] = matches

	if (whole?.key === null) {
		const second = await unwrap(cachedNationalRace(whole.id, country, electionType, whole.date))

		if (!second.whole) throw new CivicShapeError(`Race ${whole.id} is not a national runoff.`)

		checkFinalists(whole.id, whole.names, second.whole.candidates)

		// Each state supplies the finalists for its own detail reads.
		for (const region of second.regions) {
			checkFinalists(region.raceId, whole.names, region.candidates)
		}

		const result = applyCountryRunoff(first, second)
		rememberRunoffs(id, matches)

		return result
	}

	const rounds = await raceDetails(
		matches,
		async (match) => {
			const { key, date } = match

			if (key === null) throw new CivicShapeError(`Runoff ${match.id} needs a region.`)

			const result = await unwrap(cachedRace(match.id, country, key, electionType, date, id))

			checkFinalists(match.id, match.names, result.candidates)

			return [key, { ...result, date }] as const
		},
		{},
	)

	const result = applyRunoffs(first, new Map(rounds))
	rememberRunoffs(id, matches)

	return result
}

/** One race of a region or a district, with its subregions. */
export async function race({
	raceId,
	region,
	district,
	contest,
	firstRound,
	candidates,
}: Pick<RaceEntry, 'raceId' | 'region' | 'district' | 'contest' | 'candidates'> & {
	firstRound?: { runoffDate?: string } | null
}): Promise<Race> {
	if (contest.electionType === undefined) throw new Error(`Race ${raceId} has no civicAPI office.`)

	const key = district === null ? region.key : `${region.key}-${district}`
	const first = electionDay(contest.aggregate)
	const date = firstRound ? firstRound.runoffDate : first

	if (!date || !isCalendarDay(date) || (firstRound && date <= first))
		throw new Error(`The election of ${first} needs a later runoff date.`)

	const result = await unwrap(
		cachedRace(
			raceId,
			region.country,
			key,
			contest.electionType,
			date,
			firstRound ? contest.aggregate : undefined,
		),
	)

	if (firstRound) {
		const finalists = candidates.map(({ name }) => name)
		checkFinalists(raceId, finalists, result.candidates)
	}

	return result
}

/** The code of the country of the answer of a race, such as `us`. A country that the app does not have throws. */
function readCountry(id: number, raw: unknown): CountryCode {
	const { country } = (raw ?? {}) as { country?: unknown }

	const code = typeof country === 'string' ? country.toLowerCase() : ''

	if (!isCountryCode(code)) throw new Error(`Race ${id} names no country of the app.`)

	return code
}

/** The office and day together distinguish contests and rounds in the same place. */
function checkContest(id: number, raw: unknown, expected: string, date: string): void {
	const source = record(raw, 'race')

	if (source.election_type !== expected) {
		throw new CivicShapeError(`Race ${id} must have election_type ${expected}.`)
	}

	if (!isElectionDay(source.election_date, date)) {
		throw new CivicShapeError(`Race ${id} must have election_date ${date}.`)
	}
}

/** The reader of a country. A country with only declared results has none, and throws. */
function countryReader(id: number, country: CountryCode): CountryReader {
	const { reader } = COUNTRY_SERVERS[country]

	if (reader === null) throw new Error(`Race ${id} is of ${country}, which has no reader.`)

	return reader
}

/**
 * A district must name its state. A statewide race must have no
 * district, or its state as the district.
 * Neither result can name a municipality.
 */
function isExpectedRegion(expected: string, state: string, source: Json): boolean {
	const { municipality } = source

	if (municipality !== null && municipality !== undefined) return false

	const district = districtCode(source, state)

	if (expected === state) return district === null

	return expected.startsWith(`${state}-`) && district === expected
}

/**
 * Reads one race of a region or a district from civicAPI and parses it. It sets
 * no cache life, so the cache scope that calls it sets its own.
 * Check the full code of an entry or runoff before the reader drops the district.
 */
async function readRegionRace(
	id: number,
	expected: {
		country: CountryCode
		electionType: string
		date: string
		key: string | null
		aggregateId?: number
	},
): Promise<Read<RegionRead>> {
	const read = await fetchRace(id)

	if (!read.ok) return read

	const country = readCountry(id, read.raw)
	const raw = record(read.raw, 'race')
	const { province } = raw

	// civicAPI names a state as `GA` in the US and as `BR-SP` in Brazil.
	const code = typeof province === 'string' ? province.toLowerCase() : ''
	const prefix = `${country}-`
	const key = code.startsWith(prefix) ? code.slice(prefix.length) : code

	if (country !== expected.country) {
		if (expected.aggregateId !== undefined) {
			throw new Error(`Runoff ${id} does not match the country of race ${expected.aggregateId}.`)
		}

		throw new Error(`Race ${id} does not match country ${expected.country}.`)
	}

	// Brazil's aggregate reader checks the state by race id. Its state races have no district.
	const place = expected.key ?? key

	if (!isExpectedRegion(place, key, raw)) {
		const kind = expected.aggregateId === undefined ? 'Race' : 'Runoff'

		throw new Error(`${kind} ${id} does not match region ${place}.`)
	}

	const region = findRegion(country, key)

	if (region === undefined) throw new Error(`Race ${id} names no region of its country.`)

	checkContest(id, raw, expected.electionType, expected.date)

	const race = countryReader(id, country).readRace(id, raw, region.id, subregionNames(country))

	return { ok: true, value: { region, race } }
}

/**
 * Reads a national race from civicAPI, with the race of each region that its
 * reader needs. It sets no cache life, as `readRegionRace`.
 */
async function readNational(
	id: number,
	country: CountryCode,
	electionType: string,
	date: string,
): Promise<Read<NationalRace>> {
	const read = await fetchRace(id)

	if (!read.ok) return read

	const source = readCountry(id, read.raw)

	if (source !== country)
		throw new Error(`Race ${id} names country ${source} instead of ${country}.`)

	checkContest(id, read.raw, electionType, date)

	const reader = countryReader(id, country)

	// The aggregate and two rounds of 15 s leave 9 s of the 54 s for a cache
	// fill. Fourteen workers can read all 27 states of Brazil in two rounds.
	const reads = await raceDetails(
		reader.regionRaceIds(read.raw),
		(raceId) => readRegionRace(raceId, { country, electionType, date, key: null }),
		{
			concurrency: 14,
			shouldStop: (result) => !result.ok,
		},
	)

	const races: RegionRead[] = []

	for (const each of reads) {
		if (!each.ok) return { ok: false, message: `${each.message} Race ${id} needs it for a region.` }

		races.push(each.value)
	}

	return { ok: true, value: reader.readNationalRace(id, read.raw, races) }
}

async function cachedNationalRace(
	id: number,
	country: CountryCode,
	electionType: string,
	date: string,
): Promise<Read<NationalRace>> {
	'use cache'

	const read = await readNational(id, country, electionType, date)

	if (!read.ok) return failed(read.message)

	const race = applyRunoffs(read.value, new Map())

	// A complete first round with finalists can rest while the runoff count changes.
	const counts = race.whole ? [race.whole, ...race.regions] : race.regions
	countLife(counts.map((count) => (count.finalists?.length ? { ...count, called: true } : count)))

	return { ok: true, value: race }
}

async function cachedRace(
	id: number,
	country: CountryCode,
	key: string,
	electionType: string,
	date: string,
	aggregateId?: number,
): Promise<Read<Race>> {
	'use cache'

	const read = await readRegionRace(id, { country, electionType, date, key, aggregateId })

	if (!read.ok)
		return failed(
			aggregateId ? `${read.message} Race ${aggregateId} needs it for a runoff.` : read.message,
		)

	const { race } = read.value

	countLife([race])

	return { ok: true, value: race }
}
