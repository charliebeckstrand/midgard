import type { CSSProperties } from 'react'
import type { SwatchProps } from '../../components/swatch'
import { Swatch } from '../../components/swatch'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/map'
import { keptInk } from '../chart/engine/chart-pattern-defs'
import { readoutSwatchShapes } from '../chart/engine/chart-readout-card'
import type { MapSwatchKey } from './engine/types'

/** Props for {@link MapSwatch}. @internal */
type MapSwatchProps = MapSwatchKey & {
	/** The density step; omitted, the swatch takes the step of its scope. */
	size?: SwatchProps['size']
	/** Classes on the swatch itself, such as the dim of a toggled-off entry. */
	swatchClassName?: string
}

/**
 * The key of a map mark, in the legend and in the tooltip. A striped category
 * lays its second color over the fill in bands ({@link k.stripes}), so the
 * swatch shows the stripes that the region shows. Every other mark is a plain
 * {@link Swatch}.
 *
 * Forced colors do not change the fill or the stroke of a map mark, and no map
 * mark takes a texture tile. Thus each key keeps its hue too ({@link keptInk}),
 * and the reader can match a key to its mark.
 *
 * @internal
 */
export function MapSwatch({
	shape,
	size,
	className,
	color,
	stripes,
	swatchClassName,
}: MapSwatchProps) {
	const style: CSSProperties | undefined = color ? { color } : undefined

	return (
		<Swatch
			shape={readoutSwatchShapes[shape]}
			size={size}
			color={className}
			style={style}
			className={cn(
				keptInk('solid'),
				stripes !== undefined && 'relative overflow-hidden',
				swatchClassName,
			)}
		>
			{stripes !== undefined && (
				<span
					aria-hidden="true"
					data-slot="map-swatch-stripes"
					className={cn(k.stripes, stripes)}
				/>
			)}
		</Swatch>
	)
}
