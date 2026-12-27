import type { Located, MapRecord, Place, Trip } from '../types'
import { countryLabel } from './country-labels'
import { atlasBounded } from './places-atlas'
import type { CountryAtlas } from './places-country-atlas'
import { WORLD_COUNTRIES } from './places-country-atlas'
import type { SettledRegions } from './places-geography'
import { boundRegions, boxHolds, groupByRegion, recordKey } from './places-geography'
import type { TripPoint } from './places-trips'
import { getTripIds, isTrip, placesByTrip, tripSpots } from './places-trips'
import type { PlaceAtlas, PlaceView, RecordRegions } from './places-view'
import {
	COUNTRY_SNAP_KM,
	STATE_NAME_KM,
	TERRITORIES,
	buildRegions,
	getCountry,
	getState,
	knownCountry,
	sharedView,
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
		fallbackKm: STATE_NAME_KM,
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
		territories: TERRITORIES,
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

/**
 * Every position that the map groups: the places, then each older trip that is
 * at its own location ({@link tripSpots}).
 */
function locatedRecords(places: readonly Place[], trips: readonly Trip[]): Located[] {
	const withPlaces = new Set(places.flatMap(getTripIds))

	return [
		...places,
		...trips.filter((trip) => !withPlaces.has(trip.id)).flatMap((trip) => tripSpots(trip)),
	]
}

/** The records of one atlas by region, with each trip in each region that holds its places. */
export type AtlasGrouping = {
	/** The records of each region, the places first. */
	byRegion: ReadonlyMap<string, readonly MapRecord[]>
	/** The inverse of `byRegion`. */
	regions: RecordRegions
	/** The points of each trip, by the id of the trip: one for each region. */
	points: ReadonlyMap<string, readonly TripPoint[]>
}

/** The points of a trip: its positions by the region that holds them, in the order of the trip. */
function tripPoints(
	spots: readonly Located[],
	regionById: ReadonlyMap<string, string>,
): TripPoint[] {
	const byRegion = new Map<string | undefined, [Located, ...Located[]]>()

	for (const spot of spots) {
		const region = regionById.get(spot.id)

		const held = byRegion.get(region)

		if (held === undefined) byRegion.set(region, [spot])
		else held.push(spot)
	}

	return [...byRegion].map(([region, held]) => ({ region, spots: held }))
}

/** Groups the places and the trips of one atlas, from the region of each position. */
function groupAtlas(
	places: readonly Place[],
	trips: readonly Trip[],
	spotsByTrip: ReadonlyMap<string, readonly Located[]>,
	regionById: ReadonlyMap<string, string>,
): AtlasGrouping {
	const byRegion = new Map<string, MapRecord[]>()

	const regions = new Map<string, string[]>()

	const points = new Map<string, TripPoint[]>()

	/** Puts one record in the regions that hold it. */
	function hold(record: MapRecord, names: string[]) {
		if (names.length > 0) regions.set(record.id, names)

		for (const name of names) {
			const list = byRegion.get(name)

			if (list === undefined) byRegion.set(name, [record])
			else list.push(record)
		}
	}

	for (const place of places) hold(place, [regionById.get(place.id) ?? []].flat())

	for (const trip of trips) {
		const held = tripPoints(spotsByTrip.get(trip.id) ?? [], regionById)

		points.set(trip.id, held)

		hold(
			trip,
			held.flatMap((point) => point.region ?? []),
		)
	}

	return { byRegion, regions, points }
}

/**
 * Where each place and each trip is, in both atlases. {@link groupRecords}
 * finds the region of each position, and a trip is in each region that holds
 * its places ({@link tripSpots}). `settled` and `countries` are as for
 * {@link groupRecords}.
 */
export function groupTravel(
	places: readonly Place[],
	trips: readonly Trip[],
	settled?: Settled,
	countries?: CountryAtlas,
) {
	const located = locatedRecords(places, trips)

	const found = groupRecords(located, settled, countries)

	const tripPlaces = placesByTrip(places, trips)

	const spotsByTrip = new Map(
		trips.map((trip) => [trip.id, tripSpots(trip, tripPlaces.get(trip.id))]),
	)

	return {
		/** Every position that the groupings read. */
		located,
		/** The state of each position, by its id. */
		stateById: found.states,
		guessed: found.guessed,
		/** The places of each trip, by the id of the trip, in the order of the trip. */
		tripPlaces,
		states: groupAtlas(places, trips, spotsByTrip, found.states),
		countries: groupAtlas(places, trips, spotsByTrip, found.countries),
		/**
		 * The view that a record opens in: the smallest one that shows each of its
		 * positions, or `null` for a trip that has none.
		 */
		getView: (record: MapRecord): PlaceView | null =>
			sharedView(
				(isTrip(record) ? (spotsByTrip.get(record.id) ?? []) : [record]).map((spot) =>
					viewFor(found, spot),
				),
			),
		/**
		 * Where a trip goes, on one line: the state of each of its places, or else
		 * the country, each one time. A trip with no places has the address of its
		 * own location, or an empty string.
		 */
		formatWhere: (trip: Trip): string => {
			const held = tripPlaces.get(trip.id)

			if (held === undefined) return trip.address ?? ''

			const names = held.flatMap(
				(place) =>
					found.states.get(place.id) ?? found.countries.get(place.id) ?? place.country ?? [],
			)

			return [...new Set(names.map(countryLabel))].join(', ')
		},
	}
}

/** The groupings of the app, as {@link groupTravel} gives them. */
export type Groupings = ReturnType<typeof groupTravel>

/**
 * The view that a record opens in, from its positions, for a record that no
 * grouping holds yet, such as one that a form just stored. `null` where it has
 * no position.
 */
export function newRecordView(
	spots: readonly Located[],
	countries?: CountryAtlas,
): PlaceView | null {
	const found = groupRecords(spots, undefined, countries)

	return sharedView(spots.map((spot) => viewFor(found, spot)))
}

/**
 * The region of each position that the page read, per atlas, in the order of
 * {@link locatedRecords}. `null` is a record that no region of the atlas holds.
 * It is also the country of a record in a state, because the state gives that
 * country ({@link knownCountry}).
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
	places: readonly Place[],
	trips: readonly Trip[],
	atlas: CountryAtlas,
): RegionSeed {
	const records = locatedRecords(places, trips)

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
	places: readonly Place[],
	trips: readonly Trip[],
	seed: RegionSeed,
): Settled {
	const records = locatedRecords(places, trips)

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
