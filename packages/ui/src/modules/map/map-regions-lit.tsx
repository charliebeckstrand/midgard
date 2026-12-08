'use client'

import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { useMapZoomScale } from './context'
import { REGION_EMPHASIZED_STROKE_WIDTH } from './engine/map-constants'
import type { MapHoverTarget } from './engine/map-hover/target'
import type { MapRegionLayer } from './engine/map-region/paint'
import { regionPaint } from './engine/map-region/paint'

/** Props for {@link MapRegionsLit}: what the emphasis holds lit above the receded layer. @internal */
type MapRegionsLitProps = MapRegionLayer & {
	pointed: MapHoverTarget | null
	emphasis: string | null
}

/**
 * The lit copies above the receded layer, the chart marks' isolation
 * pattern. The layer dims as one group, and the emphasized marks draw again
 * at full strength over it. A pointed region redraws alone; a legend focus
 * redraws its category. The copies are `pointer-events-none` and carry no
 * anchor attribute. The base paths therefore stay the hit targets, and the
 * scroll resolve never sees a double. Opaque fills over identical geometry
 * cover their dimmed originals exactly.
 *
 * A legend emphasis also outlines its lit regions ({@link MapRegionsEmphasized}).
 * A pointed region does not, because the hover brightness already marks it.
 *
 * The region layer passes an emphasis only while the layer recedes. The recede
 * and its lift take effect at once (CONVENTIONS §5.14), so the copies go with
 * the lift.
 *
 * @internal
 */
export function MapRegionsLit({
	pointed,
	emphasis,
	paths,
	regionCategory,
	paints,
}: MapRegionsLitProps) {
	const lit = litIndexes(pointed, emphasis, { paths, regionCategory, paints })

	if (lit.length === 0) return null

	return (
		<>
			<g data-slot="map-regions-lit" className="pointer-events-none">
				{lit.map((index) => {
					const paint = regionPaint(paints, regionCategory, index)

					return (
						<path
							key={index}
							d={paths[index] as string}
							fill={paint.fillColor}
							// No width of its own, as the base path it copies has none: both
							// inherit the seam from the group above them.
							// The pointed copy carries the hover emphasis statically: it is
							// the hovered region by definition, and `:hover` can't reach a
							// pointer-events-none element.
							className={cn(paint.className, pointed !== null && k.region.pointed)}
						/>
					)
				})}
			</g>

			{pointed === null && (
				<MapRegionsEmphasized
					lit={lit}
					paths={paths}
					regionCategory={regionCategory}
					paints={paints}
				/>
			)}
		</>
	)
}

/**
 * The indexes of the lit regions. The lit set is the exact complement of the
 * shared dim rule (`mapMarkDimmed` in engine/map-hover/target.ts: change one,
 * change both): the pointed mark wins over a still-held legend focus, so a
 * pointed region lights alone, a pointed overlay entry lights nothing here
 * (the whole layer recedes behind it), else the focused category lights.
 * Resolved by branch rather than through the helper so a pointer crossing
 * costs O(1), not a per-region scan.
 *
 * @internal
 */
function litIndexes(
	pointed: MapHoverTarget | null,
	emphasis: string | null,
	{ paths, regionCategory, paints }: MapRegionLayer,
): number[] {
	if (pointed !== null) return pointed.kind === 'region' ? [pointed.index] : []

	if (emphasis === null) return []

	const lit: number[] = []

	for (const [index, d] of paths.entries()) {
		if (d === null) continue

		if (regionPaint(paints, regionCategory, index).groupId === emphasis) lit.push(index)
	}

	return lit
}

/**
 * The outlines on the regions a legend emphasis holds lit. They draw in one
 * pass after every lit fill, so a lit neighbor cannot cover half of an outline
 * on a shared border. Each outline takes the ink that parts from its own
 * region's fill (the paint's `outline`).
 *
 * Its own component for the reason {@link MapRegionSelected} gives. The width is
 * not the inherited hairline, so it reads the zoom scale. Thus only this group
 * re-renders on a zoom notch.
 *
 * @internal
 */
function MapRegionsEmphasized({
	lit,
	paths,
	regionCategory,
	paints,
}: MapRegionLayer & { lit: number[] }) {
	const unitsPerPixel = useMapZoomScale()

	return (
		<g
			data-slot="map-regions-emphasized"
			fill="none"
			strokeWidth={REGION_EMPHASIZED_STROKE_WIDTH * unitsPerPixel}
			className="pointer-events-none"
		>
			{lit.map((index) => (
				<path
					key={index}
					d={paths[index] as string}
					className={regionPaint(paints, regionCategory, index).outline}
				/>
			))}
		</g>
	)
}
