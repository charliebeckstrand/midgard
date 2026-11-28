'use client'

import { useMemo } from 'react'
import { barProjection, type DrawnSeries } from '../engine/chart-cartesian/series'
import { MARK_GAP } from '../engine/chart-constants'
import { ChartCartesianFrame } from '../engine/chart-frame/cartesian'
import {
	type BarMark,
	barMarks,
	barTracks,
	stackedBarMarks,
	stackedBarSnaps,
} from '../engine/chart-geometry/bar'
import { barMarkAt } from '../engine/chart-hit-test'
import { AnimatedChartBarMarks, ChartBarMarks, ChartBarTrack } from '../engine/chart-marks/bar'
import { BAR_SHRINK } from '../engine/chart-motion'
import type { ChartOrientation } from '../engine/chart-orientation'
import type { BandScale } from '../engine/chart-scale'
import type { ChartValueLabelConfig } from '../engine/chart-value-labels'
import type { CartesianChartProps } from '../engine/types'
import { useChartCartesian } from '../engine/use-chart-cartesian'

/**
 * Props for {@link BarChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type BarChartProps<T = never> = CartesianChartProps<T> & {
	/**
	 * Which way the bars grow: `'vertical'` from a bottom baseline up the value
	 * axis, or `'horizontal'` from a left baseline out along it. Categories then
	 * run down the side, so long labels read straight and many categories fit.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
	/**
	 * Stacks each category's series into one column, instead of grouping them side
	 * by side. Segments pile to their running total, and the value axis scales to
	 * that sum. A surface gap separates the segments and only the outermost
	 * keeps a rounded end.
	 * @remarks Positive values only: a non-positive value takes no segment, since
	 * a stacked column reads as parts of a whole. The stacked {@link AreaChart}
	 * differs, and stacks signed values.
	 * @defaultValue false
	 */
	stacked?: boolean
	/**
	 * Lets the bars fill their band instead of capping at the spec thickness.
	 * Grouped bars split the band by series and the surface gaps, and a stacked
	 * column takes the whole band. Suits a sparse category axis, where the
	 * default ceiling would otherwise strand narrow bars in wide bands.
	 * @defaultValue false
	 */
	thick?: boolean
	/**
	 * Draws a hatched track behind each bar, across the full extent of the value
	 * axis, so that a bar reads as a share of the whole range. Pin the end of the
	 * value axis (`axes.y.max`), for example at 100, when that range is the whole.
	 * Grouped bars take one track each, and a stacked column takes one. A
	 * category with no bar keeps its track. The track takes no pointer, does not
	 * recede with the marks, and does not animate. It does not show at the spark
	 * tier or under forced colors.
	 * @defaultValue false
	 */
	track?: boolean
	/**
	 * With `references`, each reference rule's label and value draw on it in
	 * place of its hover tooltip. A bar takes no point labels, so `references` is the one
	 * key. Off by default; the tooltip and data table carry the full readout.
	 */
	labels?: Pick<ChartValueLabelConfig, 'references'>
}

/** Every bar series takes a rect swatch. One function, so the series memo of the chart holds. @internal */
const RECT_SWATCH = () => 'rect' as const

/**
 * The stacked columns through the one scale of the stack. It is empty before that
 * scale resolves.
 *
 * @internal
 */
function stackedColumns(
	drawn: DrawnSeries[],
	seriesValues: (number | null)[][],
	band: BandScale,
	orientation: ChartOrientation,
	thick: boolean,
): (BarMark | null)[][] {
	const scale = drawn[0]?.scale

	return scale ? stackedBarMarks(seriesValues, band, scale.map, orientation, thick) : []
}

/**
 * A grouped bar chart: one band per row of `data`, one zero-baseline bar per
 * series inside it, on the shared cartesian frame. The frame carries a value
 * axis with clean ticks, hairline gridlines, and a legend for two or more
 * series. It also carries a hover tooltip reading every series at the pointed
 * category, and a visually-hidden data table for assistive tech.
 *
 * @remarks Bars cap at the spec thickness, with a rounded data end and a square
 * baseline end. Negative values grow the other way from the zero line.
 * `orientation="horizontal"` transposes the whole frame (value axis on the
 * bottom, categories down the left), which suits long category labels and
 * ranked lists. The `stacked` piles each category's series into one
 * part-to-whole column on the summed value axis, instead of grouping them side
 * by side. The `thick` lifts the thickness cap so the bars fill their band, for
 * a sparse axis. Focus the plot to drive the crosshair and tooltip by keyboard.
 * The band-axis arrows step categories, and the value-axis arrows cycle each
 * category's series values, transposed with the orientation. A reference line joins that
 * value-axis roving, receding the marks when the cursor reaches it.
 * `labels.references` drawing its label on it stands in for the hover and
 * drops the rove.
 * @example
 * ```tsx
 * <BarChart
 *   aria-label="Revenue by quarter"
 *   data={quarters}
 *   series={[
 *     { xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
 *     { xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
 *   ]}
 * />
 * ```
 */
export function BarChart<T>(props: BarChartProps<T>) {
	const {
		animate = false,
		orientation = 'vertical',
		stacked = false,
		thick = false,
		track = false,
	} = props

	const chart = useChartCartesian(props, {
		referenceLabels: Boolean(props.labels?.references),
		zeroBaseline: true,
		categoryRule: 'zero',
		swatch: RECT_SWATCH,
		orientation,
		stack: stacked,
		stackPositive: true,
		seriesExit: BAR_SHRINK.duration,
	})

	// Each visible series draws through its own axis's scale and grows from its
	// own baseline; a series whose scale never resolved takes no marks.
	const { drawn, tex } = chart

	// The geometry keeps its identity while the drawn series and the band keep
	// theirs, so the memos of the marks hold on a parent render.
	const marks = useMemo(() => {
		const seriesValues = drawn.map((entry) => entry.meta.values)

		const projection = barProjection(drawn, chart.baseline)

		return stacked
			? stackedColumns(drawn, seriesValues, chart.band, chart.orientation, thick)
			: barMarks(
					seriesValues,
					chart.band,
					projection.map,
					projection.baseline,
					chart.orientation,
					thick,
				)
	}, [drawn, chart.baseline, stacked, chart.band, chart.orientation, thick])

	// Each drawn series' own index, aligned to `marks`, so the isolation and hit
	// test speak the series identity the emphasis keys on rather than a draw slot.
	const indices = useMemo(() => drawn.map((entry) => entry.meta.index), [drawn])

	const paints = useMemo(() => drawn.map((entry) => entry.meta.paint), [drawn])

	const fills = useMemo(() => drawn.map((entry) => tex.fillFor(entry.meta.slot)), [drawn, tex])

	const marksNode = animate ? (
		<AnimatedChartBarMarks
			marks={marks}
			paints={paints}
			indices={indices}
			fills={fills}
			textureActive={tex.active}
			orientation={chart.orientation}
			hidden={chart.hidden}
		/>
	) : (
		<ChartBarMarks
			marks={marks}
			paints={paints}
			indices={indices}
			fills={fills}
			textureActive={tex.active}
		/>
	)

	// One track for each bar slot, so the series that the layout holds set the
	// slots, as they do for the marks. The spark tier draws no chrome.
	// The track spans the value domain of the drawn bars, through the scale that
	// they read.
	const scale = drawn[0]?.scale

	const tracks = useMemo(
		() =>
			track && scale && chart.tier !== 'spark'
				? barTracks(
						stacked ? 1 : drawn.length,
						chart.bandPositions.length,
						chart.band,
						[scale.map(scale.domain[0]), scale.map(scale.domain[1])],
						chart.orientation,
						thick,
					)
				: '',
		[
			track,
			scale,
			chart.tier,
			stacked,
			drawn.length,
			chart.bandPositions.length,
			chart.band,
			chart.orientation,
			thick,
		],
	)

	// Spark needs no gate here: the frame renders the drawing pointer-inert and the
	// crosshair and hit layer stand themselves down through ChartTierContext.
	return (
		<ChartCartesianFrame
			{...props}
			chart={chart}
			fullscreen={<BarChart {...props} />}
			marks={marksNode}
			underlay={tracks ? <ChartBarTrack d={tracks} /> : undefined}
			crosshairOver
			markAt={(x, y) => {
				// Isolation mirrors the readout: on a bar, that bar.
				const hit = barMarkAt(marks, x, y, MARK_GAP, chart.orientation)

				return hit && { series: indices[hit.series] ?? hit.series, datum: hit.datum }
			}}
			// Stacked segments sit at cumulative tops, not the individual from-zero
			// values `chart.snapPoints` carries, so the crosshair snap and keyboard
			// cursor read the drawn edges; grouped bars each grow from one baseline and
			// match as they are.
			snapStops={
				stacked
					? stackedBarSnaps(marks, indices, chart.bandPositions.length, chart.orientation)
					: undefined
			}
			// Past the bars the emphasis goes to the stop the snapped readout anchors
			// (the bar top nearest the pointer along the value axis in the snapped
			// band), isolating that one bar.
			bars
		/>
	)
}
