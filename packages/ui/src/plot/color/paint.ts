/**
 * The Paint value model: what a resolved chart color *is* and how it applies
 * to a mark, swatch, or label (independent of what's being colored). A color
 * resolves to one of two kinds:
 *
 * - a palette *slot*, carrying the CVD-validated class lists applied through
 *   `className`;
 * - a *raw* CSS color (a hex, `oklch()`, or any value CSS accepts), carrying
 *   one inline value.
 *
 * The raw value applies as an SVG paint attribute, or a swatch's
 * `currentColor`. Every mark, swatch, and label paints both the same way by reading a
 * {@link PlotPaint} through the projections below.
 *
 * This is the categorical half of the plot's color system. Continuous color,
 * the range/bin scale heatmap and choropleth share, is the sequential
 * counterpart. It would join this namespace as `color/range`, and today it
 * lives in `utilities/color-scale`. Both would speak the same Paint value.
 */

import { cn } from '../../core/cn'
import type { ChartColorSlot } from '../../recipes/kata/chart'
import { k } from '../../recipes/kata/chart'
import { readableInk } from '../../utilities/contrast'

/** The mark classes for one palette slot: `stroke` / `fill` / `text` / `label` / `ink`. @internal */
export type SlotPaint = (typeof k.series)[ChartColorSlot]

/**
 * A chart color: a named palette slot rendered through the CVD-validated slot
 * classes. It can instead be a raw CSS color (a hex, `oklch()`, or any value
 * CSS accepts) applied inline. The generic input the whole color system resolves from:
 * series build {@link ChartSeriesColor} on it, and other colored elements can
 * do the same.
 *
 * @internal
 */
export type PlotColor = ChartColorSlot | (string & {})

/**
 * A resolved paint, mirroring the map module's `MapReadoutPaint`. A palette slot
 * carries the CVD-validated class lists, applied through `className`. A raw CSS
 * color carries one inline value, applied as an SVG paint attribute (`fill` /
 * `stroke`) or the swatch's `currentColor`, and absent for slots. One union, so
 * every mark, swatch, and label paints a slot and a raw color the same way. It
 * is the chart analogue of how a {@link ChartReferenceLine} already resolves.
 *
 * @internal
 */
export type PlotPaint =
	| ({ kind: 'slot'; slot: ChartColorSlot } & Pick<SlotPaint, 'stroke' | 'fill' | 'text' | 'ink'>)
	| { kind: 'raw'; color: string }

/**
 * Whether a color names a palette slot (rendered through the CVD-safe slot
 * classes) rather than a raw CSS color applied inline. `Object.hasOwn` so a
 * property name off `Object.prototype` (`'constructor'`, `'toString'`) can't pose
 * as a slot. Shared by the series marks and the reference lines.
 *
 * @internal
 */
function isSlot(color: string): color is ChartColorSlot {
	return Object.hasOwn(k.series, color)
}

/**
 * Resolves a chart color to its paint: a palette slot to its slot classes, any
 * other string to a raw CSS color applied inline.
 *
 * @internal
 */
export function resolvePaint(color: PlotColor): PlotPaint {
	if (isSlot(color)) {
		const { stroke, fill, text, ink } = k.series[color]

		return { kind: 'slot', slot: color, stroke, fill, text, ink }
	}

	return { kind: 'raw', color }
}

/** A mark's fill class for a slot, or `undefined` for a raw color, which fills through {@link rawColor}. @internal */
export function fillClass(paint: PlotPaint): string | undefined {
	return paint.kind === 'slot' ? cn(paint.fill) : undefined
}

/**
 * The fill class of SVG text on the chart surface for a slot, or `undefined` for
 * a raw color, which inks through {@link rawColor}. It is the slot's `ink`, which
 * clears the text contrast floor where the mark fill does not.
 *
 * @internal
 */
export function inkClass(paint: PlotPaint): string | undefined {
	return paint.kind === 'slot' ? cn(paint.ink) : undefined
}

/** A mark's stroke class for a slot, or `undefined` for a raw color, which strokes through {@link rawColor}. @internal */
export function strokeClass(paint: PlotPaint): string | undefined {
	return paint.kind === 'slot' ? cn(paint.stroke) : undefined
}

/** An HTML swatch's `currentColor` class for a slot, or `undefined` for a raw color, which inks through {@link rawColor}. @internal */
export function textClass(paint: PlotPaint): string | undefined {
	return paint.kind === 'slot' ? cn(paint.text) : undefined
}

/**
 * The ink of text set inside a mark in this paint: the white-first `label`
 * class of a slot, or for a raw color, white or black by contrast. A raw
 * color that the contrast parser cannot read takes white.
 *
 * @internal
 */
export function labelInk(paint: PlotPaint): { className?: string; fill?: string } {
	if (paint.kind === 'slot') return { className: cn(k.series[paint.slot].label) }

	try {
		return { fill: readableInk(paint.color, ['white', 'black']) }
	} catch {
		return { fill: 'white' }
	}
}

/**
 * A raw color for an inline SVG `fill` / `stroke` attribute (or a swatch's
 * `currentColor`), or `undefined` for a slot. A CSS class always wins over the
 * presentation attribute. A slot therefore paints through its class, and the
 * attribute is simply omitted.
 *
 * @internal
 */
export function rawColor(paint: PlotPaint): string | undefined {
	return paint.kind === 'raw' ? paint.color : undefined
}

/** The palette slot the texture tile keys off, or `null` for a raw color, which takes no tile. @internal */
export function paintSlot(paint: PlotPaint): ChartColorSlot | null {
	return paint.kind === 'slot' ? paint.slot : null
}

/** The area wash's opacity, sitting the fill under its line without muddying it. @internal */
export const AREA_FILL_OPACITY = 0.16
