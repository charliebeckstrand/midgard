/**
 * Pure category plumbing for the map module:
 *
 * - Deriving the categorical series from the rows.
 * - Resolving slot paints in the fixed order.
 * - Matching each region to its row's category.
 *
 * The map's analogue of the chart module's series resolution, and the shape its
 * numeric twin (`value.ts`) emits too. The regions, the legend, the tooltip,
 * and the table therefore read either mode unchanged.
 */

import { cn } from '../../../../core/cn'
import { paletteSlot } from '../../../../plot/color/palette'
import type { MapSeriesColor } from '../../../../recipes/kata/map'
import { k } from '../../../../recipes/kata/map'
import type { DataKey, MapCategory, MapSwatchKey } from '../types'

/**
 * The class lists of one slot in one tone: `fill` for the region, `text` for
 * the `<Swatch>` currentColor.
 *
 * @internal
 */
export type MapSlotInk = { fill: string[]; text: string[]; label: readonly string[] }

/**
 * How a resolved category or bin paints its region and legend swatch. A
 * categorical slot carries Tailwind class lists from the CVD-validated palette
 * ({@link MapSlotInk}). A striped category carries the inks of its two slots: a
 * pattern in the region layer paints the region, and the swatch lays the second
 * ink over the first. A numeric choropleth bin carries a single CSS `color`
 * value from the consumer's `colorRange`. It applies as the region's `fill`
 * attribute, or the swatch's inline color.
 *
 * The projections below it are the map's half of what `plot/color/paint`
 * names for the union it mirrors from here, so no reader spells the
 * discriminant itself.
 *
 * @internal
 */
export type MapReadoutPaint =
	| ({ kind: 'class' } & MapSlotInk)
	| { kind: 'stripes'; first: MapSlotInk; second: MapSlotInk }
	| { kind: 'value'; color: string }

/**
 * The region fill a paint carries as a class, `undefined` for a bin. A bin's
 * color is a value the consumer's `colorRange` produced, and can only ride the
 * `fill` attribute.
 *
 * The raw list rather than a joined string, unlike the class of a swatch. Its
 * one reader spreads it into a wider `cn` alongside the layer's own tokens.
 *
 * @internal
 */
export function paintFill(paint: MapReadoutPaint): string[] | undefined {
	return paint.kind === 'class' ? paint.fill : undefined
}

/**
 * The key of a region in a paint. A categorical slot reads through its
 * currentColor class. A striped category reads through the class of its first
 * color, with the class of the second as its stripes. A bin reads through its
 * inline color ({@link paintColor}).
 *
 * @internal
 */
export function paintSwatch(paint: MapReadoutPaint): MapSwatchKey {
	if (paint.kind === 'value') return { shape: 'rect', color: paint.color }

	if (paint.kind === 'class') return { shape: 'rect', className: cn(...paint.text) }

	return { shape: 'rect', className: cn(...paint.first.text), stripes: cn(...paint.second.text) }
}

/**
 * A bin's own CSS color, `undefined` for a categorical slot. It is an
 * arbitrary value out of the consumer's ramp, so it can never become a class.
 * Every reader of it passes it as an inline style beside the class channel.
 *
 * @internal
 */
export function paintColor(paint: MapReadoutPaint): string | undefined {
	return paint.kind === 'value' ? paint.color : undefined
}

/**
 * One resolved category or bin: its match value, display label, and readout
 * paint. The slot a categorical entry took is spent building that paint and
 * kept nowhere. Nothing downstream asks which slot a category drew from, only
 * what it paints and what it is called.
 *
 * @internal
 */
export type MapCategoryMeta = {
	value: string
	label: string
	paint: MapReadoutPaint
}

/**
 * The legend toggle / emphasis key for a resolved category or bin: its stable
 * `value`, not its position. Keying on the value ties a toggled-off entry to
 * the same category when the resolved order shifts. That order shifts on a data
 * update reordering the first-appearance derivation, or a category dropping
 * out. A positional token would instead re-point at whatever now sits at that
 * index. A numeric bin's `value` is its index, so its key is unchanged.
 *
 * @internal
 */
export function categoryLegendId(value: string): string {
	return `category:${value}`
}

/**
 * The emphasis id a numeric bin answers to: what a range legend's `onProbe` bin
 * index means to {@link MapPlatProps.emphasis}.
 *
 * Public because a legend rendered OUTSIDE the plats it drives (one bar
 * standing for several maps) has to name the bin itself. The id scheme is this
 * module's to keep. A numeric bin's category value is its index, so this is
 * {@link categoryLegendId} over that.
 */
export function binEmphasisId(bin: number): string {
	return categoryLegendId(String(bin))
}

/**
 * The category that a region answers to: the entry at its category index, while
 * the legend shows it. `null` for a no-data region outside every group, and for
 * a region whose category is toggled off (`hidden` holds its
 * {@link categoryLegendId}).
 *
 * This is the one statement of the rule. The region fill keys the toggle and
 * emphasis group of each paint on it (`map-region/paint`). The plat's
 * pointed-mark gate and the region row of the tooltip read it too.
 *
 * @internal
 */
export function activeCategory(
	category: number | null | undefined,
	categories: MapCategoryMeta[],
	hidden: ReadonlySet<string>,
): MapCategoryMeta | null {
	const meta = category == null ? undefined : categories[category]

	return meta === undefined || hidden.has(categoryLegendId(meta.value)) ? null : meta
}

/** The inks of the slots, by the tone of a category. */
const inksByTone = { solid: k.series, soft: k.soft, tint: k.tint } satisfies Record<
	NonNullable<MapCategory['tone']>,
	Record<MapSeriesColor, Omit<MapSlotInk, 'label'>>
>

/**
 * The ink of one slot in one tone: the shared palette's, or the map's soft step
 * or tint.
 *
 * @internal
 */
function slotInk(color: MapSeriesColor, tone: MapCategory['tone'] = 'solid'): MapSlotInk {
	const ink = inksByTone[tone][color]

	return {
		fill: ink.fill,
		text: ink.text,
		label: tone === 'solid' ? k.series[color].label : k.region.label[tone],
	}
}

/**
 * The paint of one category: one slot, or stripes of two slots, in its tone.
 *
 * @internal
 */
function categoryPaint(category: MapCategory, color: MapSeriesColor): MapReadoutPaint {
	const first = slotInk(color, category.tone)

	if (category.stripes === undefined) return { kind: 'class', ...first }

	return { kind: 'stripes', first, second: slotInk(category.stripes, category.tone) }
}

/**
 * Resolves the region categories: the explicit list's order, labels, color
 * overrides, tones, and stripes win; omitted, categories derive from the rows
 * in first-appearance order. Slot colors follow the resolved order and hold
 * fixed when siblings toggle.
 *
 * @internal
 */
export function resolveCategories<T>(
	data: T[],
	categoryKey: DataKey<T>,
	explicit?: MapCategory[],
): MapCategoryMeta[] {
	const listed = explicit ?? deriveCategories(data, categoryKey)

	return listed.map((category, index) => {
		return {
			value: category.value,
			label: category.label ?? category.value,
			paint: categoryPaint(category, category.color ?? paletteSlot(index)),
		}
	})
}

/**
 * The categories a dataset carries, in the order of first appearance. A `Set`
 * keeps that order and drops each repeat in one pass over the rows.
 *
 * @internal
 */
function deriveCategories<T>(data: T[], categoryKey: DataKey<T>): MapCategory[] {
	const values = new Set(data.map((datum) => String(datum[categoryKey])))

	return [...values].map((value) => ({ value }))
}

/**
 * Matches each region to its category: the row of the region in `rows`
 * (`rowsByRegion`, `data.ts`) names the category, by index into the resolved
 * metas. `null` where no row or no listed category matches: the region draws in
 * the neutral no-data fill.
 *
 * @internal
 */
export function regionCategoryIndexes<T>(
	regionIds: string[],
	rows: ReadonlyMap<string, T>,
	categoryKey: DataKey<T>,
	categories: MapCategoryMeta[],
): (number | null)[] {
	// A value → index lookup built once, so matching a region is a Map hit
	// rather than a scan of the categories: linear in the regions, not
	// O(regions × categories), on the mount critical path.
	const indexByValue = new Map(categories.map((meta, index) => [meta.value, index]))

	return regionIds.map((id) => {
		const datum = rows.get(id)

		if (datum == null) return null

		return indexByValue.get(String(datum[categoryKey])) ?? null
	})
}
