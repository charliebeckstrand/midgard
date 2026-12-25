'use client'

import type { ReactElement, ReactNode } from 'react'
import { legendAside } from '../../../../plot/legend/schema'
import type { AccessibleName } from '../../../../types/accessible-name'
import { once } from '../../../../utilities/once'
import { ChartCartesianAxes } from '../chart-axes/cartesian'
import { ChartCallouts } from '../chart-callouts'
import type { CartesianDrawing } from '../chart-cartesian/drawing'
import type { ChartCrosshairOptions } from '../chart-crosshair'
import { ChartCrosshair, resolveCrosshair } from '../chart-crosshair'
import type { ChartLineSeries } from '../chart-geometry/line'
import type { Occupant } from '../chart-geometry/occupancy'
import { RULE_BREAKS, findOccupants } from '../chart-geometry/occupancy'
import { ChartHitArea, readsPointer } from '../chart-hit-area'
import type { RuleStop, ThinMark } from '../chart-hit-test'
import { thinMarksAt } from '../chart-hit-test'
import { ChartLegend, ChartLegendReferences } from '../chart-legend/legend'
import { ChartMarksLayer } from '../chart-marks/layer'
import type { ChartOrientation } from '../chart-orientation'
import type { PlotTextFrame } from '../chart-plot-text'
import { plotText } from '../chart-plot-text'
import type { CartesianScenes, PrepaintMarks } from '../chart-prepaint/cartesian'
import { cartesianScenes, plotTextParts } from '../chart-prepaint/cartesian'
import type { ScenePart } from '../chart-prepaint/prepaint'
import {
	ChartPrepaint,
	MAX_TEXT_PREPAINT_STEPS,
	ServerPrepaint,
	cappedSteps,
} from '../chart-prepaint/prepaint'
import type { RangePlot } from '../chart-range-band'
import { ChartRangeBand, ChartRangeLabel } from '../chart-range-band'
import { referenceText } from '../chart-reference'
import { ChartReferenceLines, ChartReferenceList, pointerRules } from '../chart-reference-lines'
import { snapTargets, snappedSeriesAt } from '../chart-snap'
import { resolveTooltip } from '../chart-tooltip'
import type { ChartValueLabelOptions } from '../chart-value-labels'
import { ChartValueLabels } from '../chart-value-labels'
import type { ChartTarget } from '../context'
import { markTarget, targetMark } from '../context'
import type { CartesianChartProps } from '../types'
import type { CartesianChart, PrepaintDrawing } from '../use-chart-cartesian'
import { cartesianFocus } from '../use-chart-keyboard'
import { useChartMenuReadsMark } from '../use-chart-menu'
import type { ChartMarkAt, ChartTargetAt } from '../use-chart-pointer'
import type { ChartTexture } from '../use-chart-texture'
import { NO_TEXTURE } from '../use-chart-texture'
import type { ChartFrameProps } from './frame'
import { ChartFrame, plotName } from './frame'

/**
 * Per category, the value-axis stops of a cartesian chart, and the series
 * behind each stop in the same order.
 *
 * @internal
 */
export type CartesianStops = {
	/** Per category, the value-axis position of each stop. */
	points: number[][]
	/** Per category, the series index behind each stop. */
	series: number[][]
}

/** Props for {@link ChartCartesianFrame}. @internal */
export type ChartCartesianFrameProps = AccessibleName &
	Pick<ChartFrameProps, 'title' | 'subtitle' | 'contextMenu'> &
	Pick<CartesianChartProps<unknown>, 'crosshair' | 'tooltip' | 'animate' | 'references'> & {
		/** The resolved chart the frame reads its sizing, tier, legend, and readout off. */
		chart: CartesianChart
		/** A fresh copy of the chart for the menu's fullscreen view. */
		fullscreen: ReactElement
		/** The chart's own marks, which the marks layer wraps. */
		marks: ReactNode
		/**
		 * The marks of the chart in the drawing at a size, for the drawing before
		 * the box is measured ({@link ChartPrepaint}), with what they put in the
		 * plot before the frame places its text, as `occupants` and `valueLabels`
		 * give it to the measured drawing. The chart builds them with the geometry
		 * that builds `marks`. It returns `null` where its marks have
		 * no prepaint, and a chart with no prepaint leaves it unset: the box then
		 * stays empty until it has a width.
		 */
		prepaint?: (drawing: CartesianDrawing) => PrepaintMarks | null
		/**
		 * Chrome under the marks and over the axes, out of the marks layer: it
		 * does not replay on a data change, and it does not recede with the marks.
		 * The track of a bar chart.
		 */
		underlay?: ReactNode
		/**
		 * The mark under the pointer: a bar or a wash. The frame resolves the thin
		 * marks first (the lines under `lineHits`, and the reference rules), and
		 * adds the snapped fallback off the marks, so this reads only the other
		 * drawn marks.
		 */
		markAt: ChartMarkAt
		/**
		 * The crosshair to draw when the `crosshair` prop is unset.
		 * @defaultValue no crosshair.
		 */
		defaultCrosshair?: ChartCrosshairOptions
		/**
		 * Draw the crosshair over the marks, as a bar chart does. Off, the crosshair
		 * draws under the marks, as on the line charts.
		 * @defaultValue false
		 */
		crosshairOver?: boolean
		/**
		 * The stops that the crosshair and the tooltip snap to, and that isolate a
		 * mark off the marks.
		 * @defaultValue the chart's own snap points and series.
		 */
		snapStops?: CartesianStops
		/**
		 * The stops that the keyboard cursor walks.
		 * @defaultValue {@link ChartCartesianFrameProps.snapStops}
		 */
		focusStops?: CartesianStops
		/**
		 * Which series draw bars: every series, or each series that the function
		 * picks. Off the marks, a snapped bar stop isolates its one bar, and a line
		 * or an area stop isolates its whole series.
		 * @defaultValue false
		 */
		bars?: boolean | ((series: number) => boolean)
		/**
		 * The things that the chart puts in its plot before the frame places a
		 * label: each drawn bar, and each bar value with its category. The frame
		 * starts its list of the plot with them, and each label that it places
		 * keeps off the kinds that its rule names (`LABEL_RULES` of
		 * `chart-geometry/occupancy.ts`).
		 */
		occupants?: readonly Occupant[]
		/**
		 * The value labels of the chart. With `references`, each value rule draws
		 * its label on it in place of its hover tooltip, its keyboard stop, and its
		 * legend chip.
		 */
		labels?: ChartValueLabelOptions
		/**
		 * The drawn line and area series, in the order the labels resolve their
		 * overlaps. They carry the point value labels, and their point markers break
		 * the reference rules. The standing reference labels keep clear of their
		 * lines and markers where they can. Omitted, no value label layer mounts, no
		 * rule breaks for a point, and the reference labels place without regard to
		 * the marks.
		 */
		valueLabels?: readonly ChartLineSeries[]
		/**
		 * Whether the frame catches each line of `valueLabels` as a thin mark,
		 * with the reference rules, in one hit test ({@link thinMarksAt}). Off, as
		 * on an area chart that catches a series by its wash, only the rules are
		 * thin marks.
		 * @defaultValue false
		 */
		lineHits?: boolean
		className?: string
	}

/**
 * The thin marks that a held target holds among `strokes`: each of its rules,
 * and the line of each whole series among its marks. A bar or a disc holds
 * none.
 *
 * @internal
 */
function heldThinMarks(held: ChartTarget | null, strokes: readonly ChartLineSeries[]): ThinMark[] {
	if (held === null) return []

	const lines = held.marks.flatMap((mark): ThinMark[] => {
		if (mark.datum !== null) return []

		const line = strokes.findIndex((entry) => entry.index === mark.series)

		return line < 0 ? [] : [{ line }]
	})

	return [...lines, ...held.rules.map((rule) => ({ rule }))]
}

/** What {@link cartesianTargetAt} resolves the pointer against. @internal */
type CartesianHit = {
	orientation: ChartOrientation
	/** The lines that the frame catches as thin marks, in paint order. */
	strokes: readonly ChartLineSeries[]
	/** Where each rule that takes the pointer stands, or `null` ({@link pointerRules}). */
	rules: readonly (RuleStop | null)[]
	/** The hit test of the other marks of the chart, or `null` where it reads no mark. */
	markAt: ChartMarkAt | null
	/** The stops of the snapped readout, or `null` where the readout does not snap. */
	snap: CartesianStops | null
	/** Which series draw bars. */
	bars: boolean | ((series: number) => boolean)
	/** The count of categories that the pointer resolves, or 0 where it resolves none. */
	count: number
}

/** What {@link cartesianHit} reads from the frame. @internal */
type CartesianHitInput = Pick<CartesianHit, 'orientation' | 'rules' | 'bars' | 'count'> & {
	/** Whether something reads the mark under the pointer ({@link readsPointer}). */
	readsMarks: boolean
	/** The hit test of the other marks of the chart. */
	markAt: ChartMarkAt
	/** Whether the frame catches the lines of `lines` as thin marks. */
	lineHits: boolean
	/** The visible line and area series, in paint order. */
	lines: readonly ChartLineSeries[] | undefined
	/** Whether the readout snaps, and the stops it snaps to. */
	snapping: boolean
	snap: CartesianStops
}

/**
 * What the hit area of a cartesian chart reads, or `null` where it reads
 * nothing. Where nothing reads the mark under the pointer (`readsMarks` off), it reads the rules alone, and only where a rule takes the
 * pointer. It then reads no mark and resolves no category.
 *
 * @internal
 */
function cartesianHit(input: CartesianHitInput): CartesianHit | null {
	const { readsMarks, lineHits, lines, snapping, snap, ...hit } = input

	if (readsMarks) {
		return { ...hit, strokes: lineHits ? (lines ?? []) : [], snap: snapping ? snap : null }
	}

	return hit.rules.some((stop) => stop !== null)
		? { ...hit, strokes: [], markAt: null, snap: null, count: 0 }
		: null
}

/**
 * The target of the thin marks in reach: the whole series of each line, and
 * each rule. It reads the data where it holds a line or a category rule, as
 * the readout of a category reads both. `null` where none is in reach.
 *
 * @internal
 */
function thinTarget(
	marks: readonly ThinMark[],
	strokes: readonly ChartLineSeries[],
	stops: readonly (RuleStop | null)[],
): ChartTarget | null {
	const series = marks.flatMap((mark) => {
		const stroke = mark.line === undefined ? undefined : strokes[mark.line]

		return stroke ? [{ series: stroke.index, datum: null }] : []
	})

	const rules = marks.flatMap((mark) => (mark.rule === undefined ? [] : [mark.rule]))

	if (series.length + rules.length === 0) return null

	return {
		marks: series,
		rules,
		data: series.length > 0 || rules.some((rule) => stops[rule]?.band === true),
	}
}

/**
 * The stop that a snapping readout anchors in the column of `index`, nearest
 * `value` along the value axis, or `null` where the readout does not snap. A
 * bar's stop isolates that one bar, and a line's or an area's stop its whole
 * series.
 *
 * @internal
 */
function snappedTarget(hit: CartesianHit, index: number | null, value: number): ChartTarget | null {
	if (hit.snap === null || index === null) return null

	const series = snappedSeriesAt(hit.snap.points, hit.snap.series, index, value)

	if (series === null) return null

	const bar = typeof hit.bars === 'function' ? hit.bars(series) : hit.bars

	return markTarget({ series, datum: bar ? index : null })
}

/**
 * The hit test of a cartesian chart. The thin marks resolve first: the lines
 * and the rules in reach, in one hit test ({@link thinMarksAt}), and each of
 * them joins the target ({@link thinTarget}). Off every thin mark, the other
 * marks of the chart resolve: its fills and its bars. Off every mark, a
 * snapping readout emphasizes the stop that the tooltip anchors in the column
 * ({@link snappedTarget}).
 *
 * @internal
 */
function cartesianTargetAt(hit: CartesianHit): ChartTargetAt {
	// The first pointer read builds the traces, so a render builds none.
	const traces = once(() => hit.strokes.map(({ geometry }) => geometry.trace()))

	const vertical = hit.orientation === 'vertical'

	return (x, y, held, index) => {
		const [band, value] = vertical ? [x, y] : [y, x]

		const thin = thinMarksAt(traces(), hit.rules, band, value, heldThinMarks(held, hit.strokes))

		if (thin.length > 0) return thinTarget(thin, hit.strokes, hit.rules)

		const direct = hit.markAt?.(x, y, targetMark(held), index) ?? null

		return direct === null ? snappedTarget(hit, index, value) : markTarget(direct)
	}
}

/**
 * The legend of a cartesian chart, and the footer of its rules under the
 * figure. No legend resolves for a lone series with `legend` unset, unless
 * the reader switched off that series or a rule. A stacked
 * legend holds the series alone. The footer holds its rules out of the aspect
 * box, as a row of chips or as notes (`legend.references.variant`), so they
 * take no height from the plot. A side panel holds the rules in its
 * References section.
 *
 * @internal
 */
function cartesianLegend(chart: CartesianChart): { legend: ReactNode; footer: ReactNode } {
	const { resolvedLegend, legendItems, referenceItems } = chart

	if (!legendItems) return { legend: null, footer: null }

	const panel = legendAside(resolvedLegend.value)

	return {
		legend: (
			<ChartLegend
				items={legendItems}
				references={panel ? referenceItems : undefined}
				referenceVariant={resolvedLegend.referenceVariant}
				hidden={chart.hidden}
				referenceHidden={chart.referenceHidden}
				onToggle={chart.toggleSeries}
				onToggleReference={chart.toggleReference}
				placement={resolvedLegend.placement}
				panel={panel}
				maxRows={chart.legendRows}
				texture={chart.tex.active}
				inert={resolvedLegend.inert}
			/>
		),
		footer: !panel && referenceItems.length > 0 && (
			<ChartLegendReferences
				references={referenceItems}
				variant={resolvedLegend.referenceVariant}
				hidden={chart.referenceHidden}
				onToggle={chart.toggleReference}
				inert={resolvedLegend.inert}
			/>
		),
	}
}

/** The HTML layer over the drawing: the callouts, and the label of a range that runs. @internal */
function cartesianLayer(chart: CartesianChart, plot: RangePlot, callouts: ReactNode): ReactNode {
	if (!chart.range) return callouts

	return (
		<>
			{callouts}

			<ChartRangeLabel {...plot} width={chart.frame.width} categories={chart.range.labels} />
		</>
	)
}

/**
 * The text of the plot of a cartesian chart in a drawing of the prepaint
 * ({@link plotText}): the drawing at a size, with what the chart reads apart
 * from the size, placed as the measured frame places it.
 *
 * @internal
 */
function prepaintText(
	chart: CartesianChart,
	{ references, labels }: Pick<ChartCartesianFrameProps, 'references' | 'labels'>,
) {
	return (drawing: PrepaintDrawing, drawn: PrepaintMarks): ScenePart[] => {
		const frame: PlotTextFrame = {
			...drawing,
			formatAxisValue: chart.formatAxisValue,
			referenceLabelWidth: chart.referenceLabelWidth,
			referenceLabelCut: chart.referenceLabelCut,
			listedReferences: chart.listedReferences,
			hidden: chart.hidden,
		}

		const placed = plotText(frame, references, labels, {
			...drawn,
			focusPoints: drawn.focusPoints ?? drawing.snapPoints,
		})

		return plotTextParts(frame, references, placed, chart.selected)
	}
}

/**
 * The prepaint of a cartesian chart: the drawing, and the text of the plot
 * over it, each with the steps of its own layer ({@link cartesianScenes}). A
 * text that changes at more widths than a text prepaint draws waits for the
 * measure, and the drawing still paints. The text paints only over a drawing,
 * so a drawing that changes at more widths than it draws drops the text too.
 * The layers are one {@link ServerPrepaint}.
 *
 * @internal
 */
function CartesianPrepaint({
	scenes,
	texture,
}: {
	scenes: CartesianScenes
	texture: ChartTexture
}) {
	const build = () => {
		const drawing = cappedSteps(scenes.drawing)

		const text = drawing.length > 0 ? cappedSteps(scenes.text, MAX_TEXT_PREPAINT_STEPS) : []

		return (
			<>
				<ChartPrepaint steps={drawing} texture={texture} />

				<ChartPrepaint steps={text} texture={NO_TEXTURE} />
			</>
		)
	}

	return <ServerPrepaint build={build} />
}

/**
 * The frame and the layer stack that every cartesian chart (bar, line, area,
 * combo) shares. It is the {@link ChartFrame} wired to the resolved chart's
 * sizing, tier, cartesian legend, readout, and reference annotations. Inside
 * the plot it draws the texture defs, the axes, the underlay, the crosshair,
 * the marks, the hit area, the reference rules, and the value labels, in that
 * order. The callouts draw over the SVG, in the HTML layer of the frame. A bar
 * draws its marks before the crosshair, the line charts after.
 *
 * The chart hands in its own props, its marks, and its hit test on the marks.
 * The frame resolves the crosshair, the tooltip, the snap and the keyboard
 * targets, and the reference stops from them. Off the marks, the pointer
 * isolates the snapped stop. Hook-free: the entry component owns every hook, so
 * the frame adds no hook to its order.
 *
 * @internal
 */
export function ChartCartesianFrame({
	chart,
	fullscreen,
	marks,
	prepaint,
	underlay,
	markAt,
	crosshair,
	defaultCrosshair,
	crosshairOver = false,
	tooltip,
	animate = false,
	references,
	snapStops,
	focusStops,
	bars = false,
	occupants,
	labels,
	valueLabels,
	lineHits = false,
	className,
	title,
	subtitle,
	contextMenu,
	...label
}: ChartCartesianFrameProps) {
	const { ref: chartRef, resolvedLegend, tex, orientation } = chart

	const rails = resolveCrosshair(crosshair ?? defaultCrosshair)

	// A snapping crosshair reads off the marks too, and a click there pins the
	// snapped band rather than dismissing it.
	const snapping = rails?.snap === true

	const { show: showTooltip, trigger } = resolveTooltip(tooltip)

	const snap = snapStops ?? { points: chart.snapPoints, series: chart.snapSeries }

	const stops = focusStops ?? snap

	const count = chart.bandPositions.length

	// Placed once: the rules draw them, and the point labels drop where they meet
	// one.
	const { callouts, referenceLabels, pointLabels, labelled, points, space } = plotText(
		chart,
		references,
		labels,
		{ occupants, lines: valueLabels, focusPoints: stops.points },
	)

	const pointerStops = pointerRules(referenceLabels, chart.ruleStops)

	const focus = cartesianFocus(
		chart.bandPositions,
		stops.points,
		orientation,
		// A category rule takes no keyboard stop: the readout of its category holds it.
		pointerStops.map((stop) => (stop && !stop.band ? stop.at : null)),
		stops.series,
	)

	const menuReadsMark = useChartMenuReadsMark(contextMenu)

	// The hit area reads the marks where something reads the pointer. It reads the rules wherever a rule takes the pointer, so
	// a rule floats its tooltip with the chart tooltip off.
	const hit = cartesianHit({
		readsMarks:
			count > 0 &&
			readsPointer({
				tooltip: showTooltip,
				menu: menuReadsMark,
				crosshair: rails,
				onPress: chart.onBandClick ?? chart.range,
			}),
		orientation,
		rules: pointerStops,
		markAt,
		bars,
		count,
		lineHits,
		lines: labelled,
		snapping,
		snap,
	})

	const rangePlot = { plot: chart.plot, band: chart.band, count, orientation }

	const marksLayer = (
		<ChartMarksLayer animate={animate} dataKey={chart.dataKey}>
			{marks}
		</ChartMarksLayer>
	)

	return (
		<ChartFrame
			prepaint={
				chart.prepaint &&
				prepaint && (
					<CartesianPrepaint
						scenes={cartesianScenes(
							chart.prepaint,
							prepaint,
							prepaintText(chart, { references, labels }),
						)}
						texture={chart.tex}
					/>
				)
			}
			// The entry spreads all its props in, so the rest holds each prop the
			// frame does not name. The frame takes the accessible name alone from it.
			{...(plotName(label) as AccessibleName)}
			title={title}
			subtitle={subtitle}
			contextMenu={contextMenu}
			fullscreen={fullscreen}
			ref={chartRef}
			textHostRef={chart.textHostRef}
			frame={chart.frame}
			// The callouts draw over the whole drawing, so no rule or label cuts a badge.
			layer={cartesianLayer(
				chart,
				rangePlot,
				callouts.length > 0 && (
					<ChartCallouts
						callouts={callouts}
						references={references}
						selected={chart.selected}
						animate={animate}
						dataKey={chart.dataKey}
					/>
				),
			)}
			{...cartesianLegend(chart)}
			legendPlacement={resolvedLegend.placement}
			readout={chart.readout}
			readoutOrder={chart.readoutOrder}
			ruleNotes={chart.ruleNotes}
			hidden={chart.hidden}
			seriesCount={chart.metas.length}
			emphasizeMarks
			tooltip={showTooltip}
			snap={snapTargets(rails, chart.bandPositions, snap.points)}
			focus={focus}
			describeReference={(index) => {
				const line = references?.[index]

				return line ? referenceText(line, chart.formatAxisValue) : null
			}}
			keyboardEmphasis
			onActivate={chart.onBandClick}
			range={chart.range}
			selected={chart.selected}
			orientation={orientation}
			className={className}
			annotations={
				<ChartReferenceList
					references={references}
					hidden={chart.referenceHidden}
					format={chart.formatAxisValue}
					formatCategory={chart.formatCategory}
				/>
			}
		>
			{tex.defs}

			<ChartCartesianAxes chart={chart} />

			{underlay}

			{chart.range && (
				<ChartRangeBand {...rangePlot} selected={bars === false ? chart.selected : null} />
			)}

			{crosshairOver && marksLayer}

			{rails && (
				<ChartCrosshair
					plot={chart.plot}
					crosshair={rails}
					bandPositions={chart.bandPositions}
					valuePoints={snap.points}
					orientation={orientation}
				/>
			)}

			{!crosshairOver && marksLayer}

			{hit && (
				<ChartHitArea
					plot={chart.plot}
					band={chart.band}
					count={hit.count}
					markAt={cartesianTargetAt(hit)}
					orientation={orientation}
					trigger={trigger}
					snaps={snapping}
					onIndexClick={chart.onBandClick}
					ranges={chart.range !== undefined}
					pins={() => ({ keys: chart.rawCategories, points: focus.points })}
				/>
			)}

			{/* The rules take no pointer: the hit area resolves them with the lines. */}
			<ChartReferenceLines
				chart={chart}
				references={references}
				animate={animate}
				labels={referenceLabels}
				points={points}
				texts={findOccupants(space, RULE_BREAKS)}
				onExitComplete={chart.landReferences}
			/>

			{/* Last, over the rules, so no rule paints over a label's halo. The labels
			    take no pointer, so the rules keep it. */}
			{labelled && (
				<ChartValueLabels labels={pointLabels} animate={animate} dataKey={chart.dataKey} />
			)}
		</ChartFrame>
	)
}
