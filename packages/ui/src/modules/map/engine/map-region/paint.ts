/**
 * The region layer's paint table (what color and class each category resolves
 * to) and the input shape every layer draws it through. A
 * county atlas shares a handful of paints across thousands of regions, so this
 * runs per category and the layers read it per region. Both the base tree and
 * the lit copies above it read this one resolution. The two can therefore never
 * paint the same category differently. {@link MapRegionLayer} is here for the same
 * reason: it is what those layers hold in common, so it has one author.
 *
 * React-free, so the paint rules are testable without mounting a layer.
 */

import { cn } from '../../../../core/cn'
import { k } from '../../../../recipes/kata/map'
import { contrastRatio } from '../../../../utilities/contrast'
import type { MapCategoryMeta, MapReadoutPaint } from './category'
import { activeCategory, categoryLegendId, paintColor, paintFill } from './category'

/**
 * The color wash's transition classes under `animate`; static maps color without
 * one. The duration step is `REGION_FADE`'s. A region that mounts in the entry
 * window of its layer washes in from the neutral ({@link k.entry.region.wash}).
 * A legend toggle's hold (`useMapToggle`) waits for these transitions to land.
 * Under `animate={true}` every region washes at once. Thus the reveal and a
 * later toggle play on the same tempo, and no region carries a timing of its
 * own. Under `animate="sweep"` the reveal alone delays each region, and a later
 * toggle washes at once.
 */
const WASH = 'transition-colors duration-400 ease-out motion-reduce:transition-none'

/** One category's resolved region paint, shared by every region in the category. @internal */
type RegionPaint = {
	/** The emphasis / toggle group the region belongs to, `null` when inactive. */
	groupId: string | null
	/**
	 * The `fill` attribute: the color of a numeric bin, a raw color, or the pattern URL of a striped
	 * category. `undefined` for a class fill.
	 */
	fillColor: string | undefined
	/** The path's classes. */
	className: string
	/**
	 * The path's classes for a region that takes no click on a clickable layer:
	 * the hover emphasis only where the region carries data, and the default
	 * cursor. The same as {@link className} on a layer that takes no click.
	 */
	disabledClassName: string
	/** The fill classes of a text on the region. */
	label: string
	/** The classes of the outline a legend emphasis draws on the region ({@link emphasisOutline}). */
	outline: string
}

/** Every category's paint plus the no-data neutral. @internal */
type ResolvedRegionPaints = { byCategory: RegionPaint[]; none: RegionPaint }

/**
 * What either region layer draws from: the geometry, each region's category,
 * and the table those two resolve a paint through. Held here rather than on one
 * layer. The base tree and the lit copies above it draw the same regions from
 * the same table. Their inputs must not drift apart.
 *
 * @internal
 */
export type MapRegionLayer = {
	/** Region path ds, index-aligned with the features; `null` draws nothing. */
	paths: (string | null)[]
	/** Each region's category index, `null` for the neutral no-data fill. */
	regionCategory: (number | null)[]
	/** The paint table {@link MapRegions} resolves once for both layers. */
	paints: ResolvedRegionPaints
}

/** The pole that contrasts more with a color, as the inks of the kata key it. */
type Pole = 'dark' | 'light'

/** A `light-dark(…)` of two colors, which can each be a function such as `rgb(…)`. */
const LIGHT_DARK = /^light-dark\(\s*([^(),]+(?:\([^)]*\))?)\s*,\s*([^(),]+(?:\([^)]*\))?)\s*\)$/i

/**
 * The pole that contrasts more with a CSS color: `dark` on a light fill, and
 * `light` on a dark one.
 *
 * @throws If {@link contrastRatio} cannot parse the color.
 */
function contrastPole(color: string): Pole {
	return contrastRatio(color, 'black') >= contrastRatio(color, 'white') ? 'dark' : 'light'
}

/**
 * The classes of an ink that contrasts with a CSS color in each mode. A
 * `light-dark(…)` color has a pole for each mode. `undefined` for a color that
 * {@link contrastRatio} cannot parse. A stop and a raw color pass through
 * verbatim, so a CSS color name can reach here.
 */
function poleInk(
	color: string,
	ink: { base: Record<Pole, string>; dark: Record<Pole, string> },
): string[] | undefined {
	const [, light, dark] = LIGHT_DARK.exec(color) ?? []

	try {
		return light === undefined || dark === undefined
			? [ink.base[contrastPole(color)]]
			: [ink.base[contrastPole(light)], ink.dark[contrastPole(dark)]]
	} catch {
		return undefined
	}
}

/**
 * The outline classes for a lit region's fill. The fill of a numeric bin or of
 * a raw color is a CSS color, so the outline takes the pole of greater contrast
 * with it ({@link poleInk}). A class fill (a categorical slot) takes the
 * selection ink. So does a color with no pole, such as the soft tone or the tint
 * of a raw color.
 *
 * @internal
 */
export function emphasisOutline(fillColor: string | undefined): string {
	const ink = fillColor === undefined ? undefined : poleInk(fillColor, k.region.emphasized)

	return cn(...(ink ?? k.selected))
}

/** The ink of a text on a region: the one that holds its contrast over the fill. */
function labelInk(paint: MapReadoutPaint | null): readonly string[] {
	const { label } = k.region

	if (paint === null) return label.ground

	// The stripes are narrow, so the text reads on the first color.
	if (paint.kind === 'stripes') return paint.first.label

	if (paint.kind === 'class') return paint.label

	return paint.label ?? poleInk(paint.color, label.bin) ?? label.ground
}

/**
 * The `id` of the stripe pattern of the category at `index`, under the layer's
 * own `base`. The pattern defs and the region fills read this one spelling.
 *
 * @internal
 */
export function stripePatternId(base: string, index: number): string {
	return `${base}-stripes-${index}`
}

/**
 * One category's paint. `shown` is the category while the legend shows it
 * ({@link activeCategory}), and `null` for no-data and for a toggled-off
 * category. The toggle / emphasis key is the category's stable value
 * ({@link categoryLegendId}), not its index. A reorder or removal therefore
 * can't re-point a hidden or emphasized entry at a different category. The
 * neutral fill covers `null`. A striped category fills from its pattern, which
 * `pattern` names.
 *
 * @internal
 */
function categoryPaint(
	shown: MapCategoryMeta | null,
	pattern: string | undefined,
	animate: boolean,
	clickable: boolean,
): RegionPaint {
	const active = shown !== null

	const applied = active ? shown.paint : null

	// The neutral is the layer's own fallback rather than a paint's, so it stays
	// beside the projection rather than inside it.
	const fillClass = applied === null ? k.region.empty : paintFill(applied)

	const color = applied === null ? undefined : paintColor(applied)

	// A pattern URL is no color the outline can measure, so the outline reads
	// the CSS color alone, and a striped region takes the slot ink.
	const fillColor = applied?.kind === 'stripes' ? `url(#${pattern})` : color

	const base = [
		...(fillClass ?? []),
		...k.region.border,
		...(animate ? [WASH, ...k.entry.region.wash] : []),
	]

	// The hover emphasis normally marks a region carrying data. On a clickable
	// layer every region answers a click (a no-data one included), so it reads
	// as the target it is. A disabled region answers no click, so only its data
	// earns the emphasis.
	const className = cn(...base, (active || clickable) && k.region.hover)

	return {
		groupId: active ? categoryLegendId(shown.value) : null,
		fillColor,
		label: cn(...labelInk(applied)),
		outline: emphasisOutline(color),
		className,
		disabledClassName: clickable
			? cn(...base, active && k.region.hover, k.region.disabled)
			: className,
	}
}

/**
 * Every category's paint plus the no-data neutral, resolved once for the whole
 * layer. A county atlas shares a handful of paints across thousands of regions.
 * The class joins and paint lookups therefore run per category, not per
 * region. `patternBase` is the layer's own prefix for the stripe pattern ids
 * ({@link stripePatternId}).
 *
 * @internal
 */
export function resolveRegionPaints(
	categories: MapCategoryMeta[],
	patternBase: string,
	hidden: ReadonlySet<string>,
	animate: boolean,
	clickable: boolean,
): ResolvedRegionPaints {
	return {
		byCategory: categories.map((_, index) =>
			categoryPaint(
				activeCategory(index, categories, hidden),
				stripePatternId(patternBase, index),
				animate,
				clickable,
			),
		),
		none: categoryPaint(null, undefined, animate, clickable),
	}
}

/** The paint for the region at `index`, by its category, the neutral where nothing matches. @internal */
export function regionPaint(
	paints: ResolvedRegionPaints,
	regionCategory: (number | null)[],
	index: number,
): RegionPaint {
	const category = regionCategory[index] ?? null

	return (category === null ? undefined : paints.byCategory[category]) ?? paints.none
}
