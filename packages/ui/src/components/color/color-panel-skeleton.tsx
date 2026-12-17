import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/color-panel'
import { k } from '../../recipes/kata/color-panel'
import { rangeKeys } from '../../utilities/range-keys'
import { AspectRatio } from '../aspect-ratio'
import { Placeholder } from '../placeholder'
import { AREA_RATIO, DEFAULT_SWATCHES } from './color-constants'

/** Props for {@link ColorPanelSkeleton}: mirrors the `alpha`, `swatches`, and `size` of {@link ColorPanelProps}. */
export type ColorPanelSkeletonProps = {
	/**
	 * Reserves the alpha slider, as a panel with `alpha` draws it.
	 * @defaultValue false
	 */
	alpha?: boolean
	/**
	 * The preset swatches of the panel, or `false` for none. The silhouette
	 * reserves the rows of the swatch grid that holds them.
	 * @defaultValue {@link DEFAULT_SWATCHES}
	 */
	swatches?: readonly string[] | false
	/**
	 * The density step. Omit it to take the step of the nearest density scope,
	 * as the panel does. A step makes the silhouette a density scope.
	 */
	size?: ScaleStep<typeof scale>
	className?: string
}

/**
 * A placeholder for a ColorPanel while it loads. It is one block over empty
 * rows that have the structure of the real panel. The color area is an
 * `AspectRatio` box at the ratio of the real area. The slider stack, the
 * preview row, the grid of channel fields, and the swatch grid come from the
 * color-panel recipes. So the block has the box of a real panel at each step
 * and at each width, with the same `alpha` and `swatches`. The silhouette follows those props as
 * well as the size step, so it does not use the `createSkeleton` factory.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @see {@link ColorPanel}
 */
export function ColorPanelSkeleton({
	alpha = false,
	swatches = DEFAULT_SWATCHES,
	size,
	className,
}: ColorPanelSkeletonProps) {
	// One empty cell for each swatch. The grid then has the rows of the real grid,
	// and each row takes the height of its square cells.
	const cells = rangeKeys(swatches ? swatches.length : 0, 'swatch')

	// One empty field for each channel input. A narrow panel stacks the fields,
	// so the silhouette needs each one.
	const channels = rangeKeys(alpha ? 4 : 3, 'channel')

	return (
		<div data-density={size} aria-hidden="true" className={cn(k().base, 'relative', className)}>
			<Placeholder className="absolute inset-0 size-full" />

			<AspectRatio ratio={AREA_RATIO} />

			<div className={k().sliders}>
				<div className={k.skeleton.track} />
				{alpha && <div className={k.skeleton.track} />}
			</div>

			<div className={k().preview.row}>
				<div className={k.skeleton.preview} />
				<div className={cn(k.skeleton.control, 'flex-1')} />
			</div>

			<div className={cn(k().channels, alpha ? 'grid-cols-4' : 'grid-cols-3')}>
				{channels.map((channelKey) => (
					<div key={channelKey} className={k().field}>
						<div className={cn(k().label, k.skeleton.line)} />
						<div className={k.skeleton.control} />
					</div>
				))}
			</div>

			{cells.length > 0 && (
				<div className={k().swatches}>
					{cells.map((cellKey) => (
						<div key={cellKey} className={k.skeleton.swatch} />
					))}
				</div>
			)}
		</div>
	)
}
