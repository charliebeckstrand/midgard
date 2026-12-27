import type { GeoProjection } from 'd3-geo'
import { geoBounds, geoCentroid, geoContains, geoMercator } from 'd3-geo'
import { feature } from 'topojson-client'
import type { MapFeature, MapFeatureCollection, MapPolygons, MapTopology } from 'ui/modules/map'
import type { Located } from '../types'

/**
 * A region and the box that holds it: `[[west, south], [east, north]]`.
 *
 * A region is whatever the drawn atlas divides into: a state of the United
 * States, or a country of the world. Nothing below reads the grain, so one set
 * of functions serves both atlases.
 */
export type BoundedRegion = {
	name: string
	feature: MapFeature
	bounds: [[number, number], [number, number]]
}

/**
 * Whether a position falls inside a region's box, which is the cheap half of the
 * question.
 *
 * A box that crosses the antimeridian comes back wrapped (`geoBounds` reports
 * Alaska as west 172.46, east -129.98), so the longitude test has to read the
 * two sides as an outside rather than an inside. Compared as a plain range it
 * rejected every point in the region, and Alaska fell through to the geocoder's
 * own name for want of a box test that could hold it.
 */
function withinBounds(
	bounds: BoundedRegion['bounds'],
	[lon, lat]: [number, number],
	latPad = 0,
	lonPad = latPad,
): boolean {
	const [[west, south], [east, north]] = bounds

	const end = west <= east ? east : east + 360

	// The pad can cross the antimeridian where the box does not, so each turn of
	// the longitude counts.
	const withinLon = [lon - 360, lon, lon + 360].some(
		(turn) => turn >= west - lonPad && turn <= end + lonPad,
	)

	return withinLon && lat >= south - latPad && lat <= north + latPad
}

/**
 * How far past the box of a region its map still shows a record, as a share of
 * the box on each axis. The map has a margin of 9 pixels around the box
 * (`MAP_FIT_INSET` of ui), which is this share of a box of 900 pixels.
 */
const FRAME_MARGIN = 0.01

/**
 * Whether a map cut to the region `name` shows a record: the box of the region
 * holds it, or the margin of the frame does ({@link FRAME_MARGIN}). A pier or a
 * cape can be a little outside the outline that the atlas draws.
 */
export function boxHolds(
	regions: readonly BoundedRegion[],
	name: string,
	{ longitude, latitude }: Located,
): boolean {
	const region = regions.find((entry) => entry.name === name)

	if (region === undefined) return false

	const [[west, south], [east, north]] = region.bounds

	return withinBounds(
		region.bounds,
		[longitude, latitude],
		(north - south) * FRAME_MARGIN,
		((east - west + 360) % 360) * FRAME_MARGIN,
	)
}

/** Kilometers along a degree of latitude, which is the scale the local frame below measures in. */
const KM_PER_DEGREE = 111.195

/** Degrees of latitude in a kilometer, for padding a box by a distance. A degree of longitude is shorter away from the equator, so a kilometer spans more of them: see {@link boxPads}. */
const DEGREES_PER_KM = 1 / KM_PER_DEGREE

/** The latitude, in degrees, that the longitude pad of a box is measured at, at most. Near a pole the cosine goes to 0, and the pad would go round the world. */
const MAX_PAD_LATITUDE = 85

/**
 * How far to pad a box to reach `km` past it at a latitude, as degrees of
 * latitude and degrees of longitude.
 *
 * At latitude φ a kilometer spans 1 / cos φ more degrees of longitude than of
 * latitude. Padded by the degrees of latitude alone, a box at 60°N reached only
 * half of `km` to the east and the west.
 */
function boxPads(latitude: number, km: number): [latPad: number, lonPad: number] {
	const latPad = km * DEGREES_PER_KM

	const at = Math.min(Math.abs(latitude), MAX_PAD_LATITUDE) * (Math.PI / 180)

	return [latPad, latPad / Math.cos(at)]
}

/** A longitude difference read the short way round, so a pair either side of the antimeridian is two degrees apart rather than 358. */
function longitudeDelta(from: number, to: number): number {
	return ((to - from + 540) % 360) - 180
}

/**
 * How far a position lies from one edge of a ring, in kilometers.
 *
 * Measured on a plane tangent at the position, with longitude scaled by its
 * cosine. The tolerances this serves are tens of kilometers, where that frame
 * and the sphere agree to well under a percent, and unlike a distance to the
 * ring's vertices, it holds however far apart a generalized atlas spaces them.
 * A coastline drawn at 110m runs hundreds of kilometers between vertices, so a
 * harbor off the middle of one edge reads as far from both of its ends and no
 * distance from the edge itself.
 */
function edgeKm(
	at: [number, number],
	[fromLon, fromLat]: [number, number],
	[toLon, toLat]: [number, number],
): number {
	const scale = Math.cos((at[1] * Math.PI) / 180)

	const ax = longitudeDelta(at[0], fromLon) * scale

	const ay = fromLat - at[1]

	const bx = longitudeDelta(at[0], toLon) * scale

	const by = toLat - at[1]

	const runX = bx - ax

	const runY = by - ay

	const length = runX * runX + runY * runY

	// Where along the edge the nearest point falls, clamped to its two ends so a
	// position beside an edge measures to the edge and one past its end measures
	// to that end.
	const along = length === 0 ? 0 : Math.min(1, Math.max(0, -(ax * runX + ay * runY) / length))

	return Math.hypot(ax + along * runX, ay + along * runY) * KM_PER_DEGREE
}

/**
 * The distance in kilometers from a position to the nearest edge of one ring.
 * A ring with no edge is infinitely far.
 */
function ringKm(at: [number, number], ring: readonly [number, number][]): number {
	let shortest = Number.POSITIVE_INFINITY

	for (let step = 1; step < ring.length; step++) {
		const from = ring[step - 1]

		const to = ring[step]

		if (from === undefined || to === undefined) continue

		const km = edgeKm(at, from, to)

		if (km < shortest) shortest = km
	}

	return shortest
}

/** Every ring of an area geometry. Anything else has none. */
function rings(geometry: NonNullable<MapFeature['geometry']>): [number, number][][] {
	if (geometry.type === 'Polygon') return geometry.coordinates as [number, number][][]

	if (geometry.type === 'MultiPolygon') {
		return geometry.coordinates.flat() as [number, number][][]
	}

	return []
}

/**
 * The drawn region nearest a position, where one lies within `withinKm`.
 *
 * It exists because an atlas is a drawing and not a survey. `world-atlas` at
 * 110m generalizes a coastline into a line that runs inland of the harbors,
 * piers and beach towns a travel log is full of, so `geoContains` answers `false`
 * for a place plainly inside the country: Newport, Oregon sits 3.1 km outside
 * the United States as that atlas draws it.
 *
 * Distance is measured to the region's edges, not to its vertices. See
 * {@link edgeKm} for why that matters on an atlas this coarse.
 *
 * It is the caller's tolerance because it belongs to the atlas, not to this
 * function. The coarser the drawing the more slack a rescue needs, and the more
 * a wrong answer costs: whatever sits outside every region of a world atlas is
 * water, where the nearest coast is the right answer, while outside every region
 * of a states atlas lie Canada and Mexico, where it is not.
 *
 * Only positions no region contains reach here, so the edge walk is paid for the
 * rare miss. The box test comes first and rejects most regions outright: a point
 * off Oregon measures against the United States alone.
 */
export function nearestRegion(
	bounded: readonly BoundedRegion[],
	at: [number, number],
	withinKm: number,
): string | null {
	const pads = boxPads(at[1], withinKm)

	let nearest: string | null = null

	let shortest = Number.POSITIVE_INFINITY

	for (const region of bounded) {
		if (region.feature.geometry === null) continue

		if (!withinBounds(region.bounds, at, ...pads)) continue

		for (const ring of rings(region.feature.geometry)) {
			const km = ringKm(at, ring)

			if (km < shortest) {
				shortest = km

				nearest = region.name
			}
		}
	}

	return shortest <= withinKm ? nearest : null
}

/** How a region names itself in a us-atlas or world-atlas topology. */
export function regionName(shape: MapFeature): string {
	return String(shape.properties?.name ?? shape.id)
}

/**
 * The object `key` of a topology, or its first object where the atlas names it
 * something else.
 */
function topologyObject(topology: MapTopology, key: string): object | undefined {
	return topology.objects[key] ?? Object.values(topology.objects)[0]
}

/**
 * The region names of one object of a TopoJSON topology, in the order of the
 * atlas, with no decode.
 *
 * Each name is the name that {@link regionName} reads off the decoded region,
 * because the decode copies the `properties` and the `id` of each geometry.
 */
export function topologyNames(topology: MapTopology, key: string): string[] {
	const object = topologyObject(topology, key) as
		| { geometries?: { id?: unknown; properties?: { name?: unknown } | null }[] }
		| undefined

	return (object?.geometries ?? []).map((shape) => String(shape.properties?.name ?? shape.id))
}

/**
 * Decodes one object's regions out of a TopoJSON topology.
 *
 * `key` names the object to draw (`states` for us-atlas, `countries` for
 * world-atlas), and the first object stands in where the atlas names it
 * something else.
 *
 * Decoded here rather than handed to the map whole, because the drill reads one
 * region out of the set and a topology has no single region to read.
 */
export function decodeRegions(topology: MapTopology, key: string): MapFeatureCollection | null {
	const object = topologyObject(topology, key)

	if (object === undefined) return null

	// `topojson-client` types its own topology shape; the module's structural
	// `MapTopology` satisfies it at runtime and the two are not assignable.
	return feature(
		topology as Parameters<typeof feature>[0],
		object as Parameters<typeof feature>[1],
	) as unknown as MapFeatureCollection
}

/**
 * A projection centered on what it is about to draw.
 *
 * Mercator centers on the prime meridian, so a subject far from it is fitted
 * across a span it does not occupy. Alaska is the case that shows it: the
 * Aleutians cross the antimeridian, so its bounds read as most of the globe and
 * the state fits to a fraction of the frame. Rotating the projection to the
 * subject's own centroid puts it on the meridian, which un-wraps Alaska and
 * takes the shear off every other region as a bonus.
 *
 * `null` for nothing to center on, which the caller reads as the plain named
 * projection.
 */
export function centeredProjection(geography: MapFeatureCollection | null): GeoProjection | null {
	if (geography === null || geography.features.length === 0) return null

	const [longitude] = geoCentroid(geography as Parameters<typeof geoCentroid>[0])

	if (!Number.isFinite(longitude)) return null

	return geoMercator().rotate([-longitude, 0])
}

/**
 * One region's own geometry, as a collection of one, for the map to draw alone.
 * An unknown name draws the whole atlas back, which is where a drill that cannot
 * resolve its region belongs.
 */
export function regionFrame(
	regions: MapFeatureCollection,
	name: string | null,
): MapFeatureCollection {
	if (name === null) return regions

	return namedRegion(regions, name) ?? regions
}

/** The region `name` alone, as a collection of one, or `null` where the atlas does not have it. */
export function namedRegion(
	regions: MapFeatureCollection,
	name: string,
): MapFeatureCollection | null {
	const held = regions.features.find((region) => regionName(region) === name)

	return held === undefined ? null : { type: 'FeatureCollection', features: [held] }
}

/**
 * The regions with only the parts that come within `withinKm` of the box. A part
 * is one polygon of a region, such as an island, and it stays or goes whole.
 */
export function nearParts(
	regions: MapFeatureCollection,
	bounds: BoundedRegion['bounds'],
	withinKm: number,
): MapFeatureCollection {
	const near = (part: MapPolygons[number]) =>
		part[0]?.some((at) => withinBounds(bounds, [at[0], at[1]], ...boxPads(at[1], withinKm))) ??
		false

	return {
		type: 'FeatureCollection',
		features: regions.features.map((region) =>
			region.geometry?.type === 'MultiPolygon'
				? {
						...region,
						geometry: {
							...region.geometry,
							coordinates: (region.geometry.coordinates as MapPolygons).filter(near),
						},
					}
				: region,
		),
	}
}

/**
 * How far a geography reaches, in kilometers: the longer side of the box that
 * holds it. The width is measured at the middle latitude of the box. The box of
 * a region across the antimeridian has its west side east of its east side, so
 * the width goes the short way round.
 */
export function geographyKm(geography: MapFeatureCollection): number {
	const [[west, south], [east, north]] = geoBounds(geography as Parameters<typeof geoBounds>[0])

	const width = ((east - west + 360) % 360) * Math.cos((((south + north) / 2) * Math.PI) / 180)

	return Math.max(width, north - south) * KM_PER_DEGREE
}

/**
 * Each region beside the box that holds it.
 *
 * Split from the grouping because it depends on the atlas alone, and an atlas
 * never changes for the life of the tab. Over the 56 states and their 14,456
 * coordinate pairs it is most of a grouping pass at any realistic number of
 * places, so it is resolved once and handed in rather than
 * rebuilt every time a place is added.
 */
export function boundRegions(regions: MapFeatureCollection | null): BoundedRegion[] {
	if (regions === null) return []

	return regions.features.flatMap((region) =>
		region.geometry === null
			? []
			: [{ name: regionName(region), feature: region, bounds: geoBounds(region.geometry) }],
	)
}

/** The answers {@link groupByRegion} takes beyond the geometry and the name. */
export type GroupOptions = {
	/** An answer settled off a finer atlas, trusted ahead of the drawn geometry. */
	known?: (place: Located) => string | undefined
	/**
	 * How far a position can sit outside every region and still be rescued by the
	 * nearest one, in kilometers. Omit for no rescue, which is what an atlas fine
	 * enough to contain its own coastline wants. See {@link nearestRegion}.
	 */
	snapKm?: number
	/**
	 * How far from the outline of the region that `fallback` names a position can
	 * be and still take that region ahead of the geometry, in kilometers. Omit it
	 * for a name that never beats the geometry.
	 */
	borderKm?: number
	/**
	 * The regions that keep each position that the geometry or the snap gives
	 * them, whatever region `fallback` names within `borderKm`.
	 */
	apart?: ReadonlySet<string>
	/**
	 * How far from the outline of the region that `fallback` names a position can
	 * be and take that region last, in kilometers. Omit it for no limit.
	 */
	fallbackKm?: number
	/**
	 * Answers that an earlier pass over the same atlas gave, by {@link recordKey}.
	 * A record that it holds reads its region here and not off the geometry.
	 */
	settled?: SettledRegions
}

/** The region of each settled record, by {@link recordKey}. `null` is a record that no region holds. */
export type SettledRegions = ReadonlyMap<string, string | null>

/**
 * A key of all that {@link groupByRegion} reads from a record: its position and
 * its `fallback` name. A record that moves thus gets a new key, and its settled
 * answer does not apply to it.
 */
export function recordKey(
	record: Located,
	fallback: (record: Located) => string | undefined,
): string {
	return `${record.longitude},${record.latitude},${fallback(record) ?? ''}`
}

/**
 * Which region holds each place, keyed by the region's own name.
 *
 * Five answers, in the order they are trusted.
 *
 * `known` is settled before this pass ran and beats the geometry, because it was
 * read off a finer atlas than the one drawn here: a place a 10m atlas put in a
 * state is in that country whatever a 110m outline of it says. It is also the
 * cheap answer: a place it names pays no bounds test and no ring walk at all.
 * Measured over 200 places inside the United States, it takes nearly all of the
 * `geoContains` work out of grouping them against the world.
 *
 * The name that `fallback` gives answers next, but only for a position within
 * `borderKm` of the outline of that region. An atlas draws a border as a line of
 * a few points, so a city on it can fall on the wrong side: the 50m world puts
 * Windsor, Ontario, in the United States. Farther from the border, the geometry
 * is the better answer, because a geocoder can name the country that a territory
 * belongs to. A territory on the border of that country is in `apart`, and the
 * name does not take a position from it.
 *
 * The drawn geometry answers after it, so the map and the drill agree about where a
 * point is: a place is in the region whose shape contains it, and that is the
 * same shape the drill opens.
 *
 * `snapKm` then rescues what the drawing missed rather than what the geocoder
 * knows. See {@link nearestRegion}, and note that the tolerance belongs to the
 * atlas: a states atlas must not be given one, because outside its regions lies
 * Mexico and a border city snaps across it.
 *
 * `fallback` answers last, and it is the caller's because the field that answers
 * depends on the atlas. It is checked against the drawn regions, so a name the
 * atlas does not carry resolves to nothing rather than to a region that is not
 * on the map. `fallbackKm` limits it to a position near that region, because two
 * atlases can share a name: Florida is also a department of Uruguay. `known` and
 * the snap are not checked that way: one is a name this app chose and the other
 * is a name the atlas itself gave.
 *
 * A place that none of the five answers (mid-ocean, or off the atlas) belongs
 * to no region and opens no drill. It still draws on the map, because a dot is a
 * position and not a membership.
 *
 * Each region's box is tested before its outline, so a place only pays the
 * polygon pass for the handful of regions whose box it falls in. `geoContains`
 * walks every ring of the region it is asked about (the states atlas is 14,456
 * coordinate pairs), and a place outside every region paid all of it before
 * reaching the fallback. Measured over 200 places, the boxes take nearly all of
 * that work out of the same grouping. The boxes come from {@link boundRegions}.
 *
 * `regions` can be a function that gives the boxes. The grouping then calls it
 * on the first place that neither `known` nor `settled` answers, and never where
 * they answer each place. A collection inside the United States thus groups by
 * country with no decode of the world.
 *
 * `settled` holds answers of an earlier pass, and it comes after `known`. It
 * holds the last four answers in one, because {@link recordKey} covers all
 * that they read.
 */
export function groupByRegion<T extends Located>(
	regions: readonly BoundedRegion[] | (() => readonly BoundedRegion[]),
	places: readonly T[],
	fallback: (place: Located) => string | undefined,
	{ known, snapKm, borderKm, apart, fallbackKm, settled }: GroupOptions = {},
): Map<string, T[]> {
	const grouped = new Map<string, T[]>()

	let bounded: readonly BoundedRegion[] | undefined

	let drawn: Set<string> | undefined

	/** The geometry, read on the first place that neither `known` nor `settled` answers. */
	function geometry(): readonly BoundedRegion[] {
		bounded ??= typeof regions === 'function' ? regions() : regions

		return bounded
	}

	/** Adds one place under a region, starting that region's list where it is the first. */
	function hold(name: string, place: T): void {
		const list = grouped.get(name)

		if (list === undefined) grouped.set(name, [place])
		else list.push(place)
	}

	/** Whether a position is within `km` of the outline of the drawn region `name`. */
	function isNear(at: [number, number], name: string, km: number): boolean {
		const own = geometry().filter((region) => region.name === name)

		return nearestRegion(own, at, km) !== null
	}

	/** The region whose outline holds a position, or else the nearest one within `snapKm`. */
	function findDrawn(at: [number, number]): string | null {
		const held = geometry().find(
			(region) =>
				withinBounds(region.bounds, at) &&
				region.feature.geometry !== null &&
				geoContains(region.feature.geometry, at),
		)

		if (held !== undefined) return held.name

		return snapKm === undefined ? null : nearestRegion(geometry(), at, snapKm)
	}

	/** Whether the region `name` is near enough to beat `drawnAt`, the answer of the geometry. */
	function beatsDrawn(at: [number, number], name: string, drawnAt: string | null): boolean {
		if (borderKm === undefined || (drawnAt !== null && apart?.has(drawnAt))) return false

		return name !== drawnAt && isNear(at, name, borderKm)
	}

	/** Whether the atlas draws the region `name`, within `fallbackKm` of a position. */
	function isDrawnNear(at: [number, number], name: string): boolean {
		if (fallbackKm !== undefined) return isNear(at, name, fallbackKm)

		drawn ??= new Set(geometry().map((region) => region.name))

		return drawn.has(name)
	}

	/** The region that the border, the geometry, the snap, or the fallback gives, in that order. */
	function find(place: T): string | null {
		const at: [number, number] = [place.longitude, place.latitude]

		const named = fallback(place)

		const drawnAt = findDrawn(at)

		if (named !== undefined && beatsDrawn(at, named, drawnAt)) return named

		if (drawnAt !== null || named === undefined) return drawnAt

		return isDrawnNear(at, named) ? named : null
	}

	for (const place of places) {
		let region = known?.(place) ?? settled?.get(recordKey(place, fallback))

		// `null` is a settled answer, so only an absent one asks the geometry.
		if (region === undefined) region = find(place)

		if (region !== null) hold(region, place)
	}

	return grouped
}
