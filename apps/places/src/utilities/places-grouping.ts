import type { Located } from '../types'
import { atlasBounded } from './places-atlas'
import type { CountryAtlas } from './places-country-atlas'
import { WORLD_COUNTRIES } from './places-country-atlas'
import type { SettledRegions } from './places-geography'
import { boundRegions, boxHolds, groupByRegion, recordKey } from './places-geography'
import type { PlaceAtlas, PlaceView } from './places-view'
import {
	COUNTRY_SNAP_KM,
	buildRegions,
	getCountry,
	getState,
	knownCountry,
	viewFor,
} from './places-view'

/** The answers of an earlier grouping, per atlas. */
type Settled = Readonly<Record<PlaceAtlas, SettledRegions>> & {
	/** The key of each record that the map of its country does not show. */
	offMap: ReadonlySet<string>
}

/**
 * Which region holds each record, against the geometry the map draws, in both
 * atlases, and each grouping inverted.
 *
 * The states grouping answers the opening question (a collection the states
 * atlas accounts for whole is a collection inside the United States), and it is
 * the grouping the app uses whenever the view draws states. Its inverse is what
 * the countries grouping trusts ahead of its own geometry, what the open
 * panel's trail names a group by, and what the index reads to say where a row
 * is. The inverses together give the view that a record opens in (`viewFor`).
 *
 * Each grouping reads the unfiltered records on purpose: the regions a reader
 * can drill are the regions that hold records, not the regions holding records
 * the bar currently admits. Otherwise a drill would open and close as they
 * narrowed it.
 *
 * The countries grouping takes what the states already settled as its `known`:
 * see {@link knownCountry} for why the world outline defers to the finer
 * atlas, and what it saves. The geometry of each atlas is a function, so a
 * grouping measures the atlas only for a record that nothing settles.
 *
 * `offMap` holds the records that the map of their country does not show, such
 * as a place on Madeira, which `viewFor` opens in the world. `guessed` tells
 * that a record got its country from {@link WORLD_COUNTRIES}, where Singapore is
 * a part of Malaysia. The caller then loads the fine atlas and groups again.
 *
 * @param settled - The answers of the server for the records that the page read
 * ({@link readRegionSeed}).
 * @param countries - The geometry that finds the country of a record.
 */
export function groupRecords<T extends Located>(
	records: readonly T[],
	settled?: Settled,
	countries: CountryAtlas = WORLD_COUNTRIES,
) {
	const byState = groupByRegion(() => atlasBounded('states'), records, getState, {
		settled: settled?.states,
	})

	const states = buildRegions(byState)

	let measured = false

	const bounded = () => {
		measured = true

		return countries.bounded()
	}

	const byCountry = groupByRegion(bounded, records, getCountry, {
		known: knownCountry(states),
		snapKm: COUNTRY_SNAP_KM,
		settled: settled?.countries,
	})

	const offMap = new Set<string>()

	for (const [country, held] of byCountry) {
		const outside = outsideMap(countries, country)

		for (const record of held) {
			if (states.has(record.id)) continue

			const key = recordKey(record, getCountry)

			const off = settled?.countries.has(key) ? settled.offMap.has(key) : outside(record)

			if (off) offMap.add(record.id)
		}
	}

	return {
		byState,
		states,
		byCountry,
		countries: buildRegions(byCountry),
		offMap: offMap as ReadonlySet<string>,
		guessed: measured && countries === WORLD_COUNTRIES,
	}
}

/**
 * Whether the map of `country` leaves a record out. It measures the map on the
 * first record that asks.
 */
function outsideMap(countries: CountryAtlas, country: string): (record: Located) => boolean {
	let bounded: ReturnType<typeof boundRegions> | undefined

	return (record) => {
		bounded ??= boundRegions(countries.map(country))

		return !boxHolds(bounded, country, record)
	}
}

/** The groupings of a list of records, as {@link groupRecords} gives them. */
export type Groupings<T extends Located> = ReturnType<typeof groupRecords<T>>

/**
 * The view that a record opens in (`viewFor`), for a record that no grouping
 * holds yet, such as one that a form just stored.
 */
export function newRecordView(record: Located, countries?: CountryAtlas): PlaceView {
	return viewFor(groupRecords([record], undefined, countries), record)
}

/**
 * The region of each record that the page read, per atlas: the places in their
 * order, then the trips in theirs. `null` is a record that no region of the atlas holds. It is also the
 * country of a record in a state, because the state gives that country
 * ({@link knownCountry}).
 */
export type RegionSeed = Readonly<Record<PlaceAtlas, readonly (string | null)[]>> & {
	/** The position in that order of each record that the map of its country does not show. */
	offMap: readonly number[]
}

/**
 * Groups the places and the trips on the server, for the page to send with them.
 *
 * To group, the app measures each state and tests each position against the
 * outlines. In the browser, that work held up the hydration. The seed is names
 * alone, so it adds little to the page, and the browser reads it back with
 * {@link readRegionSeed}.
 *
 * @param atlas - The fine atlas, which the server has and the browser loads only
 * when it needs it. The seed thus has the correct country of each record on the
 * first render.
 */
export function regionSeed(
	places: readonly Located[],
	trips: readonly Located[],
	atlas?: CountryAtlas,
): RegionSeed {
	const records = [...places, ...trips]

	const { states, countries, offMap } = groupRecords(records, undefined, atlas)

	return {
		states: records.map((record) => states.get(record.id) ?? null),
		countries: records.map((record) =>
			states.has(record.id) ? null : (countries.get(record.id) ?? null),
		),
		offMap: records.flatMap((record, index) => (offMap.has(record.id) ? [index] : [])),
	}
}

/**
 * Reads a {@link RegionSeed} back as settled answers. `places` and `trips` must
 * be the lists that the seed was made from.
 */
export function readRegionSeed(
	places: readonly Located[],
	trips: readonly Located[],
	seed: RegionSeed,
): Settled {
	const records = [...places, ...trips]

	const states = new Map<string, string | null>()

	const countries = new Map<string, string | null>()

	const offMap = new Set<string>()

	for (const [index, record] of records.entries()) {
		const state = seed.states[index] ?? null

		states.set(recordKey(record, getState), state)

		// The country of a record in a state comes from the state, so the seed gives
		// no answer for its position.
		if (state === null) {
			countries.set(recordKey(record, getCountry), seed.countries[index] ?? null)
		}
	}

	for (const index of seed.offMap) {
		const record = records[index]

		if (record !== undefined) offMap.add(recordKey(record, getCountry))
	}

	return { states, countries, offMap }
}
