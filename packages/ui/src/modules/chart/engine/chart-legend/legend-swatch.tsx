'use client'

import { useId } from 'react'
import { Swatch } from '../../../../components/swatch'
import { cn } from '../../../../core/cn'
import { keptInk } from '../../../../plot/readout-card'
import type { ChartColorSlot } from '../../../../recipes/kata/chart'
import { k } from '../../../../recipes/kata/chart'
import type { Orientation } from '../../../../types/orientation'
import { ChartTextureTile, TILE } from '../chart-texture-defs'

/** The legend swatch's texture-overlay viewBox: a small tile over the color key. @internal */
const SWATCH_BOX = 12

/**
 * Shifts the swatch's tile so a centered motif (the axis-aligned lines and the
 * dot) lands at the box's center instead of the tile's. The tile is narrower
 * than the box, so its own center sits off to one side; this nudges it back.
 * Rotated tiles (the hatches) skip the shift: a diagonal has no center line to
 * place. A phased hatch still reads as a hatch.
 *
 * @internal
 */
const SWATCH_TILE_SHIFT = (SWATCH_BOX - TILE) / 2

/** The variant of a plain legend swatch: a dashed line, a framed square, or a fill. @internal */
function swatchVariant(swatch: 'rect' | 'line', dashed: boolean, hollow: boolean) {
	if (swatch === 'line') return dashed ? 'dashed' : undefined

	return hollow ? 'outline' : undefined
}

/** The fields of a series that its {@link ChartLegendSwatch} mirrors. @internal */
export type ChartLegendSwatchKey = {
	/** Swatch shape, mirroring the mark: `rect` for bars and slices, `line` for lines. */
	swatch: 'rect' | 'line'
	/** currentColor class carrying the series color; empty for a raw color, which inks inline. */
	swatchClass: string
	/** A raw series color inked inline on the swatch's `currentColor`; unset for a palette slot. */
	swatchColor?: string
	/** The slot color, so a textured legend swatch mirrors the mark's tile; unset for a raw color. */
	color?: ChartColorSlot
	/**
	 * Whether the series' `line` swatch dashes, mirroring a dashed stroke: solid
	 * by default, unlike a reference chip, which dashes by default. Only a `line`
	 * swatch dashes; a `rect` ignores it.
	 * @defaultValue false
	 */
	dashed?: boolean
	/**
	 * Whether the `rect` swatch is a frame, not a fill, mirroring a mark drawn
	 * as a ring, such as a seat that is not called. A hollow swatch takes no
	 * texture.
	 * @defaultValue false
	 */
	hollow?: boolean
	/**
	 * Whether the mark takes no tile and keeps its hue under forced colors, as a
	 * disc does. The `rect` swatch then keeps the hue too, and takes no hatch. A
	 * `line` is always inked.
	 */
	inked?: boolean
}

/**
 * A legend swatch that mirrors a textured mark: the shared color key, with the
 * slot's hatch laid over a square (bar / slice) swatch. The hatch applies always
 * when the `texture` prop is on, else only under forced colors and print. There
 * the legend's color key collapses to one system color. A `line` swatch is only
 * 2px tall (too thin to hatch) and its stroke mark carries no fill, so it
 * stays color-only. Forced colors do not change a stroke, so a `line` swatch
 * keeps the hue of its mark there. An `inked` swatch, the key of a mark that
 * takes no tile, such as a disc, keeps its hue too and takes no hatch.
 *
 * @internal
 */
export function ChartLegendSwatch({
	swatch,
	swatchClass,
	swatchColor,
	color,
	dashed = false,
	hollow = false,
	inked = false,
	orientation,
	active,
}: ChartLegendSwatchKey & {
	/** The direction of a `line` swatch, to key a rule that runs in it. */
	orientation?: Orientation
	/** The `texture` prop is on, so the `rect` swatch hatches in every mode. */
	active: boolean
}) {
	const id = `chart-sw-${useId()}`

	// A raw color carries no slot, so it never hatches: it inks its
	// `currentColor` inline on a plain swatch, the same opt-out as a raw mark. A
	// dashed line swatch mirrors the stroke here too: the line never routes
	// through the textured path below, so this is its only paint. A hollow
	// swatch frames a ring mark, which has no fill to hatch.
	if (swatch !== 'rect' || !color || hollow || inked) {
		const variant = swatchVariant(swatch, dashed, hollow)

		return (
			<Swatch
				shape={swatch === 'rect' ? 'square' : 'line'}
				variant={variant}
				orientation={orientation}
				style={swatchColor ? { color: swatchColor } : undefined}
				className={cn(
					swatchClass,
					(swatch === 'line' || inked || swatchColor !== undefined) && keptInk(variant),
					k.legend.off.key,
				)}
			/>
		)
	}

	// The overlay rides inside the swatch box, keeping the swatch's DOM slot; it
	// shows on screen only when the prop is on, else waits for forced colors and
	// print, where the legend's color key collapses to one system color.
	return (
		<Swatch
			shape="square"
			className={cn(swatchClass, 'relative overflow-hidden', k.legend.off.key)}
		>
			<svg
				aria-hidden="true"
				viewBox={`0 0 ${SWATCH_BOX} ${SWATCH_BOX}`}
				className={cn(
					'pointer-events-none absolute inset-0 size-full',
					active ? 'block' : 'hidden forced-colors:block print:block',
				)}
			>
				<defs>
					<ChartTextureTile id={id} slot={color} shift={SWATCH_TILE_SHIFT} />
				</defs>

				<rect
					width={SWATCH_BOX}
					height={SWATCH_BOX}
					fill={`url(#${id})`}
					className="forced-color-adjust-none"
				/>
			</svg>
		</Swatch>
	)
}
