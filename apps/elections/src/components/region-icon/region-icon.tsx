import { Icon } from 'ui/icon'
import { COUNTRY_ATLASES } from '../../countries/atlases'
import type { Region } from '../../elections/regions'
import {
	atlasFeatures,
	boundsViewBox,
	iconRings,
	ringsBounds,
	ringsPath,
} from '../../utilities/atlas-shapes'

type Outline = { path: string; viewBox: string }

/**
 * An outline as an icon, in the color of the icons beside it. The icon sits
 * beside the name of the region, so it is hidden from a screen reader.
 */
export function OutlineIcon({ path, viewBox }: Outline) {
	return (
		<Icon
			icon={
				<svg aria-hidden viewBox={viewBox} fill="currentColor">
					<path d={path} />
				</svg>
			}
		/>
	)
}

/** Props for {@link RegionIcon}. */
export type RegionIconProps = {
	region: Region
}

/** The atlases stay the same between searches. Keep only the outlines that a search shows. */
const outlines = new Map<string, Outline>()

function regionOutline({ country, id }: Region): Outline | undefined {
	// Georgia and Amazonas both have the id 13.
	const key = `${country}:${id}`

	const held = outlines.get(key)

	if (held !== undefined) return held

	const [shape] = COUNTRY_ATLASES[country].flatMap(
		(atlas) => atlasFeatures(atlas, (regionId) => regionId === id).features,
	)

	if (shape === undefined) return undefined

	const rings = iconRings(shape)

	const outline = { path: ringsPath(rings), viewBox: boundsViewBox(ringsBounds(rings)) }

	outlines.set(key, outline)

	return outline
}

/**
 * The shape of a region as an icon, from the atlas of the national map.
 * The `viewBox` is the bounds of the parts that show (`iconRings`).
 */
export function RegionIcon({ region }: RegionIconProps) {
	const outline = regionOutline(region)

	return outline === undefined ? null : <OutlineIcon {...outline} />
}
