'use client'

import { useMemo } from 'react'
import { useHydrated } from '../../../hooks/use-hydrated'
import { useStableValue } from '../../../hooks/use-stable-value'
import { useLocale } from '../../../providers/locale/context'
import type { AccessibleName } from '../../../types/accessible-name'
import { sameFieldElements, sameFields } from '../../../utilities/same-elements'
import {
	type ChartValueAxis,
	resolveAxes,
	type ScatterChartAxesOptions,
} from '../engine/chart-axes/schema'
import { SCATTER_HIT_SLACK } from '../engine/chart-constants'
import type { ChartCrosshairOptions, ResolvedCrosshair } from '../engine/chart-crosshair'
import { ChartCrosshair, resolveCrosshair } from '../engine/chart-crosshair'
import { ChartFrame } from '../engine/chart-frame/frame'
import { chartFrameSizing } from '../engine/chart-frame/sizing'
import {
	type ScatterMark,
	type ScatterSnapStop,
	scatterMarkAt,
	scatterPointText,
	scatterSnapColumns,
	scatterSnappedStop,
	scatterSnapSeries,
	scatterSnapStops,
	uniqueXValues,
} from '../engine/chart-geometry/scatter'
import { ChartHitArea } from '../engine/chart-hit-area'
import { ChartLegend } from '../engine/chart-legend/legend'
import { resolveLegend } from '../engine/chart-legend/schema'
import { ChartMarksLayer } from '../engine/chart-marks/layer'
import type { PlotRect } from '../engine/chart-orientation'
import { HeldPrepaint } from '../engine/chart-prepaint/prepaint'
import { MAX_PREPAINT_DISCS, scatterScene } from '../engine/chart-prepaint/scatter'
import { usePrepaint } from '../engine/chart-prepaint/use-prepaint'
import { snapTargets } from '../engine/chart-snap'
import { type ChartTooltipTrigger, resolveTooltip } from '../engine/chart-tooltip'
import type { ChartMarkRef } from '../engine/context'
import type { ChartBaseProps, ChartPress, ScatterChartSeries } from '../engine/types'
import { useChartFrameSizing } from '../engine/use-chart-frame-sizing'
import { cartesianFocus } from '../engine/use-chart-keyboard'
import { useLandedHidden } from '../engine/use-chart-landed-hidden'
import { markTargetAt } from '../engine/use-chart-pointer'
import { NO_TEXTURE } from '../engine/use-chart-texture'
import { useChartToggle } from '../engine/use-chart-toggle'
import { ScatterChartChrome } from './scatter-chart-chrome'
import {
	plottedScatter,
	type ScatterMeta,
	scatterDrawing,
	scatterFormats,
	scatterLegendItems,
	scatterMetas,
} from './scatter-chart-layout'
import { ScatterChartMarks } from './scatter-chart-marks'
import { sizeLabel, useScatterChartReadout } from './use-scatter-chart-readout'

/**
 * The frame switches the point charts (Scatter / Bubble) add on top of
 * {@link ChartBaseProps}. They are axes and grid both ways, per-axis domains,
 * formats, and titles, and the hover crosshair.
 *
 * @internal
 */
export type ScatterFrameProps = {
	/**
	 * The chart's axes. `true` (the default) draws both value axes at their
	 * defaults; `false` drops the axis chrome for a bare-marks plot. The object
	 * form configures each axis under its own key: `{ min, max, format, title,
	 * grid }` for either. Both are value axes here, so each takes its own
	 * domain, tick formatter, and title; an omitted key keeps that axis's
	 * defaults.
	 * @defaultValue true
	 * @see {@link ScatterChartAxesOptions}
	 */
	axes?: boolean | ScatterChartAxesOptions
	/**
	 * The axis that keeps its tick labels when the chart has room for the
	 * labels of one axis only, as in a narrow or a short frame. The other axis
	 * draws no labels, and its room goes to the plot. The gridlines stay, and
	 * the tooltip and the data table still read each value.
	 *
	 * `'auto'` gives the labels to the axis that does not cost the short side:
	 * `'x'` in a narrow frame, where the y gutter costs width, and `'y'` in a
	 * short frame, where the x row costs height.
	 * @defaultValue 'auto'
	 */
	priorityAxis?: 'auto' | 'x' | 'y'
	/**
	 * Draw a hover crosshair. `true` draws both rules; a {@link ChartCrosshairOptions}
	 * object snaps them to the nearest point (`snap`) or drops one. Opt-in:
	 * nothing is drawn unless set.
	 */
	crosshair?: boolean | ChartCrosshairOptions
}

/**
 * Props for {@link ScatterChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type ScatterChartProps<T = never> = AccessibleName &
	Omit<ChartBaseProps<T>, 'texture' | 'aria-label' | 'aria-labelledby' | 'aspectRatio'> &
	ScatterFrameProps & {
		/**
		 * The ratio of the width to the height: a `width / height` number, a `"16/9"`
		 * string, or `false` to fall back to the frame's own height policy. An
		 * explicit `height` wins over it. {@link ChartBaseProps.aspectRatio} gives
		 * the full rules.
		 * @defaultValue '16/9'
		 */
		aspectRatio?: ChartBaseProps<T>['aspectRatio']
		/** The series to plot, one disc per parseable row; slot colors follow this order. */
		series: ScatterChartSeries<T>[]
		/**
		 * Fires when a click lands on a point, with the point's series index, the
		 * index of its row in `data`, and the {@link ChartPress} that selected it. A
		 * click within a few pixels of a disc lands on it.
		 *
		 * The cross-filter hook the cartesian charts' `onCategoryClick` is, in the
		 * address space a scatter has. A point is named by a pair and not by one id,
		 * so this does not take the module's shared `ChartItemClick`. Setting it
		 * makes the plot interactive on its own, where the pointer layer otherwise
		 * mounts only for a tooltip or a crosshair. On a touch screen, a tap fires
		 * it on either trigger. A touch opens no readout. On the keyboard, Enter and
		 * Space on the plot fire it for the point under the cursor. Space then does
		 * not scroll the page.
		 *
		 * @remarks Under a snapping crosshair (`crosshair={{ snap: true }}`), a
		 * click off every disc also fires. It reports the point that the snapped
		 * tooltip reads. That point is in the x column nearest the click, and its y
		 * is the nearest to the click in that column. It can sit far from the click.
		 */
		onPointClick?: (at: { series: number; datum: number }, press: ChartPress) => void
	}

/**
 * The held disc, as its place in the drawn `marks`, so that the hit test can
 * keep it. It is `null` when no disc is held, or when the series of the held
 * disc is hidden.
 *
 * @internal
 */
function heldDisc(
	held: ChartMarkRef | null,
	indices: number[],
): { series: number; datum: number } | null {
	if (held?.datum == null) return null

	const series = indices.indexOf(held.series)

	return series < 0 ? null : { series, datum: held.datum }
}

/** Whether two options of one axis hold the same fields. @internal */
function sameAxis(a: ChartValueAxis | undefined, b: ChartValueAxis | undefined): boolean {
	return a === b || (a !== undefined && sameFields(a, b))
}

/** Whether two `axes` props give the same axes: each axis the same by its fields. @internal */
function sameAxes(
	a: boolean | ScatterChartAxesOptions | undefined,
	b: boolean | ScatterChartAxesOptions | undefined,
): boolean {
	if (a === b) return true

	if (typeof a !== 'object' || typeof b !== 'object') return false

	return sameAxis(a.x, b.x) && sameAxis(a.y, b.y)
}

/** The count of the discs that the visible series draw. @internal */
function discCount(visible: ScatterMeta[]): number {
	return visible.reduce((count, meta) => count + meta.drawn.length, 0)
}

/**
 * The scatter's pointer hit layer, mounted only where the chart is interactive.
 * It mounts over the columns when a tooltip, a crosshair, or `onPointClick`
 * asks for the pointer.
 * The hit area stands itself down at the spark tier, where a sparkline takes no
 * hover or click. Off the render so its gates stay out of the frame's body, the
 * way {@link ScatterChartChrome} keeps the chrome's.
 * @internal
 */
function ScatterHitLayer(props: {
	plot: PlotRect
	/** The tooltip is live, so the pointer feeds a readout. */
	tooltip: boolean
	/** The resolved crosshair, or `null`; a live one wants the pointer even with no tooltip. */
	crosshair: ResolvedCrosshair | null
	/** The unique x columns' screen positions: nothing to snap to when empty. */
	centers: number[]
	/** Every visible series' marks, for the point hit test that gates the readout and isolation. */
	marks: ScatterMark[][]
	/** Each visible series' own index, aligned to `marks`: the identity the isolation keys on. */
	indices: number[]
	/** Per column, the snap stops with the point behind each: the snapped isolation's targets. */
	stops: ScatterSnapStop[][]
	trigger: ChartTooltipTrigger
	/** The consumer's point-click report; its presence alone makes the plot interactive. */
	onPointClick?: (at: { series: number; datum: number }, press: ChartPress) => void
}) {
	const { plot, tooltip, crosshair, centers, marks, indices, stops, trigger, onPointClick } = props

	if (centers.length === 0 || !(tooltip || crosshair !== null || onPointClick)) return null

	const snapping = crosshair?.snap === true

	return (
		<ChartHitArea
			plot={plot}
			centers={centers}
			markAt={markTargetAt((x, y, held, index) => {
				// The held disc's drawn position, keeping the resolution sticky across
				// the midline between overlapping discs.
				const sticky = heldDisc(held, indices)

				// Isolation mirrors the readout: on a disc (within its slack), that
				// disc; off every disc the emphasis goes to the stop the snapped
				// readout anchors (the point nearest the pointer in the snapped column).
				const hit =
					scatterMarkAt(marks, x, y, SCATTER_HIT_SLACK, sticky) ??
					(snapping ? scatterSnappedStop(stops, index, y) : null)

				return hit && { series: indices[hit.series] ?? hit.series, datum: hit.datum }
			})}
			trigger={trigger}
			snaps={snapping}
			// The hit test above names a disc, so each mark that it reports has a datum.
			onMarkClick={
				onPointClick &&
				((mark, press) => onPointClick({ series: mark.series, datum: mark.datum as number }, press))
			}
		/>
	)
}

/**
 * A multi-series scatter chart: numeric fields on both axes, one surface-ringed
 * disc per parseable row, on linear scales with clean ticks both ways. Rows
 * need no shared category set. Unlike the band-axis charts, the x field is a
 * number, and values arrive in any order, duplicates included. It therefore
 * holds up against ragged or machine-generated datasets. A point whose x or y
 * fails to parse drops out, never the scale. A `sizeKey` on a series adds the
 * bubble encoding ({@link BubbleChart} requires it). The legend toggles series,
 * the tooltip reads every series at the pointed x, and a visually-hidden data
 * table carries full value parity.
 *
 * @remarks The hover, crosshair snap, and keyboard cursor key on the sorted
 * unique x values, the way the band charts key on categories. Focus the plot to
 * drive them. The horizontal arrows walk x columns, while the vertical arrows
 * step the points at one, duplicates included. The cursor isolates the series of
 * its point, and the other series recede. The `texture` identity channel does
 * not apply to discs, so this chart does not take it.
 * @example
 * ```tsx
 * <ScatterChart
 *   aria-label="Dwell time against distance"
 *   data={stops}
 *   series={[{ xKey: 'distance', yKey: 'dwell', yName: 'Dwell' }]}
 * />
 * ```
 */
export function ScatterChart<T>(props: ScatterChartProps<T>) {
	const {
		data,
		series,
		width,
		height,
		aspectRatio = '16/9',
		axes,
		priorityAxis,
		legend,
		hiddenItems,
		defaultHiddenItems,
		onHiddenItemsChange,
		tooltip,
		crosshair,
		animate = false,
		formatValue,
		onPointClick,
		className,
		...label
	} = props

	const resolvedLegend = resolveLegend(legend)

	// An `axes` literal is new on each render of the caller, so the chart holds
	// it by the fields of each axis, and the drawing holds with it.
	const heldAxes = useStableValue(axes, sameAxes)

	// The one place the `axes` prop's boolean-or-object union is read: the draw
	// switch and each axis's domain, formatter, title, and grid participation.
	const { draw, config: axesConfig } = useMemo(() => resolveAxes(heldAxes), [heldAxes])

	// The scatter reads the intrinsic tier from its measured box, as a cartesian
	// chart does: the `data-tier` styling hook, the legend's row cap, and the
	// tick budget and number format of both value axes. The density target
	// caps the tick target, and a short box lowers it. A live ratio carries on the
	// figure, so a definite-height parent clamps the whole chart, unless a side
	// legend bands beside the plot.
	const { ref, frame, policy, aside, frameAt } = useChartFrameSizing({
		width,
		sizing: chartFrameSizing(height, aspectRatio),
		legend: resolvedLegend.value,
		entries: series.length,
		title: props.title,
		subtitle: props.subtitle,
	})

	// The defaults write numbers in the ambient locale, as a cartesian chart does.
	const { locale } = useLocale()

	const hydrated = useHydrated()

	const { format, formatX, formatSize } = scatterFormats(
		axesConfig,
		formatValue,
		locale,
		policy.compactFormat,
	)

	const { hidden, toggle } = useChartToggle(
		series.map((entry) => `${entry.xKey}:${entry.yKey}`),
		{
			value: hiddenItems,
			defaultValue: defaultHiddenItems,
			onValueChange: onHiddenItemsChange,
		},
	)

	// A series literal is new on each render of the caller, so the chart holds the
	// series by their fields, as the cartesian charts do, and the memos below hold
	// with it.
	const heldSeries = useStableValue(series, sameFieldElements)

	const scaleX = axesConfig.x?.scale

	const scaleY = axesConfig.y?.scale

	// On a log axis a point at or below zero draws no disc. The marks, the hit
	// test, the keyboard, and a click report read the drawn points, so each of
	// them reads the cut list.
	const metas = useMemo(
		() => plottedScatter(scatterMetas(data, heldSeries), { x: scaleX, y: scaleY }),
		[data, heldSeries, scaleX, scaleY],
	)

	// A hidden series keeps its place in the scales while its discs pop out. The
	// legend and the emphasis read `hidden` at once. The discs change in place,
	// with no generation.
	const { landed, land } = useLandedHidden(hidden, animate)

	const visible = useMemo(() => metas.filter((meta) => !landed.has(meta.index)), [metas, landed])

	// The sizing gives a new policy on each render, so the box holds it while its
	// fields keep their values.
	const stablePolicy = useStableValue(policy, sameFields)

	const source = useMemo(
		() => ({
			visible,
			draw,
			axes: axesConfig,
			priorityAxis: priorityAxis === 'auto' ? undefined : priorityAxis,
			formatValue,
			locale,
		}),
		[visible, draw, axesConfig, priorityAxis, formatValue, locale],
	)

	const drawing = useMemo(
		() =>
			scatterDrawing(source, { width: frame.width, height: frame.height, policy: stablePolicy }),
		[source, frame.width, frame.height, stablePolicy],
	)

	const { plot, xScale, yScale, xTicks, yTicks, titles, series: list } = drawing

	// A chart that mounts after hydration measures before its first paint, so it
	// lays out no prepaint. A box that does not follow its width, and a cloud of
	// more discs than the prepaint draws, take no prepaint. No memo: the source
	// holds only closures, and the frame runs its step search once for the mount.
	const prepainted = usePrepaint(
		frame.width,
		!hydrated && frameAt !== null && discCount(visible) <= MAX_PREPAINT_DISCS,
	)

	const prepaint =
		prepainted && frameAt
			? scatterScene({
					heightAt: (chartWidth) => frameAt(chartWidth).height,
					drawingAt: (chartWidth, chartHeight) =>
						scatterDrawing(source, {
							width: chartWidth,
							height: chartHeight,
							policy: frameAt(chartWidth).policy,
						}),
				})
			: null

	// The sorted unique x values are the scatter's categories: the hover index,
	// snap columns, keyboard cursor, and readout all key on them. A point that
	// draws no disc keeps its column, so the readout still reads it. Its column
	// holds no snap stop, so the keyboard steps over it.
	const uniqueXs = useMemo(() => uniqueXValues(visible.map((meta) => meta.points)), [visible])

	const bandPositions = useMemo(
		() => (xScale !== null && yScale !== null ? uniqueXs.map((x) => xScale.map(x)) : []),
		[uniqueXs, xScale, yScale],
	)

	// The snap stops kept whole (position and point identity together), so the
	// crosshair reads the positions while the isolation names the disc behind
	// the stop the tooltip anchors.
	const snapStops = useMemo(
		() =>
			xScale !== null && yScale !== null
				? scatterSnapStops(
						visible.map((meta) => meta.drawn),
						uniqueXs,
						yScale.map,
					)
				: [],
		[visible, uniqueXs, xScale, yScale],
	)

	const snapColumns = useMemo(() => scatterSnapColumns(snapStops), [snapStops])

	const allMarks = list.map((entry) => entry.marks)

	const indices = useMemo(() => list.map((entry) => entry.index), [list])

	// The series behind each keyboard stop, so the cursor recedes the other
	// series, as a cartesian cursor does. One visible series has none to recede.
	const stopSeries = useMemo(
		() => (indices.length > 1 ? scatterSnapSeries(snapStops, indices) : undefined),
		[snapStops, indices],
	)

	// A point named by its series and its place in the drawn points, reported by
	// its row in `data`.
	const reportPoint =
		onPointClick &&
		((at: { series: number; datum: number }, press: ChartPress) =>
			onPointClick(
				{
					series: at.series,
					datum: metas[at.series]?.drawn[at.datum]?.row ?? at.datum,
				},
				press,
			))

	// Enter or Space on a keyboard stop reports the point behind that stop.
	const activatePoint =
		reportPoint &&
		((column: number, press: ChartPress, stop: number) => {
			const hit = snapStops[column]?.[stop]

			if (hit) reportPoint({ series: indices[hit.series] ?? hit.series, datum: hit.datum }, press)
		})

	const readout = useScatterChartReadout(visible, uniqueXs, format, formatX, formatSize)

	// A keyboard stop speaks its one point: the x, the series, and the value with
	// its size. The readout joins the points that share an x, so it cannot tell
	// the stops of one column apart.
	const describePoint = (column: number, _series: number | null, stop: number) => {
		const hit = snapStops[column]?.[stop]

		const meta = hit && visible[hit.series]

		const point = hit && meta?.drawn[hit.datum]

		const x = uniqueXs[column]

		if (!meta || !point || x === undefined) return null

		return `${formatX(x)}, ${meta.label}: ${scatterPointText(point, format, sizeLabel(meta, formatSize))}`
	}

	const rails = resolveCrosshair(crosshair)

	const { show: showTooltip, trigger } = resolveTooltip(tooltip)

	const legendItems = scatterLegendItems(metas, resolvedLegend.value)

	return (
		<ChartFrame
			{...label}
			prepaint={prepaint && <HeldPrepaint sources={[prepaint]} texture={NO_TEXTURE} />}
			fullscreen={<ScatterChart {...props} />}
			ref={ref}
			frame={frame}
			legend={
				legendItems && (
					<ChartLegend
						items={legendItems}
						hidden={hidden}
						onToggle={toggle}
						placement={resolvedLegend.placement}
						panel={aside}
						maxRows={policy.legendRows}
						inert={resolvedLegend.inert}
					/>
				)
			}
			legendPlacement={resolvedLegend.placement}
			readout={readout}
			hidden={hidden}
			seriesCount={metas.length}
			emphasizeMarks
			tooltip={showTooltip}
			snap={snapTargets(rails, bandPositions, snapColumns)}
			focus={cartesianFocus(bandPositions, snapColumns, 'vertical', undefined, stopSeries)}
			describePoint={describePoint}
			keyboardEmphasis
			onActivate={activatePoint}
			className={className}
		>
			<ScatterChartChrome
				plot={plot}
				spark={drawing.spark}
				axes={drawing.axes}
				labels={drawing.labels}
				xGrid={drawing.grid.x}
				yGrid={drawing.grid.y}
				xScale={xScale}
				yScale={yScale}
				xTicks={xTicks}
				yTicks={yTicks}
				titles={titles}
			/>

			{rails && (
				<ChartCrosshair
					plot={plot}
					crosshair={rails}
					bandPositions={bandPositions}
					valuePoints={snapColumns}
				/>
			)}

			<ChartMarksLayer animate={animate}>
				<ScatterChartMarks list={list} animate={animate} hidden={hidden} onExitComplete={land} />
			</ChartMarksLayer>

			<ScatterHitLayer
				plot={plot}
				tooltip={showTooltip}
				crosshair={rails}
				centers={bandPositions}
				marks={allMarks}
				indices={indices}
				stops={snapStops}
				trigger={trigger}
				onPointClick={reportPoint}
			/>
		</ChartFrame>
	)
}
