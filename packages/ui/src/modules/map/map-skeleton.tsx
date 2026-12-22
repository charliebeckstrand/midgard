import type { CSSProperties, ReactNode } from 'react'
import { Placeholder } from '../../components/placeholder'
import { cn } from '../../core/cn'
import { legendAside } from '../../plot/legend/schema'
import { k } from '../../recipes/kata/map'
import { DEFAULT_MAP_ASPECT, MAP_FIT_INSET } from './engine/map-constants'
import type { MapOutline } from './engine/map-outline'
import { mapOutline } from './engine/map-outline'
import { mapFrameSizing, projectionFallbackAspect } from './engine/map-projection/aspect'
import type { MapAspectRatio, MapLegendPlacement, MapProjection } from './engine/types'
import { mapFrameLayout, sideBand } from './map-layout'

/** Props for {@link MapSkeleton}. */
export type MapSkeletonProps = {
	/**
	 * The reserved frame's `width / height`: a number or `"4/3"` string,
	 * matching the {@link MapPlat} the skeleton stands in for; `false` fills
	 * the container instead of reserving.
	 * @defaultValue What `projection` reserves, else the plat's own `'auto'`
	 * fallback ratio (16 / 9).
	 */
	aspectRatio?: Exclude<MapAspectRatio, 'auto'>
	/**
	 * The projection the {@link MapPlat} behind this will draw, so the skeleton
	 * reserves what that plat reserves. A projection whose subject is fixed knows
	 * its ratio before its atlas loads. `'albers-usa'` is the United States, and
	 * an atlas-less plat on the default `aspectRatio: 'auto'` reserves exactly
	 * that. Without it the skeleton reserves 16/9 in front of a plat that reserves
	 * `1000 / 585`, the albers-usa ratio. That is an 18px jump at 800px wide,
	 * in the swap that this component exists to prevent.
	 *
	 * An explicit {@link aspectRatio} still wins: it is the narrower statement, and a
	 * plat given an `aspectRatio` of its own is the case it answers.
	 *
	 * The world projections and a passed instance frame arbitrary geography, so
	 * they reserve nothing and fall through to the generic default.
	 */
	projection?: MapProjection
	/**
	 * Draws the outline of the projection's geography in place of the rectangle,
	 * so the skeleton reads as the map that comes. `'albers-usa'` draws the United
	 * States. `'mercator'` and `'equal-earth'` draw the land of the world without
	 * Antarctica. The outline is built into the package, so it shows on the first
	 * paint, before any atlas loads.
	 *
	 * The outline scales to meet the box less the plat's fit inset (the reach of
	 * a selected dot) on each side, and centers in it, as the plat fits its geography. A plat that draws the
	 * same geography under the same projection therefore draws it where the
	 * outline was. A plat that draws other geography, such as one country under
	 * `'mercator'`, does not match. Leave the outline off for it.
	 *
	 * A projection with no outline, such as a passed d3 instance, draws the
	 * rectangle.
	 * @defaultValue `false`, or `true` for `'albers-usa'`, whose subject is fixed.
	 */
	outline?: boolean
	/**
	 * Reserves the legend that the {@link MapPlat} shows, at its placement.
	 * `true` is the `'bottom'` row of a categorical map. A numeric map shows its
	 * legend at the `'right'` by default, so pass `'right'` for it. A top or a
	 * bottom legend reserves one row of entries, and the map grows by each row
	 * that wraps. A side legend reserves the column of the panel. The range bar
	 * takes its size from its labels, so its box is not reserved.
	 *
	 * The skeleton cannot count the entries of the map that comes, so it does not
	 * follow the default of the `legend` of the plat.
	 *
	 * With a legend, `className` goes on the frame, as on the plat. With a top or a
	 * bottom legend, a height class there is the height of the plot and the legend
	 * together. A side legend gives the plot a ratio, so a height class does not
	 * match a plat with a fixed `height`.
	 * @defaultValue false
	 */
	legend?: boolean | MapLegendPlacement
	className?: string
}

/**
 * A placeholder for a {@link MapPlat} while it loads, which reserves the frame
 * that the plat takes. The placeholder holds the resolved ratio, so swapping the
 * loaded map in causes no layout shift. Use it where a plat loads, such as in a
 * Suspense fallback while geography data fetches. Pass the plat's own
 * `aspectRatio` when it fixes one, and its `projection` otherwise, so the two
 * reserve the same box. Pass `legend` where the plat shows a legend, because the
 * legend adds to the box of the plot. Where the projection has an outline and
 * `outline` is on, the skeleton draws that outline in place of the rectangle.
 */
export function MapSkeleton({
	aspectRatio,
	projection,
	outline,
	legend = false,
	className,
}: MapSkeletonProps) {
	// The plat's own policy, not a copy of it: `mapFrameSizing` is the function
	// `use-map-shape` resolves the frame through, so the order (an explicit
	// aspect, then what the projection knows before its atlas lands, then the
	// generic fallback) and the rule that an unparseable ratio fills instead of
	// reserving are both stated once. Sharing only `projectionFallbackAspect`
	// would share the number and duplicate the policy over it.
	// No height of its own: a fixed-height plat is mirrored with `aspectRatio={false}`
	// and a height class, which is the same statement made once rather than a
	// second prop saying it again. With a top or a bottom legend, that height holds
	// the legend too. A fixed-height plat with a side legend has no mirror here.
	const sizing = mapFrameSizing(
		undefined,
		aspectRatio ?? 'auto',
		projectionFallbackAspect(projection),
	)

	// Resolved here, not as a parameter default: the React Compiler skips a
	// default that reads another parameter.
	const shape = (outline ?? projection === 'albers-usa') ? mapOutline(projection) : null

	// The plot is one element: full width, and an inline `aspect-ratio` for the
	// height. With no legend, that element is the whole skeleton.
	//
	// Beside a side legend, a plot that fills has no height to take, because the
	// band has the height of its content. The plat gives that plot the ratio of its
	// geography (`plotStyle`), and before an atlas loads, that is this fallback.
	const fallback =
		legend === 'left' || legend === 'right'
			? (projectionFallbackAspect(projection) ?? DEFAULT_MAP_ASPECT)
			: undefined

	const ratio = sizing.mode === 'aspect' ? sizing.ratio : fallback

	const isAspect = ratio !== undefined

	const style = isAspect ? { aspectRatio: ratio } : undefined

	// Beside a legend, the plot can become smaller than its content, as the plot of
	// the map can.
	const plotClass = legend === false ? className : 'min-h-0 min-w-0'

	const plot =
		shape === null ? (
			<Placeholder
				className={cn(...(isAspect ? k.skeleton.aspect : k.skeleton.base), plotClass)}
				style={style}
			/>
		) : (
			<MapSkeletonOutline outline={shape} aspect={isAspect} style={style} className={plotClass} />
		)

	if (legend === false) return plot

	return (
		<MapSkeletonFrame
			placement={legend === true ? 'bottom' : legend}
			fill={sizing.mode === 'fill'}
			className={className}
		>
			{plot}
		</MapSkeletonFrame>
	)
}

/** The frame of a skeleton with a legend: the layout of the map frame around the plot. */
function MapSkeletonFrame({
	placement,
	fill,
	className,
	children,
}: {
	placement: MapLegendPlacement
	fill: boolean
	className: string | undefined
	children: ReactNode
}) {
	const row = <Placeholder data-density="sm" className={cn(k.skeleton.legend)} />

	return (
		<div aria-hidden="true" className={cn(mapFrameLayout(fill), 'w-full', className)}>
			<div className={legendAside(placement) ? sideBand(placement, 'panel') : 'contents'}>
				{placement === 'top' && row}

				{children}

				{placement !== 'top' && row}
			</div>
		</div>
	)
}

/**
 * The outline, drawn as one pulsing shape. `xMidYMid meet` scales it to meet
 * the box less a padding of {@link MAP_FIT_INSET} on each side, and centers the
 * remainder. That is the rule the plat's measured fit follows. The SVG is in
 * flow, so a padding holds the inset: the border box keeps the reserved size.
 */
function MapSkeletonOutline({
	outline,
	aspect,
	style,
	className,
}: {
	outline: MapOutline
	aspect: boolean
	style: CSSProperties | undefined
	className?: string
}) {
	return (
		<svg
			data-slot="placeholder"
			aria-hidden="true"
			viewBox={`0 0 ${outline.width} ${outline.height}`}
			preserveAspectRatio="xMidYMid meet"
			className={cn(...(aspect ? k.skeleton.outline.aspect : k.skeleton.outline.base), className)}
			style={{ ...style, padding: MAP_FIT_INSET }}
		>
			<path d={outline.d} />
		</svg>
	)
}
