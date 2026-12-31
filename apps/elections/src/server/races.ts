import { cacheLife } from 'next/cache'
import { isCountryCode } from '../countries'
import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import { findRegion } from '../elections/regions'
import type { NationalRace, Race } from '../types'
import type { CountedRace } from '../utilities/race-math'
import { countedRaces, isCounting } from '../utilities/race-math'
import type { RaceEntry } from '../utilities/results'
import { CivicUnavailable, fetchRace } from './civic'
import { raceDetails } from './race-details'
import { CivicShapeError, record } from './readers/fields'
import type { CountryReader, RegionRead } from './readers/types'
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

/**
 * A national race, such as every Senate race and the seats of each party.
 *
 * @remarks
 * The cache keeps the parsed race, not the answer, which is large for the
 * House. Each refresh reads the cache, so a hundred readers cost one upstream
 * read a minute, one more for each runoff, and one for each race that the reader
 * of the country needs (`regionRaceIds`).
 *
 * @param id - The id of the national race.
 * @param country - The country of the election in the registry.
 * @param electionType - The office name that civicAPI uses for this contest.
 * @param runoffs - The race of the runoff of each region that has one, by the
 * key of the region. The region takes its result from the runoff.
 * @param runoff - The runoff of a race for the whole country.
 */
export function nationalRace(
	id: number,
	country: CountryCode,
	electionType: string,
	runoffs: Readonly<Record<string, number>> = {},
	runoff: number | null = null,
): Promise<NationalRace> {
	return unwrap(cachedNationalRace(id, country, electionType, runoffs, runoff))
}

/** One race of a region or a district, with its subregions. */
export async function race({
	raceId,
	region,
	district,
	contest,
}: Pick<RaceEntry, 'raceId' | 'region' | 'district' | 'contest'>): Promise<Race> {
	if (contest.electionType === undefined) throw new Error(`Race ${raceId} has no civicAPI office.`)

	const key = district === null ? region.key : `${region.key}-${district}`

	return unwrap(cachedRace(raceId, region.country, key, contest.electionType))
}

/** The code of the country of the answer of a race, such as `us`. A country that the app does not have throws. */
function readCountry(id: number, raw: unknown): CountryCode {
	const { country } = (raw ?? {}) as { country?: unknown }

	const code = typeof country === 'string' ? country.toLowerCase() : ''

	if (!isCountryCode(code)) throw new Error(`Race ${id} names no country of the app.`)

	return code
}

/** The same place can hold races for more than one office. */
function checkOffice(id: number, raw: unknown, expected: string): void {
	if (record(raw, 'race').election_type !== expected) {
		throw new CivicShapeError(`Race ${id} must have election_type ${expected}.`)
	}
}

/** The reader of a country. A country with only declared results has none, and throws. */
function countryReader(id: number, country: CountryCode): CountryReader {
	const { reader } = COUNTRY_SERVERS[country]

	if (reader === null) throw new Error(`Race ${id} is of ${country}, which has no reader.`)

	return reader
}

/** A district must name its state too. A statewide race must have no district. */
function isExpectedRegion(expected: string, state: string, district: unknown): boolean {
	if (expected === state) return district === null || district === undefined

	return (
		expected.startsWith(`${state}-`) &&
		typeof district === 'string' &&
		district.toLowerCase() === expected
	)
}

/**
 * Reads one race of a region or a district from civicAPI and parses it. It sets
 * no cache life, so the cache scope that calls it sets its own.
 * Check the full code of an entry or runoff before the reader drops the district.
 */
async function readRegionRace(
	id: number,
	expected: { country: CountryCode; electionType: string; key: string | null; runoffOf?: number },
): Promise<Read<RegionRead>> {
	const read = await fetchRace(id)

	if (!read.ok) return read

	const raw = read.raw

	const country = readCountry(id, raw)

	const { province, district } = raw as { province?: unknown; district?: unknown }

	// civicAPI names a state as `GA` in the US and as `BR-SP` in Brazil.
	const code = typeof province === 'string' ? province.toLowerCase() : ''
	const prefix = `${country}-`
	const key = code.startsWith(prefix) ? code.slice(prefix.length) : code

	if (country !== expected.country) {
		if (expected.runoffOf !== undefined) {
			throw new Error(`Runoff ${id} does not match the country of race ${expected.runoffOf}.`)
		}

		throw new Error(`Race ${id} does not match country ${expected.country}.`)
	}

	// Brazil's aggregate reader checks the state by race id. Its state races have no district.
	const place = expected.key ?? key

	if (!isExpectedRegion(place, key, district)) {
		const kind = expected.runoffOf === undefined ? 'Race' : 'Runoff'

		throw new Error(`${kind} ${id} does not match region ${place}.`)
	}

	const region = findRegion(country, key)

	if (region === undefined) throw new Error(`Race ${id} names no region of its country.`)

	checkOffice(id, raw, expected.electionType)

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
): Promise<Read<NationalRace>> {
	const read = await fetchRace(id)

	if (!read.ok) return read

	const source = readCountry(id, read.raw)

	if (source !== country)
		throw new Error(`Race ${id} names country ${source} instead of ${country}.`)

	checkOffice(id, read.raw, electionType)

	const reader = countryReader(id, country)

	// The aggregate and two rounds of 15 s leave 9 s of the 54 s for a cache
	// fill. Fourteen workers can read all 27 states of Brazil in two rounds.
	const reads = await raceDetails(
		reader.regionRaceIds(read.raw),
		(raceId) => readRegionRace(raceId, { country, electionType, key: null }),
		{
			concurrency: 14,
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
	runoffs: Readonly<Record<string, number>>,
	runoff: number | null,
): Promise<Read<NationalRace>> {
	'use cache'

	// Each race comes from civicAPI, not from the cache of the race, whose
	// entry can be old already. This entry would then serve it after its time.
	const [read, second, ...rounds] = await Promise.all([
		readNational(id, country, electionType),
		runoff === null ? null : readNational(runoff, country, electionType),
		...Object.entries(runoffs).map(async ([key, raceId]) => ({
			key,
			read: await readRegionRace(raceId, { country, electionType, key, runoffOf: id }),
		})),
	])

	if (!read.ok) return failed(read.message)

	if (second?.ok === false) return failed(`${second.message} Race ${id} needs it for its runoff.`)

	const held = new Map<string, Race>()

	for (const round of rounds) {
		if (!round.read.ok) return failed(`${round.read.message} Race ${id} needs it for a runoff.`)

		held.set(round.key, round.read.value.race)
	}

	const national = second === null ? read.value : applyCountryRunoff(read.value, second.value)

	const race = applyRunoffs(national, held)

	countLife(countedRaces([{ national: race, entries: race.regions }]))

	return { ok: true, value: race }
}

async function cachedRace(
	id: number,
	country: CountryCode,
	key: string,
	electionType: string,
): Promise<Read<Race>> {
	'use cache'

	const read = await readRegionRace(id, { country, electionType, key })

	if (!read.ok) return failed(read.message)

	const { race } = read.value

	countLife([race])

	return { ok: true, value: race }
}
