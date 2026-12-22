import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../../core/cn'
import type { ChartColorSlot } from '../../../recipes/kata/chart'
import { k } from '../../../recipes/kata/chart'

/** The pattern tile edge, in `viewBox` units: the hatch repeats every `TILE`. @internal */
export const TILE = 8

/** Hatch stroke width and dot radius, sized so the tile reads as a fill, not a grid. @internal */
const STROKE = 1.3
const DOT = 1.6

/**
 * One slot's texture tile: a line path (`d`, optionally `dash`ed) under an
 * optional rotation of the whole tiling, or a centered dot.
 *
 * @internal
 */
type Texture = { transform?: string; d: string; dash?: boolean } | { transform?: never; dot: true }

/**
 * The line motifs. Each line runs on the center line of the tile. The pattern
 * clips its tile, so a line on the edge draws at half its width.
 */
const VERTICAL = `M${TILE / 2},0 V${TILE}`
const HORIZONTAL = `M0,${TILE / 2} H${TILE}`
const CROSS = `${VERTICAL} ${HORIZONTAL}`

/**
 * The turn of a whole tiling, in degrees. The shift after it puts the center of
 * a tile on the origin, so the diagonal of a square that starts there, such as
 * the legend swatch, holds a line.
 *
 * @internal
 */
function turned(degrees: number): string {
	return `rotate(${degrees}) translate(${-TILE / 2} ${-TILE / 2})`
}

/** The diagonal hatch: the first slot's tile, the fallback of an off-order slot, and the track. @internal */
const DIAGONAL = { transform: turned(45), d: VERTICAL } satisfies Texture

/**
 * The texture ladder, keyed to the categorical slot order: two hatch angles,
 * the axis-aligned lines, two crosses, then dots and a dashed diagonal. The
 * eight shapes are distinct enough that a series reads by its fill alone when
 * color can't carry it (forced-colors, print, severe CVD). The `zinc`
 * de-emphasis slot sits outside the order and falls back to the diagonal.
 *
 * @internal
 */
const TEXTURES: readonly Texture[] = [
	DIAGONAL,
	{ transform: turned(-45), d: VERTICAL },
	{ d: VERTICAL },
	{ d: HORIZONTAL },
	{ d: CROSS },
	{ transform: turned(45), d: CROSS },
	{ dot: true },
	{ ...DIAGONAL, dash: true },
]

/** The tile for a slot, by its place in the fixed order; off-order slots take the diagonal. @internal */
function textureFor(slot: ChartColorSlot): Texture {
	return TEXTURES[(k.order as readonly ChartColorSlot[]).indexOf(slot)] ?? DIAGONAL
}

/**
 * The ink of the motif over a tile's hue wash. White in both modes so it reads
 * as a streak across the 500/600 fills. `CanvasText` applies under forced
 * colors, where the wash drops to `Canvas` and the shape carries the identity.
 *
 * @internal
 */
const LINE_INK = cn('stroke-white', 'forced-color-adjust-none', 'forced-colors:stroke-[CanvasText]')
const DOT_INK = cn('fill-white', 'forced-color-adjust-none', 'forced-colors:fill-[CanvasText]')

/** The tile's motif: a dot, or the (optionally dashed) hatch lines. @internal */
function tileMotif(texture: Texture): ReactNode {
	if ('dot' in texture) {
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

/** Props for {@link ChartTextureTile}. @internal */
type ChartTextureTileProps = {
	/** The scoped `id` that a fill reads the tile by. */
	id: string
	/** The slot whose hue and texture the tile draws. */
	slot: ChartColorSlot
	/** The offset of an unrotated tile, in `viewBox` units, to place its motif. */
	shift?: number
}

/**
 * One texture tile: the slot's hue wash under its motif, as a `<pattern>` that a
 * fill reads by `id`. A rotated tile turns the whole tiling and ignores
 * `shift`.
 *
 * @internal
 */
export function ChartTextureTile({ id, slot, shift }: ChartTextureTileProps) {
	const texture = textureFor(slot)

	return (
		<pattern
			id={id}
			patternUnits="userSpaceOnUse"
			width={TILE}
			height={TILE}
			patternTransform={texture.transform ?? (shift ? `translate(${shift} ${shift})` : undefined)}
		>
			{/* The hue wash reads as the series color normally, dropping to the
			    system background under forced colors so the motif stays legible. */}
			<rect
				width={TILE}
				height={TILE}
				className={cn(
					k.series[slot].fill,
					'forced-color-adjust-none',
					'forced-colors:fill-[Canvas]',
				)}
			/>

			{tileMotif(texture)}
		</pattern>
	)
}

/**
 * The tile of the track behind the bars: the diagonal hatch in the neutral ink
 * of the track, with no wash under it. The grid shows through between the
 * lines.
 *
 * @internal
 */
export function ChartTrackTile({ id }: { id: string }) {
	return (
		<pattern
			id={id}
			patternUnits="userSpaceOnUse"
			width={TILE}
			height={TILE}
			patternTransform={DIAGONAL.transform}
		>
			<path d={DIAGONAL.d} fill="none" strokeWidth={STROKE} className={cn(k.barTrack.hatch)} />
		</pattern>
	)
}

/** One tile to define: the slot and the scoped `id` the marks reference. @internal */
type ChartTextureEntry = { slot: ChartColorSlot; id: string }

/**
 * The `<defs>` block of texture tiles: one per distinct slot in use. Mounted
 * inside the chart SVG; a mark fills from a tile by its `id`.
 *
 * @internal
 */
export function ChartTextureDefs({ entries }: { entries: ChartTextureEntry[] }) {
	if (entries.length === 0) return null

	return (
		<defs data-slot="chart-patterns">
			{entries.map(({ slot, id }) => (
				<ChartTextureTile key={id} id={id} slot={slot} />
			))}
		</defs>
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
