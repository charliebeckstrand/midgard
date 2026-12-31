import type { ReactNode } from 'react'
import { Component, Suspense } from 'react'
import { Icon } from 'ui/icon'
import { ATLAS_LOADERS } from '../../countries/atlas-loader'
import type { RegionAtlas } from '../../countries/types'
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

function regionOutline(
	{ country, id }: Region,
	atlases: readonly RegionAtlas[],
): Outline | undefined {
	// Georgia and Amazonas both have the id 13.
	const key = `${country}:${id}`

	const held = outlines.get(key)

	if (held !== undefined) return held

	const [shape] = atlases.flatMap(
		(atlas) => atlasFeatures(atlas, (regionId) => regionId === id).features,
	)

	if (shape === undefined) return undefined

	const rings = iconRings(shape)

	const outline = { path: ringsPath(rings), viewBox: boundsViewBox(ringsBounds(rings)) }

	outlines.set(key, outline)

	return outline
}

/** A failed atlas must leave the name and action of the search result available. */
class OutlineBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
	state = { failed: false }

	static getDerivedStateFromError() {
		return { failed: true }
	}

	render() {
		if (this.state.failed) return <Icon icon={<svg aria-hidden />} />

		return (
			<Suspense fallback={<Icon icon={<svg aria-hidden aria-busy="true" />} />}>
				{this.props.children}
			</Suspense>
		)
	}
}

/**
 * The shape of a region as an icon, from the atlas of the national map.
 * The `viewBox` is the bounds of the parts that show (`iconRings`).
 */
export function RegionIcon({ region }: RegionIconProps) {
	const Atlases = ATLAS_LOADERS[region.country]

	return (
		<OutlineBoundary key={region.country}>
			<Atlases>
				{(atlases) => {
					const outline = regionOutline(region, atlases)

					return outline === undefined ? null : <OutlineIcon {...outline} />
				}}
			</Atlases>
		</OutlineBoundary>
	)
}
