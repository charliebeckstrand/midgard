/**
 * The rings of the regions in the canonical frame, for the engines that place
 * the text of a region (`room.ts`, `callout.ts`).
 */

import { getOrCompute } from '../../../../utilities/get-or-compute'
import type { StaticMapGeometry } from '../map-geometry/cache'
import type { MapDrawnRings } from '../map-geometry/projected'
import { drawRings, frameAffine } from '../map-geometry/projected'

const canonicalRings = new WeakMap<StaticMapGeometry, MapDrawnRings | null>()

function buildLabelRings({ canonical, atlas, features }: StaticMapGeometry): MapDrawnRings | null {
	if (canonical === null) return null

	const affine = atlas === null ? null : frameAffine(atlas, canonical.projection)

	if (atlas === null || affine === null) return drawRings(features, canonical.projection)

	const { factor, dx, dy } = affine

	return {
		...atlas,
		points: atlas.points.map((at, index) => at * factor + (index % 2 === 0 ? dx : dy)),
	}
}

/**
 * The rings of each region in the canonical frame, or `null` for a map with no
 * geography. One pass for each geometry, so treat the result as read-only.
 *
 * @internal
 */
export function labelRings(statics: StaticMapGeometry): MapDrawnRings | null {
	return getOrCompute(canonicalRings, statics, buildLabelRings)
}

/** Reports each edge of a ring, from the one that closes it. @internal */
export function walkRing(
	{ points, ringStart }: MapDrawnRings,
	ring: number,
	visit: (ax: number, ay: number, bx: number, by: number) => void,
): void {
	const start = (ringStart[ring] as number) * 2

	const end = (ringStart[ring + 1] as number) * 2

	let ax = points[end - 2] as number

	let ay = points[end - 1] as number

	for (let at = start; at < end; at += 2) {
		const bx = points[at] as number

		const by = points[at + 1] as number

		visit(ax, ay, bx, by)

		ax = bx

		ay = by
	}
}

/** The rings of a region, as their first index and the index past the last. @internal */
export function ringSpan({ regionRing }: MapDrawnRings, region: number): [number, number] {
	return [regionRing[region] as number, regionRing[region + 1] as number]
}
