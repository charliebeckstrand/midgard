/**
 * The entries that a chart gives its legend. It holds no React, so a module that
 * builds the entries does not import the legend that draws them.
 */

import type { PlotPaint } from '../../../../plot/color/paint'
import { paintSlot, rawColor, textClass } from '../../../../plot/color/paint'
import type { SeriesMeta } from '../chart-series'
import { readoutCell } from '../chart-series'
import type { ChartLegendItem } from './legend'

/** The fields of a series that its legend entry reads. @internal */
type LegendSeries = Pick<SeriesMeta, 'index' | 'label' | 'paint' | 'swatch' | 'dashed'>

/**
 * One series' legend entry: its label, and a swatch in its paint. A palette
 * slot also names the texture tile, so a textured swatch mirrors the mark. A
 * raw color carries no tile, and inks through `swatchColor`.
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
 * The legend entries of a chart of slices, one per row of data: a pie, a donut,
 * or a seat chart. A side panel's entries also carry the slice's live share,
 * re-shared over the surviving whole as slices toggle. The share reads as an
 * em-dash while a slice is off or takes no slice.
 *
 * @internal
 */
export function sliceLegendItems(
	labels: string[],
	paints: PlotPaint[],
	shares: (number | null)[],
	panel: boolean,
	percent: (share: number) => string,
): ChartLegendItem[] {
	return paints.map((paint, index) => ({
		...toLegendItem({ index, label: labels[index] ?? '', paint, swatch: 'rect' }),
		detail: panel ? readoutCell(shares[index], percent) : undefined,
	}))
}
