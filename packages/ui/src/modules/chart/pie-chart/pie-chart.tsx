'use client'

import type { SectorBaseProps } from '../sector-chart'
import { SectorChart } from '../sector-chart'

/**
 * Props for {@link PieChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type PieChartProps<T = never> = SectorBaseProps<T>

/**
 * A pie chart: one dataset's positive shares swept clockwise from the top
 * into full slices, separated by surface-color gaps. It carries a legend
 * naming every slice, a per-slice hover tooltip, optional fit-gated segment
 * labels, and a visually-hidden data table. For a ring with center content, use
 * {@link DonutChart}.
 *
 * @remarks Slice colors follow the fixed categorical slot order, and `colors`
 * gives a slice a color of its own. The tooltip
 * and the table read each slice's value with its share, for example `30 (50%)`.
 * Rows with non-positive values take no slice but keep their true value in the
 * table; missing values show an em-dash there. Focus the plot to read it by keyboard:
 * the arrow keys walk the slices, the tooltip riding each centroid. The slice
 * under the cursor stands alone, and the other slices recede.
 * @example
 * ```tsx
 * <PieChart
 *   aria-label="Traffic by source"
 *   data={sources}
 *   series={[{ xKey: 'source', yKey: 'visits' }]}
 *   labels={{ segment: true }}
 * />
 * ```
 */
export function PieChart<T>(props: PieChartProps<T>) {
	return <SectorChart {...props} innerRatio={0} />
}
