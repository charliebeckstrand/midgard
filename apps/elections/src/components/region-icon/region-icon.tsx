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

/**
 * An outline as an icon, in the color of the icons beside it. The icon sits
 * beside the name of the region, so it is hidden from a screen reader.
 */
export function OutlineIcon({ path, viewBox }: { path: string; viewBox: string }) {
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

/**
 * The shape of a region of a country, such as a state, as an icon. It draws the
 * outline of the national map (`COUNTRY_ATLASES`), so the app stores no second set
 * of shapes. The `viewBox` is the bounds of the parts that show (`iconRings`).
 */
export function RegionIcon({ region }: RegionIconProps) {
	const [shape] = COUNTRY_ATLASES[region.country].flatMap(
		(atlas) => atlasFeatures(atlas, (id) => id === region.id).features,
	)

	if (shape === undefined) return null

	const rings = iconRings(shape)

	return <OutlineIcon path={ringsPath(rings)} viewBox={boundsViewBox(ringsBounds(rings))} />
}
