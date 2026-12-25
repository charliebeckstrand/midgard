'use client'

import { cn } from '../../../core/cn'
import { fillClass, rawColor, resolvePaint } from '../../../plot/color/paint'
import type { ChartSeriesColor } from '../../../plot/color/palette'
import { k } from '../../../recipes/kata/chart'
import type { ChartOrientation, PlotRect } from './chart-orientation'
import { bandExtent } from './chart-orientation'
import type { BandScale } from './chart-scale'
import { bandBoundaries } from './chart-scale'
import type { ChartRangeSpan } from './context'
import { useChartRangeSpan, useChartTier } from './context'

/** The look of the selection of a cartesian chart. */
export type ChartSelectionOptions = {
	/**
	 * The color of the band behind the marks: a palette slot, or a raw CSS
	 * color. A chart with `onCategoryRangeSelect` draws the band over a range
	 * while the reader draws it, and over the selected categories where the chart
	 * has no bars. The band draws the color at a low opacity, so give a color at
	 * full strength.
	 * @defaultValue 'blue'
	 */
	color?: ChartSeriesColor
}

/** Where the bands of a chart stand. @internal */
type RangePlot = {
	plot: PlotRect
	band: BandScale
	/** How many categories the band scale places. */
	count: number
	orientation: ChartOrientation
}

/** The box of the slots of `span`, from edge to edge of the plot across them. @internal */
function rangeBox({ first, last }: ChartRangeSpan, frame: RangePlot): PlotRect {
	const { plot, band, count, orientation } = frame

	const [from, to] = bandExtent(orientation, plot)

	const edges = [from, ...bandBoundaries(band, count), to]

	const start = edges[first] ?? from

	const size = (edges[last + 1] ?? to) - start

	return orientation === 'vertical'
		? { x: start, y: plot.y, width: size, height: plot.height }
		: { x: plot.x, y: start, width: plot.width, height: size }
}

/** The runs of adjacent indexes in `selected`, which holds them in the order of the data. @internal */
function selectedSpans(selected: ReadonlySet<number>): ChartRangeSpan[] {
	const spans: ChartRangeSpan[] = []

	for (const index of selected) {
		const run = spans.at(-1)

		if (run?.last === index - 1) run.last = index
		else spans.push({ first: index, last: index })
	}

	return spans
}

/**
 * The band under the marks that covers the range that the reader draws. With
 * `selected`, it covers the held selection at rest: a line has no mark for one
 * category that can recede, so the band shows the selection there.
 *
 * @internal
 */
export function ChartRangeBand({
	selected,
	color = 'blue',
	...frame
}: RangePlot & ChartSelectionOptions & { selected: ReadonlySet<number> | null }) {
	const spark = useChartTier() === 'spark'

	const span = useChartRangeSpan()

	if (spark) return null

	const spans = span ? [span] : selectedSpans(selected ?? new Set())

	const paint = resolvePaint(color)

	return spans.map((item) => (
		<rect
			key={item.first}
			data-slot="chart-range"
			{...rangeBox(item, frame)}
			fill={rawColor(paint)}
			className={cn(fillClass(paint), k.range.band)}
		/>
	))
}
