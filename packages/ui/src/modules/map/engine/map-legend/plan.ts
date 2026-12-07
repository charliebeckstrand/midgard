/**
 * The map's legend resolution, kept off {@link MapPlat} so the component stays
 * a thin assembly. It decides whether the legend shows, where it sits, and
 * whether the binned switchboard or the continuous range bar paints it. Pure:
 * every input arrives resolved, so the rules are testable without a frame.
 */

import type { Orientation } from '../../../../types/orientation'
import type { Size } from '../../../../utilities/size'
import type { LegendBandBreakpoint } from '../../../chart/engine/chart-legend/band'
import type { ChartRangeLegendOptions } from '../../../chart/engine/chart-legend/range'
import { rangeLegendBeside, resolveRangeLegend } from '../../../chart/engine/chart-legend/range'
import type { RangeScale } from '../../../chart/engine/chart-legend/range-legend'
import { legendAside, legendVisible } from '../../../chart/engine/chart-legend/schema'
import type { MapLegendPlacement } from '../types'

/**
 * The map's `legend` prop:
 *
 * - The switchboard's boolean / placement.
 * - The `'range'` discriminator that swaps in the continuous scale bar.
 * - The object form `{ placement }` naming that bar's placement.
 *
 * It shares the object form `{ placement }` with the heatmap's `legend` prop.
 * On the map, `'range'` or the object form selects the bar. A boolean or a
 * placement selects the switchboard.
 */
export type MapLegendInput = boolean | MapLegendPlacement | MapRangeLegendInput

/**
 * The forms that ask for the continuous scale bar rather than the binned
 * switchboard: the discriminator, and the object form that places the bar.
 *
 * Named so the two readers of the distinction cannot drift. {@link
 * isRangeLegend} narrows to it, and the region-data union subtracts it to state
 * that only the numeric branch can paint one.
 *
 * @internal
 */
export type MapRangeLegendInput = 'range' | ChartRangeLegendOptions

/**
 * Whether a `legend` prop asks for the continuous range bar rather than the
 * binned switchboard. Shared with the region-data union, which holds the bar a
 * numeric-mode form. One rule says what counts as a range request. The type
 * that refuses it and the resolver that draws it can therefore never disagree.
 *
 * A predicate rather than a boolean. The caller that has to drop a range
 * request is left holding the switchboard forms alone, rather than a cast.
 *
 * @internal
 */
export function isRangeLegend(legend: MapLegendInput | undefined): legend is MapRangeLegendInput {
	if (legend === 'range') return true

	// The only object form is the range config, so any object asks for the bar.
	return typeof legend === 'object'
}

/**
 * Whether the switchboard's box mounts. The chart's {@link legendVisible} rule
 * decides it: an explicit value forces the legend, and by default it shows for
 * two or more entries. One entry names one color, and a key with one color
 * tells nothing apart. A range request that falls to the switchboard forces it
 * as `true` does.
 *
 * The count is the categories and the overlay entries together. Overlay
 * entries register from the client, so the caller counts them before they
 * register ({@link MapLegendSwitchboard}). The box therefore mounts ahead of
 * registrations that land on the first commit. An overlay that registers
 * later can still show or hide the box.
 *
 * A legend entry that the reader switched off holds the default legend open,
 * whatever the count. Thus when the consumer drops the other entries, the
 * switch that brings the marks back stays.
 *
 * @internal
 */
function legendCanShow(
	legend: MapLegendInput | undefined,
	{ categoryCount, entryCount, switchedOff }: MapLegendSwitchboard,
): boolean {
	// A switched-off entry holds the default legend open: it is the one control
	// that can switch the marks of that entry on again.
	if (legend === undefined && switchedOff) return true

	return legendVisible(isRangeLegend(legend) ? true : legend, categoryCount + entryCount)
}

/**
 * The entries of the switchboard that {@link planLegend} counts.
 *
 * @internal
 */
type MapLegendSwitchboard = {
	/** The region categories. The range bar takes this count as its bins. */
	categoryCount: number
	/**
	 * The overlay entries: the entries that the overlay children give before
	 * any entry registers, then the registered entries. The first count holds
	 * the box steady on the server and on the first paint.
	 */
	entryCount: number
	/** A live legend entry is switched off. */
	switchedOff: boolean
}

/**
 * The switchboard legend's placement: the numeric (choropleth) mode reads on
 * the right by default. Categorical maps keep the centered bottom row, and an
 * explicit placement always wins. The range bar resolves its own placement
 * through {@link resolveRangeLegend}, so this only serves the switchboard.
 *
 * @internal
 */
function resolvePlacement(
	legend: MapLegendInput | undefined,
	numeric: boolean,
): MapLegendPlacement {
	if (typeof legend === 'string' && !isRangeLegend(legend)) return legend

	return numeric ? 'right' : 'bottom'
}

/** The scale the range bar reads, kept together so {@link planLegend} can gate on all of it at once. @internal */
type MapRangeScale = {
	colorRange: string[] | undefined
	valueExtent: [number, number] | null
	/** The class edges the regions are binned by under `'quantile'`; absent otherwise. */
	valueThresholds: number[] | undefined
	/** The format of the readout, which writes the endpoints of the bar too. */
	format: (value: number) => string
	colorName: string | undefined
	/** Each region's raw value: the bar's hover arrow marks the pointed one. */
	regionNumbers: (number | null)[]
	onFocus: (id: string | null) => void
}

/**
 * The resolved range bar: the shared scale the chart's slider takes, plus what
 * the map wires into it. Declared here rather than on the component, so the
 * engine owns the shape it builds and the view reads it. {@link MapRangeLegend}
 * takes this as its props.
 *
 * @internal
 */
export type MapLegendRange = RangeScale & {
	/** Each region's raw value (`null` = no data), feature-index aligned: the arrow marks the hovered region's. */
	regionNumbers: (number | null)[]
	/** Emphasizes a bin's regions (`null` clears); other regions dim while set: the filter. */
	onFocus: (id: string | null) => void
	/**
	 * The breakpoint from which a side bar stands beside the map: the map
	 * frame's `@lg`. `undefined` for a top or bottom bar, which lies flat.
	 */
	aside: LegendBandBreakpoint | undefined
	/** The measured axis the bar announces through `aria-orientation`. */
	orientation: Orientation
}

/**
 * The legend that shows at a side of the map: the switchboard `panel` or the
 * range `bar`. The frame gives each its own width of the rail.
 *
 * @internal
 */
export type MapLegendRail = 'panel' | 'bar'

/** What the map draws for its legend: whether it shows, where it sits, and the range bar in range mode. @internal */
type MapLegendPlan = {
	show: boolean
	placement: MapLegendPlacement
	/** The legend that shows at a side, or `null` when no legend shows or it is a band. */
	rail: MapLegendRail | null
	/** The continuous scale bar's resolved shape, or `null` for the binned switchboard. */
	range: MapLegendRange | null
	/**
	 * The measured axis of the switchboard, for `aria-orientation` and its arrow
	 * keys: vertical while a side panel stands beside the map, horizontal in a
	 * row. Under the map frame's `@lg`, a side panel stacks as a row.
	 */
	orientation: Orientation
}

/**
 * Resolves the map's legend against its measured box. The binned switchboard
 * takes the show rule of the chart and its own placement rule. The range bar (numeric mode,
 * `'range'` or the object form) resolves placement, orientation, and visibility
 * through the shared {@link resolveRangeLegend}. That bar sheds at the spark
 * tier.
 *
 * A side bar stands beside the map from the map frame's `@lg`. Below it, the bar
 * lies flat under the map, the way the frame stacks a side switchboard. CSS
 * draws that change, so the server and the first paint draw the final layout.
 * The choropleth's bar therefore behaves as the heatmap's does, at the
 * breakpoint of its own frame.
 *
 * @internal
 */
export function planLegend(
	legend: MapLegendInput | undefined,
	numeric: boolean,
	box: Size,
	switchboard: MapLegendSwitchboard,
	scale: MapRangeScale,
): MapLegendPlan {
	if (!(numeric && isRangeLegend(legend))) {
		const placement = resolvePlacement(legend, numeric)

		const show = legendCanShow(legend, switchboard)

		return {
			show,
			placement,
			rail: show && legendAside(placement) ? 'panel' : null,
			range: null,
			orientation: rangeLegendBeside(placement, box.width, 'right', 'lg')
				? 'vertical'
				: 'horizontal',
		}
	}

	const resolved = resolveRangeLegend(
		typeof legend === 'object' ? legend : undefined,
		box.width,
		box.height,
		'right',
		'lg',
	)

	// The direct value checks (not a precomputed boolean) narrow `colorRange` and
	// `valueExtent` inside the branch, so the range props type without an assertion.
	const range: MapLegendRange | null =
		resolved.show && scale.colorRange !== undefined && scale.valueExtent !== null
			? {
					colorRange: scale.colorRange,
					domain: scale.valueExtent,
					format: scale.format,
					label: scale.colorName,
					bins: switchboard.categoryCount,
					thresholds: scale.valueThresholds,
					regionNumbers: scale.regionNumbers,
					onFocus: scale.onFocus,
					aside: resolved.aside,
					orientation: resolved.orientation,
				}
			: null

	return {
		show: range !== null,
		placement: resolved.placement,
		rail: range !== null && legendAside(resolved.placement) ? 'bar' : null,
		range,
		orientation: resolved.orientation,
	}
}
