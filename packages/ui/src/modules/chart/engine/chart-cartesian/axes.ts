/**
 * The value axes of a cartesian chart: the domain inputs, the formatters, and
 * the title of each value axis. It also holds the grid positions, and the
 * value-axis position of each reference line. It holds no React, so the axis
 * math is unit-testable in isolation.
 */

import { compactTickFormat, readoutFormat, tickFormat } from '../../../../utilities/format-number'
import type { ChartCartesianAxesOptions, ChartValueAxisId } from '../chart-axes/schema'
import type { CartesianLayout, ChartValueAxisInput } from '../chart-layout'
import type { ChartReferenceLine } from '../chart-reference'
import { categoryRows, isCallout, isCategoryReference } from '../chart-reference'
import type { BandScale, ValueScale } from '../chart-scale'
import { bandBoundaries } from '../chart-scale'
import type { SeriesMeta } from '../chart-series'
import type { CartesianChartProps } from '../types'
import type { StackMode } from './stack'
import { stackEdges } from './stack'

/**
 * The spacing of each value axis: its `scale`, else linear. A stacked chart
 * keeps every axis linear: on a log axis the length of a stacked segment does
 * not show its value.
 *
 * @internal
 */
export function axisScales(
	axes: Partial<ChartCartesianAxesOptions>,
	stack: StackMode,
): Record<ChartValueAxisId, 'linear' | 'log'> {
	const spacing = (axis: ChartValueAxisId) =>
		!stack && axes[axis]?.scale === 'log' ? 'log' : 'linear'

	return { y: spacing('y'), y2: spacing('y2') }
}

/**
 * One axis's domain candidates: its visible series' values, plus the reference
 * values bound to it. Where stacked, those values are the per-category stack
 * sums. The references fold in the way min / max pins do, so an off-data target
 * line stays inside the frame.
 * A reference toggled off through its chip drops out with the series switched
 * off beside it, so the axis rescales to what is still drawn. A log axis takes
 * no value at or below zero, which it cannot place.
 *
 * @internal
 */
function domainValuesFor<T>(args: {
	axis: ChartValueAxisId
	visible: SeriesMeta[]
	stack: StackMode
	data: T[]
	references: ChartReferenceLine[] | undefined
	referenceHidden: ReadonlySet<number>
	log: boolean
}): number[] {
	const { axis, visible, stack, data, references, referenceHidden, log } = args

	const bound = visible.filter((meta) => meta.axis === axis)

	// Stacked charts scale to the edges their columns draw; every other chart
	// scales to the individual values. One array takes each value and reference,
	// with no copy for each series.
	const values = stack && bound.length > 0 ? stackEdges(bound, data.length, stack) : []

	if (!stack) {
		for (const meta of bound) {
			for (const value of meta.values) if (value !== null) values.push(value)
		}
	}

	references?.forEach((line, index) => {
		if (isCategoryReference(line) || referenceHidden.has(index)) return

		if ((line.axis ?? 'y') === axis) values.push(line.value)
	})

	return log ? values.filter((value) => value > 0) : values
}

/** The per-axis layout inputs resolved from the chart props. @internal */
export type ResolvedValueAxes = {
	value?: ChartValueAxisInput
	value2?: ChartValueAxisInput
	/** The category axis's title, gated on the tier affording a title band. */
	bandTitle?: string
}

/**
 * Resolves both value axes from the `axes` config and the frame's tier budget:
 *
 * - Each axis's domain candidates and pins.
 * - Its `format`, winning over the chart's `formatValue`.
 * - Its tick formatter.
 * - Its title.
 *
 * The tick labels take the compact default in a narrow frame (`compact`):
 * locale compact notation (`48.2K`, `1.25M`), where a full-format label would
 * crowd the plot. Each tick label keeps the digits of the tick step, so two
 * ticks never read the same. The readout is never compact, so a gutter stays
 * cheap without coarsening the numbers a reader opens the tooltip for
 * ({@link axisReadoutFormat}). An explicit `format` / `formatValue` overrides
 * both. Titles resolve only when the tier affords them (`axisTitles`), so a
 * narrow frame reserves no title band.
 *
 * @internal
 */
export function resolveValueAxes<T>(
	props: Pick<CartesianChartProps<T>, 'formatValue' | 'references'>,
	axes: Partial<ChartCartesianAxesOptions>,
	visible: SeriesMeta[],
	stack: StackMode,
	data: T[],
	referenceHidden: ReadonlySet<number>,
	compact: boolean,
	axisTitles: boolean,
	locale: string | undefined,
): ResolvedValueAxes {
	// The tick labels take the compact default in a narrow frame. An explicit
	// per-axis or chart formatter wins. The defaults write numbers in the ambient
	// locale, as the band axis writes dates.
	const tickDefault = compact ? compactTickFormat(locale) : tickFormat(locale)

	const scales = axisScales(axes, stack)

	// The layout input of one axis, and whether something binds to it: a visible
	// series, a reference, or a domain pin.
	const resolve = (axis: ChartValueAxisId) => {
		const own = axes[axis]

		const input: ChartValueAxisInput = {
			domainValues: domainValuesFor({
				axis,
				visible,
				stack,
				data,
				references: props.references,
				referenceHidden,
				log: scales[axis] === 'log',
			}),
			min: own?.min,
			max: own?.max,
			integer: own?.integer,
			scale: scales[axis],
			format: own?.format ?? props.formatValue ?? tickDefault,
			title: axisTitles ? own?.title : undefined,
		}

		const binds =
			input.domainValues.length > 0 ||
			visible.some((meta) => meta.axis === axis) ||
			input.min !== undefined ||
			input.max !== undefined

		return { input, binds }
	}

	const y = resolve('y')

	const y2 = resolve('y2')

	// The y2 axis exists only while something binds to it, so a single-axis chart
	// never reserves the gutter. The y axis stands down the same way once
	// everything binds y2. With no y2 axis it stays on as the default home, so a
	// domain pin on an empty chart still frames its value axis.
	return {
		value: !y2.binds || y.binds ? y.input : undefined,
		value2: y2.binds ? y2.input : undefined,
		bandTitle: axisTitles ? axes.x?.title : undefined,
	}
}

/**
 * The readout formatter of both value axes: the tooltip, the hidden table, and
 * the reference rules. An explicit per-axis or chart formatter wins. Else the
 * readout default writes the number in the ambient locale, never compact.
 *
 * The readout formatter is apart from {@link resolveValueAxes}, because its
 * inputs are only the two formatters and the locale. A reference toggle or a
 * compact tier change then keeps the formatter, and the readout that it builds.
 *
 * @param yFormat - The formatter of the `y` axis: its `format`, else the chart's `formatValue`.
 * @param y2Format - The formatter of the `y2` axis, resolved the same way.
 * @internal
 */
export function axisReadoutFormat(
	yFormat: ((value: number) => string) | undefined,
	y2Format: ((value: number) => string) | undefined,
	locale: string | undefined,
): (value: number, axis: ChartValueAxisId) => string {
	const readoutDefault = readoutFormat(locale)

	const y = yFormat ?? readoutDefault

	const y2 = y2Format ?? readoutDefault

	return (value, axis) => (axis === 'y2' ? y2(value) : y(value))
}

/**
 * The grid positions along the value axis. Each axis contributes its ticks while
 * its `grid` flag holds, so one hairline layer serves both axes. `y` is on by
 * default, and `y2` stands in only when no `y` scale resolves. `grid` stands the
 * whole layer down for `axes={false}`, and at spark, where the value ticks are
 * already gone.
 *
 * @internal
 */
export function buildGrid(
	axes: Partial<ChartCartesianAxesOptions>,
	layout: CartesianLayout,
	grid: boolean,
): number[] {
	if (!grid) return []

	const yGrid = (axes.y?.grid ?? true) && layout.valueScale !== null

	const y2Grid = (axes.y2?.grid ?? layout.valueScale === null) && layout.value2Scale !== null

	// De-duplicated: two independent scales can land ticks on one position
	// (both domains' floors map to the plot edge) and one hairline is enough.
	return [
		...new Set([
			...(yGrid ? layout.valueTicks.map((tick) => tick.at) : []),
			...(y2Grid ? layout.value2Ticks.map((tick) => tick.at) : []),
		]),
	]
}

/**
 * The band-axis divider positions (one per boundary between adjacent rows, none
 * at the ends) when the category axis sets a `separator`. Gated by the same tier
 * grid switch as the value grid, so the dividers stand down together with the
 * rest of the chrome at spark. Empty otherwise.
 *
 * @internal
 */
export function buildCategoryGrid(
	axes: Partial<ChartCartesianAxesOptions>,
	layout: CartesianLayout,
	count: number,
	grid: boolean,
): number[] {
	if (!(axes.x?.separator && grid)) return []

	return bandBoundaries(layout.band, count)
}

/**
 * Each reference line's value-axis position, projected through its own axis's
 * scale. It is index-aligned to the prop, so a keyboard stop maps back to the
 * rule {@link ChartReferenceLines} draws for it. A non-finite value, an axis
 * with no resolved scale, a rule toggled off through its legend chip, or a
 * category rule ({@link buildCategoryReferences}) holds its slot with `null`. It draws no rule, and offers no stop.
 *
 * A value outside its scale's domain holds `null` too. The value folds into the
 * domain, so only a pinned `min` or `max` leaves it out, and the scale would
 * clamp its rule onto the edge, where it reads as the pin. The legend chip and
 * the visually-hidden list still name it.
 *
 * @internal
 */
export function buildReferences(
	references: ChartReferenceLine[] | undefined,
	scales: Record<ChartValueAxisId, ValueScale | null>,
	hidden: ReadonlySet<number>,
): (number | null)[] {
	return (references ?? []).map((line, index) => {
		if (isCategoryReference(line)) return null

		const scale = scales[line.axis ?? 'y']

		if (!scale || hidden.has(index)) return null

		const [low, high] = scale.domain

		return line.value >= low && line.value <= high ? scale.map(line.value) : null
	})
}

/**
 * Each category reference line's band-axis position, aligned with the prop. A
 * rule marks the row of its category ({@link categoryRows}). On a chart that draws bars it sits
 * at the leading edge of the slot, between its category and the one before, so
 * it does not cut through a bar. Otherwise it sits at the band center, where
 * the line points are. A value rule, a callout, a category that no row carries,
 * or a rule toggled off through its legend chip holds its slot with `null`.
 *
 * @internal
 */
export function buildCategoryReferences(
	references: ChartReferenceLine[] | undefined,
	rawCategories: readonly unknown[],
	band: BandScale,
	bars: boolean,
	hidden: ReadonlySet<number>,
): (number | null)[] {
	if (!references?.some(isCategoryReference)) return []

	const rows = categoryRows(rawCategories)

	return references.map((line, at) => {
		const index =
			isCategoryReference(line) && !isCallout(line) ? rows.get(line.category) : undefined

		if (index === undefined || hidden.has(at)) return null

		return bars ? band.center(index) - band.step / 2 : band.center(index)
	})
}
