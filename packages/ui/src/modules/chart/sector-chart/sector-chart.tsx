'use client'

import { useComposedRefs } from 'motion/react'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useStableValue } from '../../../hooks/use-stable-value'
import { paintSlot, resolvePaint } from '../../../plot/color/paint'
import type { ChartSeriesColor } from '../../../plot/color/palette'
import { categorySlots } from '../../../plot/color/palette'
import { legendAside, legendVisible, resolveLegend } from '../../../plot/legend/schema'
import type { ChartItemClick } from '../../../plot/press'
import { useLocale } from '../../../providers/locale/context'
import { percentFormat, readoutFormat } from '../../../utilities/format-number'
import { once } from '../../../utilities/once'
import { sameElements } from '../../../utilities/same-elements'
import { MARK_GAP } from '../engine/chart-constants'
import { ChartFrame } from '../engine/chart-frame/frame'
import { chartAspectRatio } from '../engine/chart-frame/sizing'
import { CALLOUT_CHAR_WIDTH, pieSlices } from '../engine/chart-geometry/pie'
import { ChartLegend } from '../engine/chart-legend/legend'
import { ChartMarksLayer } from '../engine/chart-marks/layer'
import { seriesDataKey } from '../engine/chart-motion'
import { usePrepaint } from '../engine/chart-prepaint/use-prepaint'
import { selectedIndices, seriesValues } from '../engine/chart-series'
import { resolveTooltip } from '../engine/chart-tooltip'
import { useChartFullscreen } from '../engine/context'
import type { ChartBaseProps, PieChartSeries } from '../engine/types'
import { useChartFrameSizing } from '../engine/use-chart-frame-sizing'
import { useChartTextWidth } from '../engine/use-chart-text-width'
import { useChartTexture } from '../engine/use-chart-texture'
import { useChartToggle } from '../engine/use-chart-toggle'
import {
	CALLOUT_FRAME,
	CALLOUT_TEXT_STYLE,
	SectorChartCallouts,
	buildCallouts,
	calloutNameRoom,
	calloutParts,
	calloutShares,
	calloutsShown,
	resolveCallouts,
	resolveFit,
} from './sector-chart-callouts'
import {
	donutCenterStyle,
	drawnSelection,
	resolveLabels,
	sameSelection,
	sectorDetailRoom,
	sectorFrameSizing,
	sectorLegendItems,
	sectorReadout,
	sideLegendRatio,
	sliceActivation,
	sliceShares,
} from './sector-chart-frame'
import {
	SectorChartMarks,
	SectorSegmentLabels,
	segmentLabelItems,
	sliceLayout,
} from './sector-chart-marks'
import { SectorChartPrepaint } from './sector-chart-prepaint'

/** The label switches {@link SectorBaseProps.labels} accepts. */
export type SectorLabels = {
	/**
	 * Show the percent share of each slice at its centroid, where it fits.
	 * @defaultValue false
	 */
	segment?: boolean
	/**
	 * Name each slice from outside the pie, with a leader line to its name and
	 * percent share.
	 * @defaultValue false
	 */
	callouts?: boolean
}

/**
 * The props {@link PieChart} and {@link DonutChart} share: {@link ChartBaseProps}
 * plus the single series they slice by share and the label switches.
 *
 * @remarks Left unset, `aspectRatio` reads a plain pie square and fits a
 * callout-labeled one to its own content. With a side legend, it reads the
 * whole chart `16/9`, and the pie and the legend center in it as one group; see
 * {@link ChartBaseProps.aspectRatio}.
 * The legend defaults on for two or more slices: the identity channel color
 * alone must never carry.
 */
export type SectorBaseProps<T> = ChartBaseProps<T> & {
	/**
	 * The one series to sweep: `xKey` names each slice in the legend, tooltip,
	 * and table; `yKey` holds its positive share (non-positive rows take no
	 * slice).
	 */
	series: [PieChartSeries<T>]
	/**
	 * Label switches for the plot. The `segment` shows each slice's percent share
	 * at its centroid, rendered only where it fits, never clipped. The tooltip and
	 * data table always carry the full readout. The `callouts` names every slice
	 * from the outside, with a leader line to its name and percent share. It
	 * declumps per side, so a crowded pie never overlaps them, and it shrinks the
	 * pie to make room. A label that the declump moves follows the leader circle,
	 * so it never sits on the pie. See `aspectRatio`. The default frame shrinks
	 * with it too, rather than leaving the labels' margin empty on every side.
	 * Unlike segment labels these name the slice, so they read without the
	 * legend. A label column on each side is 120 px wide, and a longer name is
	 * cut with an ellipsis. On a plot narrower than 512 px the callouts drop,
	 * because the columns would cut most names: the pie then fills its box, and
	 * the legend names the slices. They also drop where they would starve the
	 * pie to the spark floor. The share is read from the tooltip and table
	 * instead.
	 */
	labels?: SectorLabels
	/**
	 * Fires when a click lands on a slice, with the slice's `xKey` label and its
	 * data index. The target is its gap-spanning hit wedge, the same generous
	 * target the tooltip reads. The cross-filter hook: a dashboard toggles a filter on the
	 * clicked slice and narrows its neighbors. Coexists with the tooltip on
	 * either trigger (a `'click'`-triggered readout still pins), and points the
	 * cursor over the slices so they read as clickable. On a touch screen, a tap
	 * fires it on either trigger and opens no readout. A touch reads nothing from
	 * the chart: "View data" in the chart menu shows the data. On the keyboard,
	 * Enter and Space on the plot fire it for the slice under the cursor. Space
	 * then does not scroll the page.
	 */
	onCategoryClick?: ChartItemClick
	/**
	 * The slices that read as selected, by their `xKey` label. Their slices keep
	 * full strength, and each other slice recedes with the dim of a legend hover.
	 * A hover never re-lights a slice while a selection is held. Pair it with
	 * `onCategoryClick` to hold a selection, for example the source of a
	 * dashboard cross-filter. An empty list, or no list, selects nothing. A
	 * label whose row draws no slice (a zero, a negative, or a toggled-off
	 * value) selects nothing either.
	 *
	 * The keyboard cursor says "selected" on a step onto a selected slice, and
	 * so does the row of the slice in the visually-hidden data table. After
	 * Enter or Space, a change of the selection for the slice under the cursor
	 * speaks its new state.
	 */
	selectedCategories?: readonly string[]
	/**
	 * Every category that the data can hold, by `xKey` label, in palette order. A
	 * slice takes the color of its place in this list, not of its row. A filter
	 * that removes a category therefore never moves the colors of the rest, so
	 * Coffee stays orange when it is the only slice left. Omitted, each slice
	 * takes the color of its row position.
	 */
	categories?: readonly string[]
	/**
	 * The color of a slice, by its `xKey` label: a palette slot or a raw CSS
	 * color, as the `color` of a cartesian series takes. Use it where a category
	 * has a color of its own, such as a party or a brand. A slice whose label is
	 * not in the map keeps its palette color from `categories` or its row
	 * position. A raw color opts the slice out of the categorical palette, so it
	 * takes no texture tile.
	 */
	colors?: Readonly<Record<string, ChartSeriesColor>>
}

/** Props for {@link SectorChart}: the shared pie base plus the hole size and center content. @internal */
export type SectorChartProps<T = never> = SectorBaseProps<T> & {
	/** Hole radius as a fraction of the outer radius: `0` sweeps a full pie, `> 0` a donut ring. */
	innerRatio: number
	/** Center content, rendered over a donut's hole. */
	children?: ReactNode
}

/**
 * The shared pie / donut engine. It sweeps one dataset's positive shares into
 * slices clockwise from the top, separated by geometric gaps that show the
 * surface through. The frame carries a legend naming every slice, a per-slice
 * hover tooltip, fit-gated segment labels, and a visually-hidden data table.
 * {@link PieChart} passes `innerRatio: 0`; {@link DonutChart} passes a positive
 * ratio and center `children`.
 *
 * @internal
 */
export function SectorChart<T>(props: SectorChartProps<T>) {
	const {
		data,
		series,
		innerRatio,
		width,
		height,
		aspectRatio,
		legend,
		hiddenItems,
		defaultHiddenItems,
		onHiddenItemsChange,
		tooltip,
		animate = false,
		texture = false,
		labels,
		onCategoryClick,
		selectedCategories,
		categories,
		colors,
		formatValue,
		className,
		children,
		...name
	} = props

	const resolvedLegend = resolveLegend(legend)

	const { segment: showSegmentLabels, callouts: showCallouts } = resolveLabels(labels)

	// Free-form, a pie fits its own square footprint; inside the fullscreen dialog
	// that square overruns the 16/9 panel, so the re-mounted copy takes the panel's
	// ratio there instead. A side legend shares the box of the whole chart with
	// the pie, so the chart then takes the ratio of a cartesian chart.
	const frameAspectRatio = chartAspectRatio(
		aspectRatio,
		sideLegendRatio(legendAside(resolvedLegend.value), showCallouts),
		useChartFullscreen(),
	)

	const { show: showTooltip, trigger } = resolveTooltip(tooltip)

	// The defaults write numbers in the ambient locale, as a cartesian chart does.
	const { locale } = useLocale()

	const format = formatValue ?? readoutFormat(locale)

	const percent = percentFormat(locale)

	const [entry] = series

	const values = seriesValues(data, entry.yKey)

	const sliceLabels = data.map((datum) => String(datum[entry.xKey]))

	// A slice keeps its toggle by its label, so a filter that drops an earlier row
	// does not move the toggle onto another slice.
	const { hidden, toggle } = useChartToggle(sliceLabels, {
		value: hiddenItems,
		defaultValue: defaultHiddenItems,
		onValueChange: onHiddenItemsChange,
	})

	// A toggled-off row leaves the sweep entirely, so the survivors re-share the whole.
	const sliceValues = values.map((value, index) => (hidden.has(index) ? null : value))

	const shares = sliceShares(sliceValues)

	// Callouts sit outside the pie, in a label column on each side, from
	// CALLOUT_MIN_WIDTH and up. The column and that step are a function of the
	// width alone, so the box is the same on the server and in the browser, and
	// the frame holds still as a legend entry hides or reveals a slice: only the
	// pie's own radius reacts to that, below.
	const sizing = sectorFrameSizing(
		height,
		frameAspectRatio,
		MARK_GAP * 2,
		MARK_GAP * 2,
		showCallouts ? CALLOUT_FRAME : undefined,
	)

	// A slice that the reader switched off holds the default legend open.
	const switchedOff = hidden.size > 0

	const hasLegend = legendVisible(resolvedLegend.value, data.length, switchedOff)

	// The pie reads the same intrinsic tier as a cartesian chart from its measured
	// box: the `data-tier` styling hook, and the legend's row cap so a many-slice
	// stacked legend never overruns the frame the way it used to. It has no value
	// ticks, so the density ceiling the tick target would clamp is moot here. A
	// live ratio with a stacked legend or with no legend describes the whole chart:
	// the figure carries the ratio and the pie measures the height that the title
	// and the legend leave. With a side legend, the figure carries the ratio too
	// from `@sm`, and the pie is a square next to the legend. Below `@sm`, the
	// legend wraps under a pie of the full width, and the chart gets taller.
	const { ref, frame, policy, aside } = useChartFrameSizing({
		width,
		sizing,
		legend: resolvedLegend.value,
		entries: data.length,
		switchedOff,
		title: props.title,
		subtitle: props.subtitle,
		// Callouts need the width of their columns, so the plot keeps the ratio.
		beside: !showCallouts,
	})

	// The labels fit the column. Each share stays whole, and a name too long for
	// the room the widest share leaves is cut with an ellipsis. The pie fits the
	// visible slices, whose shares read different percents, so both sets of
	// texts are measured. Each set formats once, and each fit runs once, for the
	// whole render.
	const parts = calloutParts(showCallouts, { labels: sliceLabels, percent }, values, sliceValues)

	const shareTexts = calloutShares(parts)

	const shareWidth = useChartTextWidth(shareTexts, CALLOUT_TEXT_STYLE, CALLOUT_CHAR_WIDTH)

	const nameWidth = useChartTextWidth(
		showCallouts ? sliceLabels : [],
		CALLOUT_TEXT_STYLE,
		CALLOUT_CHAR_WIDTH,
		calloutNameRoom(shareTexts, shareWidth.width),
	)

	const textHostRef = useComposedRefs(shareWidth.hostRef, nameWidth.hostRef)

	const calloutSpec = resolveCallouts(parts, sliceValues, nameWidth, shareWidth.width)

	const sliceColors = sliceColorList(sliceLabels, categories, colors)

	const paints = sliceColors.map(resolvePaint)

	const slots = paints.map(paintSlot)

	const tex = useChartTexture(texture, slots)

	const sliceFills = slots.map((slot) => tex.fillFor(slot))

	// Callouts need a wide horizontal band; below CALLOUT_MIN_WIDTH, or where that
	// band would starve the pie to the spark floor, drop them and draw a bare pie.
	const drawCallouts = calloutsShown(showCallouts, frame.width, frame.height)

	// A dropped callout returns the pie to the plain gap all round, so it fills the
	// box rather than holding the taller callout band's margin.
	const drawVMargin = drawCallouts ? CALLOUT_FRAME.vMargin : MARK_GAP * 2

	const pieFit = resolveFit(drawCallouts, calloutSpec, frame.width, frame.height / 2 - drawVMargin)

	const radius = Math.max(0, pieFit.radius)

	const innerRadius = radius * innerRatio

	const center = { x: pieFit.cx, y: frame.height / 2 }

	const slices =
		radius > 0
			? pieSlices(sliceValues, { cx: center.x, cy: center.y, radius, innerRadius, pad: MARK_GAP })
			: []

	// A legend entry for a non-positive (or toggled-off) row carries no slice, so
	// an emphasis landing on it would recede every real slice with nothing lifted
	// against them. The frame therefore takes each row without a slice as hidden,
	// and clamps the emphasis to a slice-bearing row. The keyboard cursor already
	// steps over the rest. A row draws a slice where it has a share, so the set
	// does not wait for the measure, and the prepaint shows the held selection.
	const drawn = new Set(shares.flatMap((share, index) => (share === null ? [] : [index])))

	const sliceless = new Set(values.flatMap((_, index) => (drawn.has(index) ? [] : [index])))

	// The held selection keys off the same label that a slice click reports. It
	// keeps only the rows that draw a slice, for the same reason as the emphasis:
	// a selection of sliceless rows alone would recede every real slice.
	// It is held while its members stay the same, so the frame and its table do
	// not render again for a new set of the same slices.
	const selectedSlices = useStableValue(
		drawnSelection(selectedIndices(sliceLabels, selectedCategories), drawn),
		sameSelection,
	)

	const calloutItems =
		drawCallouts && radius > 0
			? buildCallouts(calloutSpec, slices, center, radius, frame.height)
			: []

	// A cached thunk ({@link ChartReadoutSource}): slices are few, but the frame
	// contract defers every readout to its first consumer all the same. Its inputs
	// are new on each render, so the rows, the fields, the color order, and the
	// formats hold them while their content stays the same. A parent render then
	// formats no row again. The shares follow the toggled slices, whose set keeps
	// its identity until a toggle. An empty pie has no readout, so the menu drops
	// its data actions.
	const readoutInput = useStableValue(
		{
			data,
			entry,
			colors: sliceColors,
			format,
			locale,
			percent,
			labels: sliceLabels,
			paints,
			values,
		},
		(prev, next) =>
			prev.data === next.data &&
			prev.entry.xKey === next.entry.xKey &&
			prev.entry.yKey === next.entry.yKey &&
			prev.entry.yName === next.entry.yName &&
			sameElements(prev.colors, next.colors) &&
			prev.format === next.format &&
			prev.locale === next.locale,
	)

	const readout = useMemo(
		() =>
			readoutInput.labels.length > 0
				? once(() =>
						sectorReadout(
							readoutInput.labels,
							readoutInput.paints,
							readoutInput.entry.yName ?? readoutInput.entry.yKey,
							readoutInput.values,
							sliceShares(
								readoutInput.values.map((value, index) => (hidden.has(index) ? null : value)),
							),
							{ value: readoutInput.format, percent: readoutInput.percent },
						),
					)
				: null,
		[readoutInput, hidden],
	)

	const legendItems = hasLegend
		? sectorLegendItems(sliceLabels, paints, shares, aside, percent)
		: null

	// Each share of a side panel holds the width of the widest share it can
	// show, so a toggle moves neither the panel nor the pie beside it. The list
	// is held while its texts stay the same, so the memoized entries do not
	// render again.
	const detailRoom = useStableValue(sectorDetailRoom(values, aside, percent), sameElements)

	const labelItems = segmentLabelItems({
		show: showSegmentLabels,
		slices,
		radius,
		innerRadius,
		percent,
	})

	// Each drawn slice is one keyboard stop at its centroid: the same anchor the
	// pointer hover uses; a row with no slice (non-positive or toggled off) offers
	// none, so the arrow keys step over it. The pie has no value axis, so both
	// arrow pairs walk the slices (`categoryArrows`). Indexed once so the per-row
	// lookup is O(1) rather than a scan of the slices.
	const sliceByIndex = new Map(slices.map((slice) => [slice.index, slice]))

	const focusPoints = data.map((_, index) => {
		const slice = sliceByIndex.get(index)

		return slice ? [slice.centroid] : []
	})

	// Each stop names its own row, so the keyboard cursor isolates its slice and
	// recedes the rest, as a pointed slice does.
	const focusSeries = focusPoints.map((stops, index) => (stops.length > 0 ? [index] : []))

	// A click on a slice and Enter or Space on its keyboard stop fire the same callback.
	const activateSlice = sliceActivation(onCategoryClick, sliceLabels)

	// A legend toggle changes it, and the labels and callouts fade in again.
	const layout = sliceLayout(slices)

	const marks = (
		<>
			<SectorChartMarks
				slices={slices}
				paints={paints}
				animate={animate}
				center={center}
				radius={radius}
				innerRadius={innerRadius}
				selected={selectedSlices}
				fills={sliceFills}
				textureActive={tex.active}
				trigger={trigger}
				onIndexClick={activateSlice}
			/>

			{labelItems.length > 0 && (
				<SectorSegmentLabels
					items={labelItems}
					paints={paints}
					animate={animate}
					selected={selectedSlices}
					layout={layout}
				/>
			)}

			{calloutItems.length > 0 && (
				<SectorChartCallouts
					items={calloutItems}
					animate={animate}
					selected={selectedSlices}
					layout={layout}
				/>
			)}
		</>
	)

	// The slices draw in the server markup where their fit needs no measure: with
	// no callouts, whose fit reads the widths of their text, and with no texture,
	// whose tiles a scale would stretch. The segment labels show after the
	// measure.
	const prepaint = usePrepaint(frame.width, !showCallouts && !tex.active) && (
		<SectorChartPrepaint
			values={sliceValues}
			innerRatio={innerRatio}
			paints={paints}
			selected={selectedSlices}
		/>
	)

	return (
		<ChartFrame
			{...name}
			fullscreen={<SectorChart {...props} />}
			ref={ref}
			textHostRef={textHostRef}
			frame={frame}
			legend={
				legendItems && (
					<ChartLegend
						items={legendItems}
						hidden={hidden}
						onToggle={toggle}
						placement={resolvedLegend.placement}
						panel={aside}
						beside
						detailRoom={detailRoom}
						maxRows={policy.legendRows}
						texture={tex.active}
						inert={resolvedLegend.inert}
					/>
				)
			}
			legendPlacement={resolvedLegend.placement}
			legendBeside
			readout={readout}
			hidden={sliceless}
			seriesCount={values.length}
			tooltip={showTooltip}
			focus={{ points: focusPoints, series: focusSeries, categoryArrows: true }}
			keyboardEmphasis
			onActivate={activateSlice}
			selected={selectedSlices}
			className={className}
			prepaint={prepaint}
			overlay={
				innerRatio > 0 && children ? (
					<div data-slot="chart-center" className="pointer-events-none absolute inset-0">
						{/* Center the content on the ring's hole, not the plot box. Callouts
						    shift the pie center off `frame.width / 2` to balance the two label
						    columns. The content follows it, rather than drifting out of the hole. */}
						<div
							className="absolute -translate-x-1/2 -translate-y-1/2"
							style={donutCenterStyle(center, frame.width, frame.height)}
						>
							{children}
						</div>
					</div>
				) : undefined
			}
		>
			{tex.defs}

			<ChartMarksLayer animate={animate} dataKey={seriesDataKey([values])}>
				{marks}
			</ChartMarksLayer>
		</ChartFrame>
	)
}

/**
 * The color of each slice: its entry in `colors` where the map names its
 * label, else its palette slot from `categories` ({@link categorySlots}).
 * `Object.hasOwn` keeps a label such as `'constructor'` off the prototype.
 */
function sliceColorList(
	labels: readonly string[],
	categories: readonly string[] | undefined,
	colors: Readonly<Record<string, ChartSeriesColor>> | undefined,
): ChartSeriesColor[] {
	return categorySlots(labels, categories).map((slot, index) => {
		const label = labels[index]

		const named = colors !== undefined && label !== undefined && Object.hasOwn(colors, label)

		return (named ? colors[label] : undefined) ?? slot
	})
}
