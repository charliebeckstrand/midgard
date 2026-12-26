import { cacheLife } from 'next/cache'
import { findRegion } from '../elections/regions'
import type { NationalRace, Race } from '../types'
import type { CountedRace } from '../utilities/race-math'
import { isCounting } from '../utilities/race-math'
import { fetchRace } from './civic'
import { countryReader } from './readers'
import type { RegionRead } from './readers/types'
import { applyRunoffs } from './runoffs'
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

/** Gives the race of a read, or throws its failure, which the error boundary of the page shows. */
async function unwrap<T>(read: Promise<Read<T>>): Promise<T> {
	const result = await read

	if (!result.ok) throw new Error(result.message)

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
 * @param runoffs - The race of the runoff of each region that has one, by the
 * key of the region. The region takes its result from the runoff.
 */
export function nationalRace(
	id: number,
	runoffs: Readonly<Record<string, number>> = {},
): Promise<NationalRace> {
	return unwrap(cachedNationalRace(id, runoffs))
}

/** One race of a region or a district, with its subregions. */
export function race(id: number): Promise<Race> {
	return unwrap(cachedRace(id))
}

/** The code of the country of an answer, such as `us`. */
function readCountry(raw: unknown): string {
	const { country } = (raw ?? {}) as { country?: unknown }

	return String(country).toLowerCase()
}

/**
 * Reads one race of a region or a district from civicAPI and parses it. It sets
 * no cache life, so the cache scope that calls it sets its own.
 */
async function readRegionRace(id: number): Promise<Read<RegionRead>> {
	const read = await fetchRace(id)

	if (!read.ok) return read

	const raw = read.raw

	const country = readCountry(raw)

	const { province } = (raw ?? {}) as { province?: unknown }

	// civicAPI names a state as `GA` in the US and as `BR-SP` in Brazil.
	const key = String(province).toLowerCase().split('-').at(-1) ?? ''

	const region = findRegion(country, key)

	if (region === undefined) throw new Error(`Race ${id} names no region of its country.`)

	const race = countryReader(country).readRace(id, raw, region.id, subregionNames(country))

	return { ok: true, value: { region, race } }
}

async function cachedNationalRace(
	id: number,
	runoffs: Readonly<Record<string, number>>,
): Promise<Read<NationalRace>> {
	'use cache'

	// Each race comes from civicAPI, not from the cache of the race, whose
	// entry can be old already. This entry would then serve it after its time.
	const [read, ...rounds] = await Promise.all([
		fetchRace(id),
		...Object.entries(runoffs).map(async ([key, raceId]) => ({
			key,
			read: await readRegionRace(raceId),
		})),
	])

	if (!read.ok) return failed(read.message)

	const held = new Map<string, Race>()

	for (const round of rounds) {
		if (!round.read.ok) return failed(`${round.read.message} Race ${id} needs it for a runoff.`)

		held.set(round.key, round.read.value.race)
	}

	const reader = countryReader(readCountry(read.raw))

	const reads = await Promise.all(reader.regionRaceIds(read.raw).map(readRegionRace))

	const races: RegionRead[] = []

	for (const each of reads) {
		if (!each.ok) return failed(`${each.message} Race ${id} needs it for a region.`)

		races.push(each.value)
	}

	const race = applyRunoffs(reader.readNationalRace(id, read.raw, races), held)

	countLife(race.regions)

	return { ok: true, value: race }
}

async function cachedRace(id: number): Promise<Read<Race>> {
	'use cache'

	const read = await readRegionRace(id)

	if (!read.ok) return failed(read.message)

	const { race } = read.value

	countLife([race])

	return { ok: true, value: race }
}
