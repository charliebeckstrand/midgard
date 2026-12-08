/**
 * The series of a cartesian chart: each series resolved to its meta, and the
 * scale that each visible series draws through. It also sets the order in which
 * the legend and the tooltip list the series. It holds no React, so the series
 * math is unit-testable in isolation.
 */

import { paintSlot, rawColor, textClass } from '../../../../plot/color/paint'
import { seriesPaint } from '../../../../plot/color/palette'
import type { ResolvedLegend } from '../../../../plot/legend/schema'
import { legendVisible } from '../../../../plot/legend/schema'
import type { ChartValueAxisId } from '../chart-axes/schema'
import type { CartesianLayout } from '../chart-layout'
import type { ChartLegendItem } from '../chart-legend/legend'
import type { ChartOrientation } from '../chart-orientation'
import type { ValueScale } from '../chart-scale'
import type { SeriesMeta } from '../chart-series'
import { seriesValues } from '../chart-series'
import type { ChartSeries } from '../types'
import { resolveStackAxis } from './stack'

/** Every series resolved to its meta: label, paint, swatch, values, and axis binding. @internal */
export function seriesMetas<T>(
	data: T[],
	series: ChartSeries<T>[],
	swatch: (series: ChartSeries<T>, index: number) => SeriesMeta['swatch'],
	stack: boolean,
): SeriesMeta[] {
	const stackAxis = resolveStackAxis(series)

	return series.map((entry, index) => {
		const paint = seriesPaint(entry, index)

		return {
			index,
			label: entry.yName ?? entry.yKey,
			paint,
			slot: paintSlot(paint),
			swatch: swatch(entry, index),
			values: seriesValues(data, entry.yKey),
			// A stack reads as one part-to-whole column, so every series binds to the
			// stack's one axis rather than splitting segments across two domains.
			axis: stack ? stackAxis : (entry.axis ?? 'y'),
			dashed: entry.dashed,
		}
	})
}

/**
 * The visible series as the marks draw them: on a log axis, each value at or
 * below zero becomes a gap, since the axis has no place for it. The readout
 * reads the series as they are, so the tooltip and the data table still show
 * those values. A series with nothing to drop keeps its identity, and so does
 * the list when no axis is a log axis.
 *
 * @param scales - The spacing of each value axis ({@link axisScales}).
 * @internal
 */
export function plottedSeries(
	visible: SeriesMeta[],
	scales: Readonly<Record<ChartValueAxisId, 'linear' | 'log'>>,
): SeriesMeta[] {
	if (scales.y !== 'log' && scales.y2 !== 'log') return visible

	const placeable = (value: number | null) => value === null || value > 0

	return visible.map((meta) =>
		scales[meta.axis] === 'log' && !meta.values.every(placeable)
			? { ...meta, values: meta.values.map((value) => (placeable(value) ? value : null)) }
			: meta,
	)
}

/** One visible series resolved to the scale and baseline it draws through. @internal */
export type DrawnSeries = {
	meta: SeriesMeta
	/** The series' own axis's scale, never `null`; an unresolved series drops out instead. */
	scale: ValueScale
	/** The zero position on that scale, where the series' bars grow from. */
	baseline: number
}

/**
 * The visible series paired with the scale and baseline each draws through. A
 * series reads its own axis's scale, the stack's one shared side when `stacked`.
 * One whose scale never resolved drops out, since it can take no marks. The mark
 * geometry, fills, and value labels all derive from this
 * one list so their indices stay aligned.
 *
 * @internal
 */
export function drawnSeries(
	visible: SeriesMeta[],
	layout: Pick<CartesianLayout, 'valueScale' | 'value2Scale' | 'baseline' | 'value2Baseline'>,
): DrawnSeries[] {
	// A stacked chart already carries one shared axis on every meta (`seriesMetas`
	// binds them all to the stack side), so each series reads its own `meta.axis`
	// whether stacked or grouped; no separate stack branch is needed.
	return visible.flatMap((meta) => {
		const scale = meta.axis === 'y2' ? layout.value2Scale : layout.valueScale

		const baseline = meta.axis === 'y2' ? layout.value2Baseline : layout.baseline

		return scale ? [{ meta, scale, baseline }] : []
	})
}

/**
 * Per-series projection callbacks for `barMarks`, read off the drawn list so
 * each bar series maps and grows through its own axis's scale. `fallback`
 * answers an index past the list, which the geometry never emits marks for.
 *
 * @internal
 */
export function barProjection(drawn: DrawnSeries[], fallback: number) {
	return {
		map: (value: number, index: number) => {
			const entry = drawn[index]

			return entry ? entry.scale.map(value) : value
		},
		baseline: (index: number) => drawn[index]?.baseline ?? fallback,
	}
}

/**
 * Where each series' latest finite value sits on its own value axis, by series
 * index: `0` at the lowest value that any series on that axis carries, `1` at
 * the highest. The latest value is the position at the right edge, where the
 * eye reads a line's order. A trailing gap falls back to the last real value,
 * and an all-null series has none, so it sinks with negative infinity.
 *
 * The extent counts the hidden series too, so a legend toggle moves no switch.
 * On one axis the place keeps the order of the raw values. Across `y` and `y2`
 * it compares where the lines end, not two numbers on different scales.
 *
 * @internal
 */
function latestPlaces(metas: SeriesMeta[]): Map<number, number> {
	const extents = new Map<ChartValueAxisId, [number, number]>()

	for (const meta of metas) {
		for (const value of meta.values) {
			if (value == null) continue

			const [low, high] = extents.get(meta.axis) ?? [value, value]

			extents.set(meta.axis, [Math.min(low, value), Math.max(high, value)])
		}
	}

	return new Map(
		metas.map((meta) => {
			const latest = meta.values.findLast((value) => value != null)

			const [low, high] = extents.get(meta.axis) ?? [0, 0]

			if (latest == null) return [meta.index, Number.NEGATIVE_INFINITY]

			return [meta.index, high === low ? 0.5 : (latest - low) / (high - low)]
		}),
	)
}

/**
 * The metas in legend order. With `byValue` set, they sort by their
 * {@link latestPlaces}, highest first: the marks' visible top-to-bottom order.
 * Equal or all-null series fall back to the caller's order, so the sort stays
 * stable. Else the caller's series order stays untouched. The sort runs on a
 * copy, so the list the scales and marks read keeps its series order.
 *
 * @param metas - The series to order.
 * @param byValue - Whether to sort by place.
 * @param all - Every series, hidden ones included, that the places measure against.
 * @internal
 */
function orderLegend(
	metas: SeriesMeta[],
	byValue: boolean | undefined,
	all: SeriesMeta[] = metas,
): SeriesMeta[] {
	if (!byValue) return metas

	const places = latestPlaces(all)

	const place = (meta: SeriesMeta) => places.get(meta.index) ?? Number.NEGATIVE_INFINITY

	return metas.toSorted((a, b) => place(b) - place(a) || a.index - b.index)
}

/**
 * The series indices the tooltip lists its rows in, so the hover readout reads
 * top-to-bottom in the marks' own visible order. The readout itself stays in the
 * caller's series order for the hidden data table; this reorders only the
 * display. A vertical stack piles the first series at the bottom, so its rows
 * reverse and the top segment reads first. A horizontal stack runs first-to-last
 * left to right, and keeps the series order. Off a stack the rows take the
 * legend's own {@link orderLegend} order. Overlapping lines therefore read in
 * their drawn value order, and the tooltip agrees with the legend.
 *
 * @internal
 */
export function orderReadout(
	visible: SeriesMeta[],
	stacked: boolean,
	orientation: ChartOrientation,
	byValue: boolean | undefined,
	all: SeriesMeta[] = visible,
): number[] {
	if (stacked && orientation === 'vertical') return visible.map((meta) => meta.index).reverse()

	return orderLegend(visible, byValue, all).map((meta) => meta.index)
}

/** The fields of a series that its legend entry reads. @internal */
type LegendSeries = Pick<SeriesMeta, 'index' | 'label' | 'paint' | 'swatch' | 'dashed'>

/**
 * One series' legend entry: its label, and a swatch in its paint. A palette
 * slot also names the texture tile, so a textured swatch mirrors the mark. A
 * raw color carries no tile, and inks through `swatchColor`. The cartesian
 * charts and the scatter share it.
 *
 * @internal
 */
export function toLegendItem(meta: LegendSeries): ChartLegendItem {
	return {
		index: meta.index,
		label: meta.label,
		swatchClass: textClass(meta.paint) ?? '',
		swatchColor: rawColor(meta.paint),
		swatch: meta.swatch,
		dashed: meta.dashed,
		color: paintSlot(meta.paint) ?? undefined,
	}
}

/**
 * The legend entries: on request, or by default once a second entry needs
 * telling apart. The entries are the series and the `rules` that the legend
 * names in place of their labels. A switched-off entry holds the default
 * legend open ({@link legendVisible}). Opted into `byValue`, the switches list in the marks' visible
 * order, each series by its latest value. Every entry keeps its own index, so
 * the reorder is display-only and a toggle still finds its series.
 *
 * @internal
 */
export function cartesianLegendItems(
	metas: SeriesMeta[],
	legend: ResolvedLegend['value'],
	byValue: boolean | undefined,
	rules: number,
	switchedOff: boolean,
): ChartLegendItem[] | null {
	if (!legendVisible(legend, metas.length + rules, switchedOff)) return null

	return orderLegend(metas, byValue).map(toLegendItem)
}
