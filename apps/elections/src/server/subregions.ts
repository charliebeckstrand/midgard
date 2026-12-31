import type { MapFeature } from 'ui/modules/map'
import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import type { SubregionShape } from '../elections/regions'
import { OUTLINE_SIZE, findRegionById } from '../elections/regions'
import type { Ring } from '../utilities/atlas-shapes'
import { iconRings, ringsBounds } from '../utilities/atlas-shapes'
import { namedSubregions } from './subregion-features'

/** Whether a ring is more than one place. The atlas draws some small cities, and their holes in a county, as a point. */
function hasExtent(ring: Ring): boolean {
	const [x0, y0, x1, y1] = ringsBounds([ring])

	return x1 > x0 || y1 > y0
}

/** The path of a ring on whole units, relative from point to point. Points that round to the same place are one point. */
function shortPath(ring: Ring, place: (position: number[]) => [number, number]): string {
	const first = ring[0]

	if (first === undefined) return ''

	const [startX, startY] = place(first)

	let x = startX
	let y = startY

	const steps: string[] = []

	for (const point of ring) {
		const [nextX, nextY] = place(point)

		if (nextX === x && nextY === y) continue

		steps.push(`${nextX - x} ${nextY - y}`)

		x = nextX
		y = nextY
	}

	// The close command draws the last line back to the first point.
	if (x === startX && y === startY) steps.pop()

	return steps.length === 0 ? '' : `M${startX} ${startY}l${steps.join(' ')}z`.replaceAll(' -', '-')
}

/** The outline of a subregion that the atlas draws as a point, such as the city of Lexington in Virginia: a dot. */
const DOT = 'M12 24a12 12 0 1 0 24 0a12 12 0 1 0-24 0z'

/**
 * The outline of a subregion as the path of an icon, in the middle of a square
 * of {@link OUTLINE_SIZE} units. An icon is about 20 px wide, so whole
 * units keep its shape and make the list several times smaller.
 */
function iconPath(shape: MapFeature): string {
	const rings = iconRings(shape).filter(hasExtent)

	if (rings.length === 0) return DOT

	const [x0, y0, x1, y1] = ringsBounds(rings)

	const scale = OUTLINE_SIZE / Math.max(x1 - x0, y1 - y0)

	const middle = OUTLINE_SIZE / 2

	const place = ([x = 0, y = 0]: number[]): [number, number] => [
		Math.round((x - (x0 + x1) / 2) * scale + middle),
		Math.round((y - (y0 + y1) / 2) * scale + middle),
	]

	return rings.map((ring) => shortPath(ring, place)).join('')
}

/**
 * The subregions of a country with the outline of each, for the search. Their
 * names are the names of the map (`namedSubregions`).
 */
export function subregions(country: CountryCode): readonly SubregionShape[] {
	const atlas = COUNTRY_SERVERS[country].subregions

	if (atlas === null) return []

	return namedSubregions(country).flatMap((shape): SubregionShape[] => {
		const id = String(shape.id)

		const parent = findRegionById(country, atlas.regionId(id))?.key

		const name = shape.properties?.name

		return parent === undefined || typeof name !== 'string'
			? []
			: [{ id, name, parent, path: iconPath(shape) }]
	})
}
