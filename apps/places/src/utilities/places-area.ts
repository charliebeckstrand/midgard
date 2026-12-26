import { geoCentroid } from 'd3-geo'
import { atlasRegions } from './places-atlas'
import { boundRegions, regionFrame } from './places-geography'
import type { PlaceView } from './places-view'
import { viewMark } from './places-view'

/** A point, and the zoom of a web map that shows the area around it. */
export type MapArea = { latitude: number; longitude: number; zoom: number }

/**
 * The width of the web map that the zoom is for, as a power of two of the 256
 * pixels that the world is wide at zoom 0: 1,024 pixels.
 */
const MAP_WIDTH_ZOOM = 2

/**
 * The lowest zoom of an area. The box of a country can be much larger than the
 * country that a reader thinks of: the box of the United States goes from the
 * Aleutian Islands to Maine. A lower zoom is no preference for the area.
 */
const MIN_ZOOM = 5

/**
 * The area of the state or the country that a view shows, for a search that
 * prefers the matches in it. `undefined` for the world, and for a region that
 * the atlas does not have.
 */
export function viewArea(view: PlaceView): MapArea | undefined {
	const mark = viewMark(view)

	if (mark === null) return undefined

	const held = boundRegions(regionFrame(atlasRegions(mark.scope), mark.region)).find(
		(region) => region.name === mark.region,
	)

	if (held === undefined) return undefined

	const [longitude, latitude] = geoCentroid(held.feature as Parameters<typeof geoCentroid>[0])

	const [[west, south], [east, north]] = held.bounds

	// A box that crosses the antimeridian has its west side east of its east side.
	const width = (east - west + 360) % 360

	// A web map draws a degree of latitude longer than a degree of longitude.
	const height = (north - south) / Math.cos((latitude * Math.PI) / 180)

	const zoom = MAP_WIDTH_ZOOM + Math.log2(360 / Math.max(width, height))

	return { latitude, longitude, zoom: Math.max(MIN_ZOOM, Math.round(zoom)) }
}
