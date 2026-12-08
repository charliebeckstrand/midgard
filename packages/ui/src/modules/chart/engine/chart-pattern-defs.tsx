'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useId } from 'react'
import { Swatch } from '../../../components/swatch'
import { cn } from '../../../core/cn'
import type { ChartColorSlot } from '../../../recipes/kata/chart'
import { k } from '../../../recipes/kata/chart'
import type { Orientation } from '../../../types/orientation'

/** The pattern tile edge, in `viewBox` units: the hatch repeats every `TILE`. @internal */
const TILE = 8

/** Hatch stroke width and dot radius, sized so the tile reads as a fill, not a grid. @internal */
const STROKE = 1.3
const DOT = 1.6

/**
 * One slot's texture tile: an optional rotation of the whole tiling and either
 * a line path (`d`, optionally `dash`ed) or a centered `dot`.
 *
 * @internal
 */
type Texture = { transform?: string; d?: string; dash?: boolean; dot?: boolean }

/**
 * The texture ladder, keyed to the categorical slot order: two hatch angles,
 * the axis-aligned lines, two crosses, then dots and a dashed diagonal. The
 * eight shapes are distinct enough that a series reads by its fill alone when
 * color can't carry it (forced-colors, print, severe CVD). The `zinc`
 * de-emphasis slot sits outside the order and falls back to the first hatch.
 *
 * @internal
 */
const TEXTURES: readonly Texture[] = [
	{ transform: 'rotate(45)', d: `M0,0 V${TILE}` },
	{ transform: 'rotate(-45)', d: `M0,0 V${TILE}` },
	// The axis-aligned marks ride the tile's center line, not its edge, so a
	// single line sits dead-center in the legend swatch (ChartSwatch shifts the
	// tile to suit); on a mark the phase is invisible and the hatch still tiles.
	{ d: `M${TILE / 2},0 V${TILE}` },
	{ d: `M0,${TILE / 2} H${TILE}` },
	{ d: `M${TILE / 2},0 V${TILE} M0,${TILE / 2} H${TILE}` },
	{ transform: 'rotate(45)', d: `M0,0 V${TILE} M0,0 H${TILE}` },
	{ dot: true },
	{ transform: 'rotate(45)', d: `M0,0 V${TILE}`, dash: true },
]

/** The tile for a slot, by its place in the fixed order; off-order slots hatch. @internal */
function textureFor(color: ChartColorSlot): Texture {
	const index = (k.order as readonly ChartColorSlot[]).indexOf(color)

	return TEXTURES[index] ?? (TEXTURES[0] as Texture)
}

/**
 * The hatch drawn over a tile's hue wash. White in both modes so it reads as a
 * streak across the 500/600 fills. `CanvasText` applies under forced colors,
 * where the wash drops to `Canvas` and the shape's angle carries the identity.
 *
 * @internal
 */
const LINE_INK = cn('stroke-white', 'forced-color-adjust-none', 'forced-colors:stroke-[CanvasText]')
const DOT_INK = cn('fill-white', 'forced-color-adjust-none', 'forced-colors:fill-[CanvasText]')

/** The tile's inner mark: a dot grid, or the (optionally dashed) hatch lines. @internal */
function hatch(texture: Texture): ReactNode {
	if (texture.dot) {
		return <circle cx={TILE / 2} cy={TILE / 2} r={DOT} fillOpacity={0.7} className={DOT_INK} />
	}

	return (
		<path
			d={texture.d}
			fill="none"
			strokeWidth={STROKE}
			strokeOpacity={0.6}
			strokeDasharray={texture.dash ? '2.5 2.5' : undefined}
			className={LINE_INK}
		/>
	)
}

/**
 * One texture tile: the slot's hue wash under its hatch, as a `<pattern>` that
 * a fill reads by `id`. A rotated hatch turns the whole tiling. An unrotated
 * tile takes `shift`, if any, to place its mark.
 *
 * @internal
 */
function patternTile(id: string, color: ChartColorSlot, shift?: string): ReactNode {
	const texture = textureFor(color)

	return (
		<pattern
			key={id}
			id={id}
			patternUnits="userSpaceOnUse"
			width={TILE}
			height={TILE}
			patternTransform={texture.transform ?? shift}
		>
			{/* The hue wash reads as the series color normally, dropping to the
			    system background under forced colors so the hatch stays legible. */}
			<rect
				width={TILE}
				height={TILE}
				className={cn(
					k.series[color].fill,
					'forced-color-adjust-none',
					'forced-colors:fill-[Canvas]',
				)}
			/>

			{hatch(texture)}
		</pattern>
	)
}

/**
 * The tile of the track behind the bars: the diagonal hatch of the first slot,
 * in the neutral ink of the track, with no wash under it. The grid shows
 * through between the lines.
 *
 * @internal
 */
export function TrackTile({ id }: { id: string }) {
	return (
		<pattern
			id={id}
			patternUnits="userSpaceOnUse"
			width={TILE}
			height={TILE}
			patternTransform={TEXTURES[0]?.transform}
		>
			<path d={TEXTURES[0]?.d} fill="none" strokeWidth={STROKE} className={cn(k.barTrack.hatch)} />
		</pattern>
	)
}

/** One tile to define: the slot and the scoped `id` the marks reference. @internal */
type ChartPatternEntry = { color: ChartColorSlot; id: string }

/**
 * The `<defs>` block of texture tiles: one per distinct slot in use, a hue
 * wash under the slot's hatch. Mounted inside the chart SVG; a mark fills from a
 * tile by its `id`.
 *
 * @internal
 */
export function ChartPatternDefs({ entries }: { entries: ChartPatternEntry[] }) {
	if (entries.length === 0) return null

	return (
		<defs data-slot="chart-patterns">{entries.map(({ color, id }) => patternTile(id, color))}</defs>
	)
}

/** The legend swatch's texture-overlay viewBox: a small tile over the color key. @internal */
const SWATCH_BOX = 12

/**
 * Shifts the swatch's tile so a centered mark (the axis-aligned lines and the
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

/**
 * The ink class of a swatch whose mark keeps its hue under forced colors
 * (`k.legend.ink`), by its variant. An outline key draws a border, which forced
 * colors already ink, so it takes none.
 *
 * @internal
 */
export function keptInk(variant: 'solid' | 'dashed' | 'outline' | undefined): string | undefined {
	if (variant === 'outline') return undefined

	return variant === 'dashed' ? k.legend.ink.dashed : k.legend.ink.solid
}

/** The fields of a series that its {@link ChartSwatch} mirrors. @internal */
export type ChartSwatchKey = {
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
export function ChartSwatch({
	swatch,
	swatchClass,
	swatchColor,
	color,
	dashed = false,
	hollow = false,
	inked = false,
	orientation,
	active,
}: ChartSwatchKey & {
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
				color={swatchClass}
				style={swatchColor ? { color: swatchColor } : undefined}
				className={cn((swatch === 'line' || inked) && keptInk(variant), k.legend.off.key)}
			/>
		)
	}

	// The overlay rides inside the swatch box, keeping the swatch's DOM slot; it
	// shows on screen only when the prop is on, else waits for forced colors and
	// print, where the legend's color key collapses to one system color.
	return (
		<Swatch
			shape="square"
			color={swatchClass}
			className={cn('relative overflow-hidden', k.legend.off.key)}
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
					{patternTile(id, color, `translate(${SWATCH_TILE_SHIFT} ${SWATCH_TILE_SHIFT})`)}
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

/** The inline style carrying a mark's tile fill, read by {@link textureClass}. @internal */
export function textureStyle(fill: string | undefined): CSSProperties | undefined {
	return fill ? ({ '--chart-fill': fill } as CSSProperties) : undefined
}

/**
 * Fill classes for a textured mark. The tile fill wins with `!` over the slot's
 * color class: always when `active`, else only under forced colors and print.
 * There the color channel is already gone. `forced-color-adjust-none` keeps
 * the browser from overriding the tile fill with a system color.
 *
 * @internal
 */
export function textureClass(active: boolean, fill: string | undefined): string | false {
	if (!fill) return false

	return active
		? 'forced-color-adjust-none fill-(--chart-fill)!'
		: 'forced-color-adjust-none forced-colors:fill-(--chart-fill)! print:fill-(--chart-fill)!'
}
