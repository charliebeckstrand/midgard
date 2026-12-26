import type { Located } from '../types'
import { atlasBounded } from './places-atlas'
import type { SettledRegions } from './places-geography'
import { groupByRegion, recordKey } from './places-geography'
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
type Settled = Readonly<Record<PlaceAtlas, SettledRegions>>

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
 * see {@link knownCountry} for why the coarse world outline defers to the finer
 * atlas, and what it saves. The geometry of each atlas is a function, so a
 * grouping measures the atlas only for a record that nothing settles.
 *
 * @param settled - The answers of the server for the records that the page read
 * ({@link readRegionSeed}).
 */
export function groupRecords<T extends Located>(records: readonly T[], settled?: Settled) {
	const byState = groupByRegion(() => atlasBounded('states'), records, getState, {
		settled: settled?.states,
	})

	const states = buildRegions(byState)

	const byCountry = groupByRegion(() => atlasBounded('countries'), records, getCountry, {
		known: knownCountry(states),
		snapKm: COUNTRY_SNAP_KM,
		settled: settled?.countries,
	})

	return { byState, states, byCountry, countries: buildRegions(byCountry) }
}

/** The groupings of a list of records, as {@link groupRecords} gives them. */
export type Groupings<T extends Located> = ReturnType<typeof groupRecords<T>>

/**
 * The view that a record opens in (`viewFor`), for a record that no grouping
 * holds yet, such as one that a form just stored.
 */
export function newRecordView(record: Located): PlaceView {
	return viewFor(groupRecords([record]), record, () => atlasBounded('countries'))
}

/**
 * The region of each record that the page read, per atlas: the places in their
 * order, then the trips in theirs. `null` is a record that no region of the atlas holds. It is also the
 * country of a record in a state, because the state gives that country
 * ({@link knownCountry}).
 */
export type RegionSeed = Readonly<Record<PlaceAtlas, readonly (string | null)[]>>

/**
 * Groups the places and the trips on the server, for the page to send with them.
 *
 * To group, the app measures each state and tests each position against the
 * outlines. In the browser, that work held up the hydration. The seed is names
 * alone, so it adds little to the page, and the browser reads it back with
 * {@link readRegionSeed}.
 */
export function regionSeed(places: readonly Located[], trips: readonly Located[]): RegionSeed {
	const records = [...places, ...trips]

	const { states, countries } = groupRecords(records)

	return {
		states: records.map((record) => states.get(record.id) ?? null),
		countries: records.map((record) =>
			states.has(record.id) ? null : (countries.get(record.id) ?? null),
		),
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
	const states = new Map<string, string | null>()

	const countries = new Map<string, string | null>()

	for (const [index, record] of [...places, ...trips].entries()) {
		const state = seed.states[index] ?? null

		states.set(recordKey(record, getState), state)

		// The country of a record in a state comes from the state, so the seed gives
		// no answer for its position.
		if (state === null) {
			countries.set(recordKey(record, getCountry), seed.countries[index] ?? null)
		}
	}

	return { states, countries }
}
