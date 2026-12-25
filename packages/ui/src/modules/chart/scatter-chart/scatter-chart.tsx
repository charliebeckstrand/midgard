'use client'

import { useCallback, useMemo } from 'react'
import { useHydrated } from '../../../hooks/use-hydrated'
import { useStableValue } from '../../../hooks/use-stable-value'
import { resolveLegend } from '../../../plot/legend/schema'
import type { ChartPress } from '../../../plot/press'
import { useLocale } from '../../../providers/locale/context'
import type { AccessibleName } from '../../../types/accessible-name'
import { sameElements, sameFieldElements, sameFields } from '../../../utilities/same-elements'
import type { ChartValueAxis, ScatterChartAxesOptions } from '../engine/chart-axes/schema'
import { resolveAxes } from '../engine/chart-axes/schema'
import { SCATTER_HIT_SLACK } from '../engine/chart-constants'
import type { ChartCrosshairOptions, ResolvedCrosshair } from '../engine/chart-crosshair'
import { ChartCrosshair, resolveCrosshair } from '../engine/chart-crosshair'
import { ChartFrame } from '../engine/chart-frame/frame'
import { chartFrameSizing } from '../engine/chart-frame/sizing'
import type { ScatterDatum, ScatterMark, ScatterSnapStop } from '../engine/chart-geometry/scatter'
import {
	scatterMarkAt,
	scatterPointText,
	scatterSnapColumns,
	scatterSnapSeries,
	scatterSnapStops,
	scatterSnappedStop,
	uniqueXValues,
} from '../engine/chart-geometry/scatter'
import { ChartHitArea, readsPointer } from '../engine/chart-hit-area'
import { stackedLegendRows } from '../engine/chart-legend/fit-rules'
import { ChartLegend } from '../engine/chart-legend/legend'
import { ChartMarksLayer } from '../engine/chart-marks/layer'
import type { PlotRect } from '../engine/chart-orientation'
import { HeldPrepaint } from '../engine/chart-prepaint/prepaint'
import { MAX_PREPAINT_DISCS, scatterScene } from '../engine/chart-prepaint/scatter'
import { usePrepaint } from '../engine/chart-prepaint/use-prepaint'
import { snapTargets } from '../engine/chart-snap'
import type { ChartTooltipTrigger } from '../engine/chart-tooltip'
import { resolveTooltip } from '../engine/chart-tooltip'
import type { ChartMarkRef, ChartSelectionKey } from '../engine/context'
import type { ChartBaseProps, ScatterChartSeries } from '../engine/types'
import { useChartFrameSizing } from '../engine/use-chart-frame-sizing'
import { cartesianFocus } from '../engine/use-chart-keyboard'
import { playsExit, useLandedHidden } from '../engine/use-chart-landed-hidden'
import { useChartMenuReadsMark } from '../engine/use-chart-menu'
import type { ChartMarkAt, ChartPins } from '../engine/use-chart-pointer'
import { markTargetAt } from '../engine/use-chart-pointer'
import { NO_TEXTURE } from '../engine/use-chart-texture'
import { useChartToggle } from '../engine/use-chart-toggle'
import { ScatterChartChrome } from './scatter-chart-chrome'
import type { ScatterMeta } from './scatter-chart-layout'
import {
	plottedScatter,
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
	 * defaults; `false` drops the axis chrome, gridlines included, for a bare-marks plot. The object
	 * form configures each axis under its own key: `{ min, max, format, title,
	 * grid }` for either. Both are value axes here, so each takes its own
	 * domain, tick formatter, and title; an omitted key keeps that axis's
	 * defaults. `priority` names the axis that keeps its labels in a frame with
	 * room for one axis only.
	 * @defaultValue true
	 * @see {@link ScatterChartAxesOptions}
	 */
	axes?: boolean | ScatterChartAxesOptions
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
		 * makes the plot interactive on its own. The pointer layer otherwise mounts
		 * only for a tooltip, a crosshair, or a menu that reads the mark. On a touch
		 * screen, a tap fires it on either trigger. A touch opens no readout. On the
		 * keyboard, Enter and Space on the plot fire it for the point under the
		 * cursor. Space then does not scroll the page.
		 *
		 * @remarks Under a snapping crosshair (`crosshair={{ snap: true }}`), a
		 * click off every disc also fires. It reports the point that the snapped
		 * tooltip reads. That point is in the x column nearest the click, and its y
		 * is the nearest to the click in that column. It can sit far from the click.
		 */
		onPointClick?: (at: { series: number; datum: number }, press: ChartPress) => void
		/**
		 * The points that read as selected, each by its series index and the index
		 * of its row in `data`, as `onPointClick` reports them. Their discs keep
		 * full strength, and each other disc recedes with the dim of a legend
		 * hover. A hover never re-lights a disc while a selection is held. Pair it
		 * with `onPointClick` to hold a selection. An empty list, or no list,
		 * selects nothing. A point that draws no disc selects nothing either:
		 *
		 * - a row that does not parse;
		 * - a value at or below zero on a log axis;
		 * - a point of a series toggled off.
		 *
		 * The keyboard cursor says "selected" on a step onto a selected point.
		 * After Enter or Space, a change of the selection for the point under the
		 * cursor speaks its new state.
		 */
		selectedPoints?: readonly { series: number; datum: number }[]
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

/**
 * The hit test of the points. It reads every visible series' `marks`. `indices`
 * holds the own index of each series, aligned to `marks`: the identity the
 * isolation keys on. `stops` holds the snap stops of each column, or `null` for
 * a crosshair that does not snap.
 *
 * @internal
 */
function scatterPointAt(
	marks: ScatterMark[][],
	indices: number[],
	stops: ScatterSnapStop[][] | null,
): ChartMarkAt {
	return (x, y, held, index) => {
		// The held disc's drawn position, keeping the resolution sticky across
		// the midline between overlapping discs.
		const sticky = heldDisc(held, indices)

		// Isolation mirrors the readout: on a disc (within its slack), that
		// disc; off every disc the emphasis goes to the stop the snapped
		// readout anchors (the point nearest the pointer in the snapped column).
		const hit =
			scatterMarkAt(marks, x, y, SCATTER_HIT_SLACK, sticky) ??
			(stops && scatterSnappedStop(stops, index, y))

		return hit && { series: indices[hit.series] ?? hit.series, datum: hit.datum }
	}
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

	return sameAxis(a.x, b.x) && sameAxis(a.y, b.y) && a.priority === b.priority
}

/** The count of the discs that the visible series draw. @internal */
function discCount(visible: ScatterMeta[]): number {
	return visible.reduce((count, meta) => count + meta.drawn.length, 0)
}

/**
 * The scatter's pointer hit layer, mounted only where the chart is interactive.
 * It mounts over the columns when something reads the pointer
 * ({@link readsPointer}).
 * The hit area stands itself down at the spark tier, where a sparkline takes no
 * hover or click. Off the render so its gates stay out of the frame's body, the
 * way {@link ScatterChartChrome} keeps the chrome's.
 * @internal
 */
function ScatterHitLayer(props: {
	plot: PlotRect
	/** The tooltip is live, so the pointer feeds a readout. */
	tooltip: boolean
	/** The context menu reads the point that it opens on. */
	menu: boolean
	/** The resolved crosshair, or `null`; a live one wants the pointer even with no tooltip. */
	crosshair: ResolvedCrosshair | null
	/** The unique x columns' screen positions: nothing to snap to when empty. */
	centers: number[]
	/** The point hit test ({@link scatterPointAt}) that gates the readout and isolation. */
	markAt: ChartMarkAt
	/** The column of a drawn point, which the readout of a disc reads. */
	columnAt: (mark: ChartMarkRef) => number | null
	trigger: ChartTooltipTrigger
	/** The columns that a click can pin, by their x value. */
	pins: () => ChartPins
	/** The consumer's point-click report; its presence alone makes the plot interactive. */
	onPointClick?: (at: { series: number; datum: number }, press: ChartPress) => void
}) {
	const { plot, tooltip, menu, crosshair, centers, markAt, columnAt, trigger, pins, onPointClick } =
		props

	if (centers.length === 0 || !readsPointer({ tooltip, menu, crosshair, onPress: onPointClick })) {
		return null
	}

	const snapping = crosshair?.snap === true

	return (
		<ChartHitArea
			plot={plot}
			centers={centers}
			markAt={markTargetAt(markAt)}
			markIndex={columnAt}
			trigger={trigger}
			pins={pins}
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
 * bubble encoding ({@link BubbleChart} requires it), and a `nameKey` names each
 * point in the readouts. The legend toggles series,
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
		legend,
		hiddenItems,
		defaultHiddenItems,
		onHiddenItemsChange,
		tooltip,
		crosshair,
		animate = false,
		formatValue,
		onPointClick,
		selectedPoints,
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

	const { hidden, toggle } = useChartToggle(
		series.map((entry) => `${entry.xKey}:${entry.yKey}`),
		{
			value: hiddenItems,
			defaultValue: defaultHiddenItems,
			onValueChange: onHiddenItemsChange,
		},
	)

	// A series that the reader switched off holds the default legend open.
	const switchedOff = hidden.size > 0

	// The scatter reads the intrinsic tier from its measured box at the floor of
	// its width on the ladder, as a cartesian chart does: the `data-tier` styling hook, the legend's row cap, and the
	// tick budget and number format of both value axes. The density target
	// caps the tick target, and a short box lowers it. A live ratio carries on the
	// figure, so a definite-height parent clamps the whole chart, unless a side
	// legend bands beside the plot.
	const { ref, frame, policy, aside, frameAt } = useChartFrameSizing({
		width,
		sizing: chartFrameSizing(height, aspectRatio),
		legend: resolvedLegend.value,
		entries: series.length,
		switchedOff,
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
	const { landed, land } = useLandedHidden(hidden, playsExit(animate, frame.width))

	const visible = useMemo(() => metas.filter((meta) => !landed.has(meta.index)), [metas, landed])

	// The sizing gives a new policy on each render, so the box holds it while its
	// fields keep their values.
	const stablePolicy = useStableValue(policy, sameFields)

	const source = useMemo(
		() => ({ visible, draw, axes: axesConfig, formatValue, locale }),
		[visible, draw, axesConfig, formatValue, locale],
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
	// holds only closures, and the server render runs the step search once.
	const prepainted = usePrepaint(
		frame.width,
		!hydrated && frameAt !== null && discCount(visible) <= MAX_PREPAINT_DISCS,
	)

	const legendItems = scatterLegendItems(metas, resolvedLegend.value, switchedOff)

	const boxAt = frameAt?.(stackedLegendRows(legendItems))

	const prepaint =
		prepainted && boxAt
			? scatterScene({
					heightAt: (chartWidth) => boxAt(chartWidth).height,
					drawingAt: (chartWidth, chartHeight) =>
						scatterDrawing(source, {
							width: chartWidth,
							height: chartHeight,
							policy: boxAt(chartWidth).policy,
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

	// A wide disc reaches over the columns beside its own, so the column nearest
	// the pointer can hold another point than the disc under it.
	const columnAt = useCallback(
		(mark: ChartMarkRef) => {
			const point = mark.datum === null ? undefined : metas[mark.series]?.drawn[mark.datum]

			const column = point === undefined ? -1 : uniqueXs.indexOf(point.x)

			return column < 0 ? null : column
		},
		[metas, uniqueXs],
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

	// The point behind a keyboard stop.
	const stopPoint = (column: number, stop: number) => {
		const hit = snapStops[column]?.[stop]

		return hit ? { series: indices[hit.series] ?? hit.series, datum: hit.datum } : null
	}

	// Enter or Space on a keyboard stop reports its point.
	const activatePoint =
		reportPoint &&
		((column: number, press: ChartPress, stop: number) => {
			const at = stopPoint(column, stop)

			if (at) reportPoint(at, press)
		})

	// The held selection, as the drawn points of each series. A point that draws
	// no disc lights nothing. A selection of such points alone would recede every
	// disc, so it keeps only the drawn points. It is held while its members stay
	// the same.
	const selection = useStableValue(
		drawnSelection(metas, hidden, selectedPoints),
		sameDrawnSelection,
	)

	const rowCount = data.length

	// A selected point keys on its series and its row in `data`, because the
	// points of one x column share the hover index.
	const selected = useMemo(
		() => selectionKeys(selection, metas, rowCount),
		[selection, metas, rowCount],
	)

	const selectionKey = useMemo<ChartSelectionKey>(
		() => ({
			mark: (series, datum) => pointKey(metas[series], datum, rowCount),
			stop: (column, _series, stop) => {
				const hit = snapStops[column]?.[stop]

				return hit ? pointKey(visible[hit.series], hit.datum, rowCount) : null
			},
		}),
		[metas, visible, snapStops, rowCount],
	)

	const readout = useScatterChartReadout(visible, uniqueXs, format, formatX, formatSize)

	// The text of one point: its name, the x, the series, and the value with its
	// size. The readout joins the points that share an x, so it cannot tell them
	// apart.
	const pointText = (meta: ScatterMeta | undefined, point: ScatterDatum | undefined) =>
		meta && point
			? [
					point.name,
					formatX(point.x),
					`${meta.label}: ${scatterPointText(point, format, sizeLabel(meta, formatSize))}`,
				]
					.filter((part) => part !== null)
					.join(', ')
			: null

	// A keyboard stop speaks its one point.
	const describePoint = (column: number, _series: number | null, stop: number) => {
		const hit = snapStops[column]?.[stop]

		const meta = hit && visible[hit.series]

		return pointText(meta, hit && meta?.drawn[hit.datum])
	}

	// The context menu names its one point. It reads the name while it renders, so
	// this is a plain function and not a stable event.
	const namePoint = (row: number, series: number | null) => {
		const meta = series === null ? undefined : metas[series]

		return pointText(
			meta,
			meta?.drawn.find((point) => point.row === row),
		)
	}

	const rails = resolveCrosshair(crosshair)

	const pointAt = scatterPointAt(allMarks, indices, rails?.snap ? snapStops : null)

	const markPoint = (mark: ChartMarkRef) => {
		const disc = heldDisc(mark, indices)

		return (disc && allMarks[disc.series]?.[disc.datum]) ?? null
	}

	const focus = cartesianFocus(bandPositions, snapColumns, 'vertical', undefined, stopSeries)

	const { show: showTooltip, trigger } = resolveTooltip(tooltip)

	const menuReadsMark = useChartMenuReadsMark(props.contextMenu)

	return (
		<ChartFrame
			{...label}
			prepaint={prepaint && <HeldPrepaint source={prepaint} texture={NO_TEXTURE} />}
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
			focus={focus}
			describePoint={describePoint}
			keyboardEmphasis
			onActivate={activatePoint}
			selected={selected}
			selectionKey={selectionKey}
			nameMark={namePoint}
			menuPoints={{
				row: ({ series, datum }) =>
					datum === null ? null : (metas[series]?.drawn[datum]?.row ?? null),
				stop: stopPoint,
				at: pointAt,
			}}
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
				<ScatterChartMarks
					list={list}
					animate={animate}
					hidden={hidden}
					selected={selection}
					onExitComplete={land}
				/>
			</ChartMarksLayer>

			<ScatterHitLayer
				plot={plot}
				tooltip={showTooltip}
				menu={menuReadsMark}
				crosshair={rails}
				centers={bandPositions}
				markAt={pointAt}
				columnAt={columnAt}
				trigger={trigger}
				pins={() => ({ keys: uniqueXs.map(String), points: focus.points, markPoint })}
				onPointClick={reportPoint}
			/>
		</ChartFrame>
	)
}

/**
 * The key of a drawn point in the held selection: its series and its row in
 * `data`, as one number. `null` for a datum that draws no disc.
 */
function pointKey(meta: ScatterMeta | undefined, datum: number, rows: number): number | null {
	const row = meta?.drawn[datum]?.row

	return meta && row !== undefined ? meta.index * rows + row : null
}

/**
 * The drawn points of `selectedPoints`, as the index of each in the `drawn`
 * points of its series, by series. `null` where no point draws a disc. A
 * hidden series draws no disc.
 */
function drawnSelection(
	metas: ScatterMeta[],
	hidden: ReadonlySet<number>,
	points: readonly { series: number; datum: number }[] | undefined,
): ReadonlyMap<number, readonly number[]> | null {
	const drawn = new Map<number, number[]>()

	for (const point of points ?? []) {
		const meta = metas[point.series]

		const at =
			meta && !hidden.has(meta.index) ? meta.drawn.findIndex((d) => d.row === point.datum) : -1

		if (meta && at >= 0) drawn.set(meta.index, [...(drawn.get(meta.index) ?? []), at])
	}

	return drawn.size > 0 ? drawn : null
}

/** Whether two drawn selections hold the same points in the same order. */
function sameDrawnSelection(
	a: ReadonlyMap<number, readonly number[]> | null,
	b: ReadonlyMap<number, readonly number[]> | null,
): boolean {
	if (a === b) return true

	if (a === null || b === null || a.size !== b.size) return false

	return [...a].every(([series, points]) => sameElements(points, b.get(series) ?? []))
}

/** The keys ({@link pointKey}) of a drawn selection, or `null` for none. */
function selectionKeys(
	selection: ReadonlyMap<number, readonly number[]> | null,
	metas: ScatterMeta[],
	rows: number,
): ReadonlySet<number> | null {
	if (selection === null) return null

	return new Set(
		[...selection].flatMap(([series, points]) =>
			points.flatMap((datum) => pointKey(metas[series], datum, rows) ?? []),
		),
	)
}
