'use client'

import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../../core/cn'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import type { PlotPaint } from '../../../plot/color/paint'
import { inkClass, rawColor } from '../../../plot/color/paint'
import * as m from '../../../primitives/motion/motion-elements'
import { k } from '../../../recipes/kata/chart'
import type { ChartValueAxisId } from './chart-axes/schema'
import type { PlacedValueLabel } from './chart-geometry/label'
import { resolveValueLabels } from './chart-geometry/label'
import type { PlotOccupancy } from './chart-geometry/occupancy'
import { ChartGeneration } from './chart-marks/layer'
import { LABEL_FADE, LABEL_FADE_STILL } from './chart-motion'
import type { PlotRect } from './chart-orientation'
import { useChartTier } from './context'
import { handOffExit, mountsAtRest, useChartMarkEntry } from './use-chart-entry'

/**
 * Selective value labels for a line-bearing chart: direct labels at the points
 * worth naming, and with `references` on each reference rule. A reader
 * therefore gets the numbers without the tooltip. All default off; set any. The
 * full readout stays in the tooltip and data table.
 *
 * `endpoints` and `extremes` apply only to a single-series chart. With more than
 * one series the numbers would crowd between the lines with nowhere reliable to
 * sit. They therefore stand down, and the tooltip carries the readout. A
 * `ComboChart` counts only its line and area series.
 *
 * A label at the maximum or the minimum of the series takes the first free spot
 * on the outward side of its point, where the line cannot be: centered past
 * the point, then level with it on its right or its left. The value axis keeps
 * room for these labels past the data extremes, while that room is at most a
 * quarter of the plot. The top widens by the exact room. The bottom widens by
 * whole ticks, so the axis rule stays on a gridline, and it never goes under
 * zero for data with no negative value. On a `ComboChart`, the room widens the
 * value axis that its bars share. A label with no free spot hides, as does a
 * label that a callout badge would cover. `references` is unaffected by these
 * rules.
 */
export type ChartValueLabelOptions = {
	/**
	 * Label the first and last point: single-series charts only.
	 * @defaultValue false
	 */
	endpoints?: boolean
	/**
	 * Label the minimum and maximum point: single-series charts only.
	 * @defaultValue false
	 */
	extremes?: boolean
	/**
	 * Draw a standing label on each reference rule. The label centers on its
	 * rule, and the rule breaks for it, so a label names only the rule that it
	 * interrupts. It shows the rule's own label, inked to match the rule, and
	 * then the rule's value, one weight lighter in the same ink. A rule with no
	 * label shows its value. The standing readout replaces the rule's hover
	 * tooltip and its legend chip. A rule with `valueDisplay: 'hover'` shows its
	 * label alone, and keeps its tooltip and its keyboard stop for the value.
	 * With it on, the rules shed their pointer target and keyboard stop, since
	 * the label already reads what the tooltip would. Each label takes the most
	 * open free spot on its rule. It keeps off the bars, lines, and point
	 * markers of the data first, and then off the other rules. Of the spots left, it
	 * prefers one with 8 px of room from the data, the other rules, the other
	 * labels, and the top and bottom of the plot. In a vertical chart, the spots
	 * are the right end of the rule, and then the left end. In a horizontal
	 * chart, the spots are the heights from the top of the plot down. A label
	 * too wide for the space between two rules is cut 8 px short of the next
	 * rule, with an ellipsis, and shows the whole label in a tooltip on hover. A
	 * label never meets a callout badge or a bar value, and a rule breaks where
	 * it crosses a bar value. A rule also breaks where it crosses another
	 * standing label, and around each point marker on it. A rule whose label finds no free spot keeps its
	 * tooltip. A point label that meets a reference label drops. Each label has a halo in the surface color, so it
	 * stays legible where a line or a rule crosses it. The visually-hidden reference list keeps the assistive-tech
	 * parity either way. An object turns the labels on and sets them. With it
	 * off, a value rule on an axis that draws no tick labels still shows its
	 * value alone (`reference`).
	 * @defaultValue false
	 */
	references?: boolean | ChartReferenceLabelOptions
}

/** The settings of the standing reference labels: `labels.references` as an object. */
export type ChartReferenceLabelOptions = {
	/**
	 * Show the value of a value rule after its own label. Turn it off where the
	 * rule's `label` already holds the value, such as `'Good 5%'`, so the value
	 * does not show twice. A rule with no label still shows its value, which
	 * names it. The hover tooltip and the visually-hidden list are unaffected.
	 * @defaultValue true
	 */
	value?: boolean
}

/** The part of a cartesian chart that its point labels read. @internal */
type ValueLabelChart = {
	plot: PlotRect
	formatAxisValue: (value: number, axis: ChartValueAxisId) => string
}

/**
 * The placed point labels of a line, area, or combo chart. Each series formats
 * its labels with the formatter of its own value axis. A dual-axis chart therefore labels a currency series
 * against `y` and a percent against `y2`.
 *
 * @param list - The drawn line or area series, aligned with `metas`.
 * @param metas - The values and the value axis of each series in `list`.
 * @param space - The things in the plot. A point label that meets a standing
 * reference label or a callout in it drops.
 * @internal
 */
export function cartesianValueLabels(
	chart: ValueLabelChart,
	config: ChartValueLabelOptions | undefined,
	list: { paint: PlotPaint; geometry: { points: { x: number; y: number }[] } }[],
	metas: { values: (number | null)[]; axis: ChartValueAxisId }[],
	space?: PlotOccupancy,
): PlacedValueLabel[] {
	return resolveValueLabels(
		config,
		list.map((entry, index) => {
			const meta = metas[index]

			const axis = meta?.axis ?? 'y'

			return {
				fill: inkClass(entry.paint),
				color: rawColor(entry.paint),
				points: entry.geometry.points,
				values: meta?.values ?? [],
				format: (value: number) => chart.formatAxisValue(value, axis),
			}
		}),
		chart.plot,
		space,
	)
}

/** Props for {@link ChartValueLabels}. @internal */
export type ChartValueLabelsProps = {
	labels: PlacedValueLabel[]
	animate: boolean
	/**
	 * The generation signature of the marks ({@link seriesDataKey}). The
	 * data-change fade swaps on it. When it is omitted, the labels never replay on
	 * a data change.
	 */
	dataKey?: string
}

/** Props for {@link ChartLabelText}. @internal */
type ChartLabelTextProps = Pick<
	ComponentProps<'text'>,
	'x' | 'y' | 'textAnchor' | 'dominantBaseline' | 'fill' | 'className' | 'children'
> & {
	'data-slot': string
	/** Whether the label fades in and out with {@link LABEL_FADE}. */
	animate: boolean
	/** Whether a reduced-motion preference draws the label at rest. */
	still: boolean
}

/**
 * The text of a value label: an `m.text` that fades under `animate`, else a
 * plain `text`. The point labels and the bar labels draw with it. A first
 * label mounts at rest, and the CSS of its entry window fades it in.
 *
 * @internal
 */
export function ChartLabelText({
	'data-slot': slot,
	animate,
	still,
	className,
	x,
	y,
	textAnchor,
	dominantBaseline,
	fill,
	children,
}: ChartLabelTextProps) {
	// Named, not spread, so the label carries no consumer ref past the exit ref.
	const text = { 'data-slot': slot, x, y, textAnchor, dominantBaseline, fill, children }

	const entry = useChartMarkEntry()

	const label = useRef<SVGTextElement>(null)

	if (!animate) return <text className={className} {...text} />

	return (
		<m.text
			ref={label}
			className={cn(className, entry === 'css' && k.entry.label.fade)}
			{...text}
			{...(mountsAtRest(entry, still) ? LABEL_FADE_STILL : LABEL_FADE)}
			variants={{ exit: () => handOffExit(label.current, LABEL_FADE.exit) }}
			exit="exit"
		/>
	)
}

/**
 * The placed value labels, drawn over the marks in the color of each series.
 * They take no pointer: the tooltip and the data table own the readout.
 *
 * At the spark tier, read through {@link ChartTierContext}, the labels stand
 * down with the rest of the chrome, since a sparkline is bare marks. A chart
 * passes its placed labels through and leaves the tier to the frame.
 *
 * Under `animate`, each label fades in once its line has drawn, on the same beat
 * as the point markers. The labels share the {@link ChartGeneration} of the
 * marks, so on a data change they fade out with the outgoing marks before the
 * new labels fade in. Each label keys on its series and its point, not on its
 * position, so a resize moves a label in place and does not mount it again.
 *
 * @internal
 */
export function ChartValueLabels({ labels, animate, dataKey }: ChartValueLabelsProps) {
	const spark = useChartTier() === 'spark'

	// The server cannot read the preference, so it renders the labels at rest.
	const still = usePrefersReducedMotion()

	if (spark || labels.length === 0) return null

	return (
		<ChartGeneration
			animate={animate}
			dataKey={dataKey}
			slot="chart-value-labels"
			pointerEvents="none"
		>
			{labels.map((label) => (
				<ChartLabelText
					key={label.key}
					data-slot="chart-value-label"
					x={label.x}
					y={label.y}
					textAnchor={label.anchor}
					dominantBaseline="central"
					// A raw color inks through the `fill` attribute; a slot omits it and
					// inks through its class.
					fill={label.color}
					className={cn(k.mark.label, label.fill)}
					animate={animate}
					still={still}
				>
					{label.text}
				</ChartLabelText>
			))}
		</ChartGeneration>
	)
}
