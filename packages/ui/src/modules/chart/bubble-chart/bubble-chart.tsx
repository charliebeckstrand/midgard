'use client'

import type { AccessibleName } from '../../../types/accessible-name'
import type { BubbleChartSeries } from '../engine/types'
import type { ScatterChartProps } from '../scatter-chart'
import { ScatterChart } from '../scatter-chart'

/**
 * Props for {@link BubbleChart}: the {@link ScatterChartProps} with the size
 * encoding required on every series. The props come from the scatter, so the
 * bubble takes `onPointClick` and no `texture`, as the scatter does. Requires an
 * accessible name (`aria-label` or `aria-labelledby`): the plot is
 * `role="img"`, so assistive tech needs a name for it.
 */
export type BubbleChartProps<T = never> = AccessibleName &
	Omit<ScatterChartProps<T>, 'series'> & {
		/** The series to plot, each row a disc sized by its `sizeKey` measure. */
		series: BubbleChartSeries<T>[]
	}

/**
 * A bubble chart: the {@link ScatterChart} with the size encoding required, so
 * every series carries a third measure. Each disc's area is in proportion to
 * its `sizeKey` value, from zero to the largest size across the series, which
 * takes the `maxSize` diameter. Without `maxSize`, that diameter is a tenth of
 * the shorter side of the frame, and at least 28 px. A small value takes at
 * least the `size` diameter. The discs fill translucently so overlapping points stay severally
 * readable, and the tooltip and data table read the size measure beside each
 * value.
 *
 * @remarks Everything else is the scatter contract: linear scales both ways,
 * parse-tolerant rows, legend toggles, unique-x keyboard roving, a point-click
 * report, and the visually-hidden data table.
 * @example
 * ```tsx
 * <BubbleChart
 *   aria-label="Dwell against distance, sized by weight"
 *   data={stops}
 *   series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Stops' }]}
 * />
 * ```
 */
export function BubbleChart<T>(props: BubbleChartProps<T>) {
	return <ScatterChart {...props} />
}
