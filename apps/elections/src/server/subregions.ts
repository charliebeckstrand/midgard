import type { MapFeature } from 'ui/modules/map'
import type { Subregion, SubregionShape } from '../elections/regions'
import { OUTLINE_SIZE, findRegionById } from '../elections/regions'
import type { Ring } from '../utilities/atlas-shapes'
import { iconRings, ringsBounds } from '../utilities/atlas-shapes'
import { subregionAtlas, subregionFeatures } from './subregion-atlases'

/** The subregions of each country, by its code. Built once. */
const byCountry = new Map<string, readonly SubregionShape[]>()

/** Whether a ring is more than one place. The atlas draws some small cities, and their holes in a county, as a point. */
function hasExtent(ring: Ring): boolean {
	const [x0, y0, x1, y1] = ringsBounds([ring])

	return x1 > x0 || y1 > y0
}

/** The path of a ring on whole units, relative from point to point. Points that round to the same place are one point. */
function shortPath(ring: Ring, place: (position: number[]) => [number, number]): string {
	const [start, ...rest] = ring.map(place)

	if (start === undefined) return ''

	let [x, y] = start

	const steps = rest.flatMap(([nextX, nextY]) => {
		const step = [nextX - x, nextY - y]

		x = nextX

		y = nextY

		return step.some((length) => length !== 0) ? [step.join(' ')] : []
	})

	return `M${start.join(' ')}l${steps.join(' ')}z`.replaceAll(' -', '-')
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
 * The subregions of a country with the outline of each, for the search. Two
 * subregions of one region can have one name, such as Baltimore County and the
 * city of Baltimore. The city then has `City` after its name.
 */
export function subregions(country: string): readonly SubregionShape[] {
	const cached = byCountry.get(country)

	if (cached !== undefined) return cached

	const atlas = subregionAtlas(country)

	const read = subregionFeatures(country).flatMap((shape): SubregionShape[] => {
		const id = String(shape.id)

		const parent = findRegionById(country, atlas.regionId(id))?.key

		const name = shape.properties?.name

		return parent === undefined || typeof name !== 'string'
			? []
			: [{ id, name, parent, path: iconPath(shape) }]
	})

	const place = ({ name, parent }: Subregion) => `${parent}:${name}`

	const counts = new Map<string, number>()

	for (const subregion of read)
		counts.set(place(subregion), (counts.get(place(subregion)) ?? 0) + 1)

	const named = read.map((subregion) =>
		atlas.city(subregion.id) && (counts.get(place(subregion)) ?? 0) > 1
			? { ...subregion, name: `${subregion.name} City` }
			: subregion,
	)

	byCountry.set(country, named)

	return named
}
