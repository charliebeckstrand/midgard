import type { GeoGeometryObjects } from 'd3-geo'
import { geoArea, geoCentroid } from 'd3-geo'
import type { MapFeature } from 'ui/modules/map'
import { atlasRegions } from './places-atlas'
import type { CountryAtlas } from './places-country-atlas'
import type { BoundedRegion } from './places-geography'
import { boundRegions, namedRegion } from './places-geography'
import type { PlaceView } from './places-view'
import { viewPlace } from './places-view'

/** A point, and the zoom of a web map that shows the area around it. */
export type MapArea = { latitude: number; longitude: number; zoom: number }

/**
 * The width of the web map that the zoom is for: 1,024 pixels. It is a power of
 * two of the 256 pixels that the world is wide at zoom 0.
 */
const MAP_WIDTH_ZOOM = 2

/**
 * The lowest zoom of an area. The box of a country can be much larger than the
 * country that a reader thinks of. The box of the United States goes from the
 * Aleutian Islands to Maine. A lower zoom is no preference for the area.
 */
const MIN_ZOOM = 5

/** The zoom of a web map that shows the whole box of a region. */
export function boxZoom([[west, south], [east, north]]: BoundedRegion['bounds']): number {
	// A box that crosses the antimeridian has its west side east of its east side.
	const width = (east - west + 360) % 360

	// A web map draws a degree of latitude longer than a degree of longitude.
	const height = (north - south) / Math.cos((((north + south) / 2) * Math.PI) / 180)

	const zoom = MAP_WIDTH_ZOOM + Math.log2(360 / Math.max(width, height))

	return Math.max(MIN_ZOOM, Math.round(zoom))
}

/**
 * The middle of the largest part of a region, as longitude and latitude. The
 * middle of all the parts can be outside the region: with French Guiana, the
 * middle of France is in Spain.
 */
function mainCenter({ geometry }: MapFeature): [number, number] {
	const shape = geometry as GeoGeometryObjects

	if (shape.type !== 'MultiPolygon') return geoCentroid(shape)

	const [main] = shape.coordinates
		.map((coordinates): GeoGeometryObjects => ({ type: 'Polygon', coordinates }))
		.sort((a, b) => geoArea(b) - geoArea(a))

	return geoCentroid(main ?? shape)
}

/**
 * The area of the state or the country that a view shows, for a search that
 * prefers the matches in it. `undefined` for the world, and for a region that
 * the atlas does not have.
 */
export function viewArea(view: PlaceView, countries: CountryAtlas): MapArea | undefined {
	const stand = viewPlace(view)

	if (stand === null) return undefined

	const [held] = boundRegions(
		stand.atlas === 'countries'
			? countries.map(stand.region)
			: namedRegion(atlasRegions(stand.atlas), stand.region),
	)

	if (held === undefined) return undefined

	const [longitude, latitude] = mainCenter(held.feature)

	return { latitude, longitude, zoom: boxZoom(held.bounds) }
}
