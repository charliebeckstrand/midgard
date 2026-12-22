'use client'

import { useComposedRefs } from 'motion/react'
import type { Ref } from 'react'
import { useCallback, useMemo } from 'react'
import { useHydrated } from '../../../hooks/use-hydrated'
import { useStableValue } from '../../../hooks/use-stable-value'
import type { ResolvedLegend } from '../../../plot/legend/schema'
import { legendVisible, resolveLegend } from '../../../plot/legend/schema'
import type { ChartPress } from '../../../plot/press'
import type { PlotFrameRef } from '../../../plot/use-plot-frame'
import { useLocale } from '../../../providers/locale/context'
import { getOrCompute } from '../../../utilities/get-or-compute'
import { once } from '../../../utilities/once'
import { sameFieldElements, sameFields } from '../../../utilities/same-elements'
import type { ChartValueAxisId } from './chart-axes/schema'
import { resolveAxes } from './chart-axes/schema'
import type { ResolvedValueAxes } from './chart-cartesian/axes'
import {
	axisReadoutFormat,
	axisScales,
	buildCategoryReferences,
	buildReferences,
	resolveValueAxes,
} from './chart-cartesian/axes'
import { resolveCategories } from './chart-cartesian/categories'
import type {
	CalloutRoom,
	CartesianBox,
	CartesianDrawing,
	CartesianSource,
} from './chart-cartesian/drawing'
import {
	bandCutWidth,
	calloutRoomAt,
	cartesianDrawing,
	fitBandLabels,
	tableDrawing,
} from './chart-cartesian/drawing'
import {
	cartesianLegendItems,
	orderReadout,
	plottedSeries,
	seriesMetas,
} from './chart-cartesian/series'
import { resolveStackMode } from './chart-cartesian/stack'
import {
	CALLOUT_GAP,
	CALLOUT_ICON,
	CALLOUT_PAD,
	CALLOUT_ROOM,
	LABEL_CHAR_WIDTH,
	TICK_CHAR_WIDTH,
} from './chart-constants'
import { chartFrameSizing } from './chart-frame/sizing'
import type { CalloutInput } from './chart-geometry/callout'
import type { labelFit } from './chart-label-fit'
import { gutterLabelRoom } from './chart-label-fit'
import type { VisibleValues } from './chart-layout'
import { markReach } from './chart-layout'
import { stackedLegendRows } from './chart-legend/fit-rules'
import type { ChartLegendItem, ChartLegendReference } from './chart-legend/legend'
import { seriesDataKey } from './chart-motion'
import type { ChartOrientation } from './chart-orientation'
import { usePrepaint } from './chart-prepaint/use-prepaint'
import type { ChartReferenceCallout, ChartReferenceLine } from './chart-reference'
import {
	categoryRows,
	isCallout,
	legendEntryRules,
	legendRules,
	referenceLegendItems,
	referenceNotes,
	ruleKeys,
	ruleNotes,
} from './chart-reference'
import type { ValueHeadroom } from './chart-scale'
import type { SeriesMeta } from './chart-series'
import { chartReadout, selectedIndices } from './chart-series'
import { TICK_TEXT_STYLE } from './chart-text-width'
import type { ChartPolicy, ChartTier } from './chart-tier'
import { parseInstant } from './chart-time'
import type { ChartValueLabelOptions } from './chart-value-labels'
import type {
	CartesianChartProps,
	ChartReadoutNote,
	ChartReadoutSource,
	ChartSeries,
} from './types'
import type { ChartFrameBox, FrameAt } from './use-chart-frame-sizing'
import { useChartFrameSizing } from './use-chart-frame-sizing'
import { playsExit, useLandedHidden } from './use-chart-landed-hidden'
import type { ReferenceLabelCut, ReferenceLabelWidth } from './use-chart-reference-label-width'
import { useReferenceLabelWidth } from './use-chart-reference-label-width'
import { useChartTextWidth } from './use-chart-text-width'
import type { ChartTexture } from './use-chart-texture'
import { useChartTexture } from './use-chart-texture'
import { useChartToggle } from './use-chart-toggle'

/**
 * The props of a cartesian entry component that the hook reads. An entry gives
 * the hook all of its props. The header also reaches the frame, and the hook
 * reads it so that the tier reserves the header band.
 *
 * @internal
 */
export type CartesianData<T> = Pick<
	CartesianChartProps<T>,
	| 'data'
	| 'series'
	| 'width'
	| 'height'
	| 'aspectRatio'
	| 'axes'
	| 'legend'
	| 'hiddenItems'
	| 'defaultHiddenItems'
	| 'onHiddenItemsChange'
	| 'texture'
	| 'references'
	| 'onCategoryClick'
	| 'selectedCategories'
	| 'formatValue'
	| 'title'
	| 'subtitle'
	| 'animate'
> & {
	/**
	 * The `labels` prop of the chart. With `references` on, the rules stand their
	 * labels on the plot, and a rule that stands its label takes no legend entry,
	 * unless the legend names it ({@link legendEntryRules}).
	 */
	labels?: Pick<ChartValueLabelOptions, 'references'>
}

/** Per-chart configuration for {@link useChartCartesian}. @internal */
export type CartesianConfig<T> = {
	/** Anchor the value domains at zero: bar-bearing charts. */
	zeroBaseline: boolean
	/**
	 * The legend / tooltip swatch mirroring each series' mark. Pass one function
	 * for each chart, such as a module constant: the series memo reads it, and a
	 * new function on each render rebuilds the series and the geometry.
	 */
	swatch: (series: ChartSeries<T>, index: number) => 'rect' | 'line'
	/**
	 * Scale the value axis to the per-category sum of the visible series rather
	 * than their individual values: the stacked-area domain.
	 * @defaultValue false
	 */
	stack?: boolean
	/**
	 * The stack draws only positive values, as a stacked bar does: a
	 * non-positive value takes no segment, so it adds nothing to the column. Off,
	 * each value adds to the running total, as a stacked area does.
	 * @defaultValue false
	 */
	stackPositive?: boolean
	/**
	 * Which screen axis the value axis runs along: only {@link BarChart} varies it.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
	/**
	 * Order the legend switches by where each series' latest value sits on its
	 * own value axis, highest first. They then read top-to-bottom in the marks'
	 * own visible order, rather than the caller's series order. That is the overlapping lines a {@link LineChart} draws.
	 * Off (the default) keeps the series order, which the drawn order of
	 * grouped bars and stacks must match.
	 * @defaultValue false
	 */
	legendByValue?: boolean
	/**
	 * The line marks draw a marker at each point: the `points` prop of the
	 * chart. The hook reads how far the visible marks paint past their data
	 * coordinate from it and from the series ({@link markReach}). The layouts
	 * reserve that reach on every plot edge whenever the axis chrome is off
	 * (spark, or an explicit `axes={false}`). A mark at a data extreme therefore
	 * clears the frame, instead of clipping at it. Bars end at their coordinate,
	 * so {@link BarChart} omits it.
	 * @defaultValue false
	 */
	points?: boolean
	/**
	 * Pixels of room to keep past each data extreme on the value axis (see
	 * {@link CartesianLayoutInput.valueHeadroom}). The hook calls it with the
	 * visible series, because the labels draw for the visible series and a legend
	 * toggle changes them. It also takes the value formatter of the chart, so a
	 * room can fit the formatted labels. The line, area, and combo charts set it
	 * when they draw single-series point value labels, and the bar and combo
	 * charts when they draw their bar values. The hook keys the room on its numbers, so a new
	 * object on each render does not change the layout memo. Absent, no room is
	 * reserved.
	 */
	valueHeadroom?: (
		visible: readonly SeriesMeta[],
		format: (value: number, axis: ChartValueAxisId) => string,
	) => ValueHeadroom | undefined
	/**
	 * Where the category axis rules. `'zero'` draws it at the value scale's zero,
	 * which is what a chart whose marks stand on that zero wants. That is bars,
	 * area washes, and a combo. `'edge'`, the default, leaves the rule at the plot
	 * floor. `'zero'` is honored only where {@link CartesianConfig.zeroBaseline}
	 * put zero in the domain. Without it the scale clamps `map(0)` to whichever end
	 * is nearer, and an all-negative domain would rule across the plot ceiling.
	 * @defaultValue 'edge'
	 */
	categoryRule?: 'zero' | 'edge'
}

/**
 * The estimated width of the badge of a callout: its label, its padding, and
 * its icon.
 *
 * @internal
 */
function calloutWidth(line: ChartReferenceCallout, width: ReferenceLabelWidth): number {
	return width({ lead: line.label, tail: '' }) + 2 * CALLOUT_PAD + (line.icon ? CALLOUT_ICON : 0)
}

/** The callouts of `references` that have a label to draw. @internal */
function drawnCallouts(references: readonly ChartReferenceLine[] | undefined) {
	return (references ?? []).flatMap((line, index) =>
		isCallout(line) && line.label ? [{ line, index }] : [],
	)
}

/**
 * The room past the end of the value axis that the callouts of `references`
 * take ({@link CartesianLayoutInput.endRoom}): the height of a badge and its
 * gap in a vertical chart, and the width of the widest badge and its gap in a
 * horizontal one. With no callout that draws, it is `0`.
 *
 * @internal
 */
function calloutRoom(
	references: readonly ChartReferenceLine[] | undefined,
	orientation: ChartOrientation,
	width: ReferenceLabelWidth,
): number {
	const callouts = drawnCallouts(references)

	if (callouts.length === 0) return 0

	if (orientation === 'vertical') return CALLOUT_ROOM

	return Math.max(...callouts.map(({ line }) => calloutWidth(line, width))) + CALLOUT_GAP
}

/**
 * The room past the trough of the data that a callout under a falling mark
 * takes, as the `floor` of a {@link ValueHeadroom}: the badge and its gap
 * along the value axis. The room at the end of the value axis keeps the other
 * side ({@link calloutRoom}). A callout falls where the value farthest from
 * zero at its category is negative. With no such callout, it is `0`. A pinned
 * `min` keeps the floor of the axis, and the badge then stays inside the plot.
 *
 * @internal
 */
function calloutFloor(
	references: readonly ChartReferenceLine[] | undefined,
	rawCategories: readonly unknown[],
	values: readonly (readonly (number | null)[])[],
	orientation: ChartOrientation,
	width: ReferenceLabelWidth,
): number {
	const rows = categoryRows(rawCategories)

	const falling = drawnCallouts(references).filter(({ line }) => {
		const row = rows.get(line.category)

		const at = row === undefined ? [] : values.flatMap((series) => series[row] ?? [])

		const outermost = at.reduce(
			(best, value) => (Math.abs(value) > Math.abs(best) ? value : best),
			0,
		)

		return outermost < 0
	})

	if (falling.length === 0) return 0

	if (orientation === 'vertical') return CALLOUT_ROOM

	return Math.max(...falling.map(({ line }) => calloutWidth(line, width))) + CALLOUT_GAP
}

/**
 * The room that the callouts of `references` take at each tier
 * ({@link calloutRoomAt}): past the end of the value axis ({@link calloutRoom}),
 * and past the trough of the data for a callout under a falling mark
 * ({@link calloutFloor}), joined with the headroom of the chart (`own`).
 *
 * @internal
 */
function useCalloutRoom(
	references: readonly ChartReferenceLine[] | undefined,
	rawCategories: readonly unknown[],
	visibleValues: readonly VisibleValues[],
	orientation: ChartOrientation,
	width: ReferenceLabelWidth,
	own: ValueHeadroom | undefined,
): (tier: ChartTier) => CalloutRoom {
	const floor = calloutFloor(
		references,
		rawCategories,
		visibleValues.map((entry) => entry.values),
		orientation,
		width,
	)

	const endRoom = calloutRoom(references, orientation, width)

	const owned = own !== undefined

	const ceiling = own?.ceiling ?? 0

	const ownFloor = own?.floor ?? 0

	// Keyed on the numbers, so a new reservation object on each render changes no memo.
	return useMemo(() => {
		const headroom = owned ? { ceiling, floor: ownFloor } : undefined

		const valueHeadroom = floor === 0 && !owned ? undefined : calloutHeadroom(headroom, floor)

		return calloutRoomAt({ endRoom, valueHeadroom }, headroom && calloutHeadroom(headroom, 0))
	}, [owned, ceiling, ownFloor, floor, endRoom])
}

/**
 * The headroom of the chart (`own`) joined with the room past the trough of the
 * data that the callouts take ({@link calloutFloor}).
 *
 * @internal
 */
function calloutHeadroom(own: ValueHeadroom | undefined, floor: number): ValueHeadroom {
	return { ceiling: own?.ceiling ?? 0, floor: Math.max(own?.floor ?? 0, floor) }
}

/**
 * The callouts of `references` ({@link CartesianChart.callouts}), in the order
 * of the prop.
 *
 * @internal
 */
function calloutInputs(
	references: readonly ChartReferenceLine[] | undefined,
	rawCategories: readonly unknown[],
	width: ReferenceLabelWidth,
): CalloutInput[] {
	const rows = categoryRows(rawCategories)

	return drawnCallouts(references).flatMap(({ line, index }) => {
		const row = rows.get(line.category)

		return row === undefined
			? []
			: [{ index, row, text: line.label, width: calloutWidth(line, width) }]
	})
}

/** No labels to measure: the band axis is vertical, or it draws none. @internal */
const NO_LABELS: readonly string[] = []

/**
 * Everything the cartesian frame and marks derive from the props: the layout
 * ({@link CartesianLayout}) and the state around it.
 *
 * @internal
 */
export type CartesianChart = CartesianDrawing & {
	/**
	 * The drawing at the measured box ({@link cartesianDrawing}). The chart reads
	 * the same fields on the chart itself. A memo lists this one value, which
	 * keeps its identity while the box and the inputs of the drawing keep theirs.
	 */
	drawing: CartesianDrawing
	ref: PlotFrameRef
	/**
	 * Attach to an element around the plot, so that the category labels and the
	 * standing reference labels measure in its font.
	 */
	textHostRef: Ref<HTMLDivElement>
	/** The box that the chart passes to `ChartFrame`. Its `tier` also sums up the budgets that the layout below reads. */
	frame: ChartFrameBox
	/**
	 * How many rows a stacked legend can take before the rest fold into a `+N`
	 * chip. It is the frame tier's `legendRows` budget, threaded to the legend as
	 * its `maxRows`. `0` at spark, but moot there. The frame drops the legend with
	 * the rest of the spark chrome, so it never mounts to read a cap. A side legend
	 * paginates and ignores this.
	 */
	legendRows: 0 | 1 | 2
	/** The spacing of each value axis, after the stack keeps it linear ({@link axisScales}). */
	scales: Record<ChartValueAxisId, 'linear' | 'log'>
	/** The `legend` prop resolved to its show value, placement, and inert flag. */
	resolvedLegend: ResolvedLegend
	/** The texture defs and the fill of each slot, for the visible series. */
	tex: ChartTexture
	/** Every series, toggled or not: the legend lists them all. */
	metas: SeriesMeta[]
	/**
	 * A signature of every series' values ({@link seriesDataKey}), which the
	 * animated marks swap their generation on to replay the reveal out-then-in
	 * when the data changes. It is read off all series, not the visible ones, so
	 * a legend toggle holds it steady. It is derived from the values, not the
	 * geometry, so a resize does too. The static path ignores it.
	 */
	dataKey: string
	/**
	 * The series that the layout holds: scales, marks, and readout draw these.
	 * They are the series still toggled on, and also a toggled-off series while
	 * it plays its exit ({@link useLandedHidden}).
	 */
	visible: SeriesMeta[]
	/**
	 * Legend indexes toggled off, at once. An animated renderer draws no marks for
	 * these, so a series that the layout still holds plays its exit.
	 */
	hidden: ReadonlySet<number>
	/**
	 * Lands the exits of the hidden series that a layer of marks draws. Give it
	 * to the `onExitComplete` of each layer ({@link useLandedHidden}).
	 */
	landSeries: (series: Iterable<number>) => void
	/** Toggles a series on or off by its index. */
	toggleSeries: (index: number) => void
	readout: ChartReadoutSource | null
	/**
	 * The series indices the hover tooltip lists {@link readout}'s rows in: the
	 * marks' own visible top-to-bottom order (a vertical stack reversed, else the
	 * legend's value order). Empty when there is no readout; the readout stays in
	 * series order for the hidden data table.
	 */
	readoutOrder: number[]
	legendItems: ChartLegendItem[] | null
	/**
	 * The legend entries of the reference lines ({@link legendEntryRules}). The
	 * frame shows them only when `legendItems` is not null.
	 */
	referenceItems: ChartLegendReference[]
	/**
	 * The readout row of each rule, aligned with the `references` prop, or `null`
	 * for a category rule with nothing to say ({@link ruleNotes}). The tooltip
	 * adds the row of each rule that the pointer emphasizes with the data.
	 */
	ruleNotes: (ChartReadoutNote | null)[]
	/**
	 * The indexes of the rules that the legend names in place of their labels
	 * ({@link legendRules}). Empty where the legend does not show.
	 */
	listedReferences: ReadonlySet<number>
	/** The drawn width of a standing reference label, measured in the font of the chart. */
	referenceLabelWidth: ReferenceLabelWidth
	/** A standing reference label cut to fit a room, measured in the font of the chart. */
	referenceLabelCut: ReferenceLabelCut
	/** Reference indexes toggled off: their rules are pulled and their chips struck through. */
	referenceHidden: ReadonlySet<number>
	/** Lands the exits of the hidden rules. The rules call it when each exit has played. */
	landReferences: (rules: Iterable<number>) => void
	/** Toggles a reference rule on or off by its index in the `references` array. */
	toggleReference: (index: number) => void
	/**
	 * Each reference line's value-axis position, projected through its own axis's
	 * scale. It is index-aligned to the `references` prop, so a keyboard stop maps
	 * back to the rule it draws. It is `null` where the value is non-finite (no
	 * rule, no stop), or its scale never resolved.
	 */
	referencePositions: (number | null)[]
	/**
	 * Each category reference line's band-axis position, aligned with the
	 * `references` prop ({@link buildCategoryReferences}). It is `null` for a
	 * value rule and for a category that no row carries, and empty when no
	 * category rule exists.
	 */
	categoryReferencePositions: (number | null)[]
	/**
	 * The callouts to place: each {@link ChartReferenceCallout} with a label, at
	 * a category that a row carries, with the estimated width of its badge. Empty at the spark tier, which draws no callout.
	 */
	callouts: CalloutInput[]
	/** Writes a raw category as the band axis does, for the reference list. */
	formatCategory: (category: string) => string
	/** Formats a value with its axis's formatter: the readout, labels, and reference rules share it. */
	formatAxisValue: (value: number, axis: ChartValueAxisId) => string
	/** The raw category of each datum, which names it to a click and to a pinned readout. */
	rawCategories: readonly string[]
	/**
	 * The consumer's `onCategoryClick` resolved to the hit layer's index-based
	 * contract, or `undefined` when unset. Pass it to {@link ChartHitArea}'s
	 * `onIndexClick`. Mount the hit area whenever it's set, so the clicks land
	 * even with the tooltip off. The frame also fires it on Enter and Space, for
	 * the category under the keyboard cursor.
	 */
	onBandClick?: (index: number, press: ChartPress) => void
	/**
	 * The consumer's `selectedCategories` resolved to data indices, or `null` when
	 * nothing is selected. Pass it to the frame, which lights these data and
	 * recedes the rest.
	 */
	selected: ReadonlySet<number> | null
	/**
	 * The layout at each size, for the drawing before the box is measured
	 * ({@link CartesianPrepaint}). It is `null` once the box is measured
	 * ({@link usePrepaint}), for a chart that mounts after hydration, and where
	 * the box does not follow its width.
	 */
	prepaint: CartesianPrepaint | null
}

/**
 * What the prepaint of a cartesian chart reads: the height of the drawing at a
 * width, and the drawing laid out at a size. The drawing takes the policy of
 * the box that the sizing gives its width, and lays out at the height passed,
 * so a height off that box moves only the coordinates.
 *
 * @internal
 */
export type CartesianPrepaint = {
	heightAt: (width: number) => number
	drawingAt: (width: number, height: number) => PrepaintDrawing
}

/**
 * A drawing of the prepaint, with the reference rules and the callouts that
 * it places: the fields that the measured chart derives from its own drawing.
 *
 * @internal
 */
export type PrepaintDrawing = CartesianDrawing &
	Pick<CartesianChart, 'referencePositions' | 'categoryReferencePositions' | 'callouts'>

/** What the reference rules and the callouts of a drawing read from the chart. @internal */
type ReferenceSource = {
	references: ChartReferenceLine[] | undefined
	rawCategories: readonly unknown[]
	/** Whether the chart draws bars, so a category rule marks the leading edge of its slot. */
	bars: boolean
	hidden: ReadonlySet<number>
	/** The callouts of `references`, which the spark tier does not draw. */
	callouts: CalloutInput[]
}

/** A drawing with the positions of its rules and its callouts ({@link PrepaintDrawing}). @internal */
function referenceDrawing(drawing: CartesianDrawing, source: ReferenceSource): PrepaintDrawing {
	const { references, rawCategories, bars, hidden } = source

	return {
		...drawing,
		referencePositions: buildReferences(
			references,
			{ y: drawing.valueScale, y2: drawing.value2Scale },
			hidden,
		),
		categoryReferencePositions: buildCategoryReferences(
			references,
			rawCategories,
			drawing.band,
			bars,
			hidden,
		),
		callouts: drawing.tier === 'spark' ? [] : source.callouts,
	}
}

/**
 * The prepaint source of a cartesian chart ({@link CartesianPrepaint}):
 * the drawing of the measured chart ({@link cartesianDrawing}) at each box of
 * the search, with the table of text widths in place of the measure.
 *
 * @internal
 */
function cartesianPrepaint(
	source: CartesianSource,
	frameAt: FrameAt,
	references: ReferenceSource,
): CartesianPrepaint {
	// A step of the width changes only the number format and the titles of the
	// value axes, so each pair resolves once for the search.
	const byPolicy = new Map<string, ResolvedValueAxes>()

	const held: CartesianSource = {
		...source,
		valueAxes: (policy) =>
			getOrCompute(byPolicy, `${policy.compactFormat}:${policy.axisTitles}`, () =>
				source.valueAxes(policy),
			),
	}

	return {
		heightAt: (width) => frameAt(width).height,
		drawingAt: (width, height) =>
			referenceDrawing(
				tableDrawing(held, { width, height, policy: frameAt(width).policy }),
				references,
			),
	}
}

/** No reference rule that the legend names. @internal */
const NO_RULES: ReadonlySet<number> = new Set()

/**
 * The drawing of a cartesian chart at its measured box, with its drawn
 * category labels. The labels are proportional text, so each takes the width
 * that it draws at, cut with an ellipsis to the room of one label. A
 * horizontal chart lines its left gutter with them: the gutter holds their
 * widths, and the room is a share of the width of the policy
 * ({@link gutterLabelRoom}). A
 * vertical chart fits its labels to the room of the plot by their whole
 * widths ({@link labelFit}). Those widths do not depend on the layout, so the
 * measure cannot feed back. The labels then draw along the x axis, each name
 * cut to the width of its fit ({@link bandCutWidth}). The tooltip and the data table
 * show the full label. A band that draws no labels (`labelled` off) measures
 * nothing.
 *
 * @internal
 */
function useCartesianDrawing(
	source: CartesianSource,
	box: CartesianBox,
	labelled: boolean,
): { drawing: CartesianDrawing; hostRef: Ref<HTMLDivElement> } {
	const horizontal = source.orientation === 'horizontal'

	const categoryText = useChartTextWidth(
		labelled ? source.input.categories : NO_LABELS,
		TICK_TEXT_STYLE,
		horizontal ? LABEL_CHAR_WIDTH : TICK_CHAR_WIDTH,
		horizontal ? gutterLabelRoom(box.policy.width) : undefined,
	)

	const laid = useMemo(
		() => cartesianDrawing(source, box, categoryText),
		[source, box, categoryText],
	)

	const lines = useMemo(
		() => (horizontal ? NO_LABELS : laid.bandTicks.map((tick) => tick.label)),
		[horizontal, laid],
	)

	// Before the measure, a vertical label takes the estimate that fitted it,
	// so a label that the fit kept whole draws whole.
	const lineText = useChartTextWidth(
		labelled ? lines : NO_LABELS,
		TICK_TEXT_STYLE,
		TICK_CHAR_WIDTH,
		bandCutWidth(source, laid),
	)

	const drawing = useMemo(
		() => (horizontal ? laid : fitBandLabels(laid, lineText.fit)),
		[horizontal, laid, lineText],
	)

	const hostRef = useComposedRefs(categoryText.hostRef, lineText.hostRef)

	return { drawing, hostRef }
}

/**
 * The orchestration every cartesian chart shares: density and container
 * sizing, the legend, the texture, the series and readout models, the drawn
 * series, and the value and band scales with their ticks. The oriented
 * scale-and-layout math lives in {@link verticalLayout} / {@link horizontalLayout};
 * this hook picks one by the config's `orientation` and returns its normalized
 * result. Charts add only their geometry and marks, and
 * {@link ChartCartesianFrame} draws the layers around them.
 *
 * @remarks Series binding to the right axis split the domain. Each side's
 * visible series (and the references bound to it) feed its own scale, each
 * formatted by its own axis's formatter. The secondary scale (with its gutter,
 * ticks, and title) exists only while something binds to it.
 * @internal
 */
export function useChartCartesian<T>(
	props: CartesianData<T>,
	config: CartesianConfig<T>,
): CartesianChart {
	const { data, width, height, aspectRatio = '16/9', formatValue } = props

	// A caller often passes `series` and `references` as new list literals on each
	// render. Each list is held while its entries keep the same fields, so the
	// memos below that read it hold too. A real change costs one more render pass.
	const series = useStableValue(props.series, sameFieldElements)

	const references = useStableValue(props.references, sameFieldElements)

	// The legend prop resolves to its placement / show value and the inert flag.
	// The hook reads the value, and the legend reads the flag. The memo freezes
	// the result, so the legend items memo below can hold on its value.
	const resolvedLegend = useMemo(() => resolveLegend(props.legend), [props.legend])

	const legend = resolvedLegend.value

	// The rules that the legend names in place of their labels. Each one is an
	// entry of the legend, so it counts toward the two entries that show it. A
	// legend that does not show names no rule, and the rules keep their labels.
	const legendCandidates = useMemo(
		() => legendRules(references, resolvedLegend.references),
		[references, resolvedLegend.references],
	)

	const { hidden, toggle } = useChartToggle(
		series.map((entry) => entry.yKey),
		{
			value: props.hiddenItems,
			defaultValue: props.defaultHiddenItems,
			onValueChange: props.onHiddenItemsChange,
		},
	)

	// A rule keeps its hide by its key, so a `references` list that drops a rule
	// leaves each other rule as the reader left it.
	const { hidden: referenceHidden, toggle: toggleReference } = useChartToggle(
		ruleKeys(references ?? []),
	)

	// A series or a rule that the reader switched off holds the default legend
	// open, so its switch stays when the consumer drops the other entries.
	const switchedOff = hidden.size > 0 || referenceHidden.size > 0

	const listedReferences = legendVisible(legend, series.length + legendCandidates.size, switchedOff)
		? legendCandidates
		: NO_RULES

	// The rules that take a legend entry: the rules that the legend names, and
	// each value rule where `labels.references` is off.
	const standing = Boolean(props.labels?.references)

	const legendEntries = useMemo(
		() => legendEntryRules(references, listedReferences, standing),
		[references, listedReferences, standing],
	)

	// The one place the `axes` prop's boolean-or-object union is read: the draw
	// switch, and each axis's config under its own key. Memoized, so the memos
	// below that read an axis config read a value that keeps its identity.
	const { draw, config: axes } = useMemo(() => resolveAxes(props.axes), [props.axes])

	const orientation = config.orientation ?? 'vertical'

	// Rows align by index on one shared band scale, so the category field is
	// only ever read for labels: the first series' xKey names it.
	const xKey = series[0]?.xKey

	// A time axis reads the same category field as a date: the row instants
	// place its calendar ticks, and a date formatter labels the readout to match.
	const timeAxis = axes.x?.type === 'time'

	// The band axis writes dates in the ambient locale's field order, and a time
	// axis floors its week ticks on that locale's first weekday. The dates read
	// in the ambient zone, so a server and a browser in other zones agree.
	// Outside a `<LocaleProvider>` both are `undefined`, which fall back to the
	// runtime locale and zone.
	const { locale, timeZone } = useLocale()

	// Parses every row, so it is memoized like the categories below: a hover, a
	// legend toggle, or a resize commit changes none of its inputs.
	const times = useMemo(
		() => (timeAxis && xKey ? data.map((datum) => parseInstant(datum[xKey], timeZone)) : undefined),
		[timeAxis, xKey, data, timeZone],
	)

	// The measured plot box resolves the anatomy tier: the value gutter's compact
	// format and the band-label density from width, the tick count from height,
	// density still capping the ticks. Its budgets fold into the layout below.
	// A live ratio carries on the figure, so a definite-height parent clamps the
	// whole chart, unless a side legend bands beside the plot. The legend entries
	// are the series and the rules that the legend names in place of their labels.
	const { ref, frame, policy, frameAt } = useChartFrameSizing({
		width,
		sizing: chartFrameSizing(height, aspectRatio),
		legend,
		entries: series.length + listedReferences.size,
		switchedOff,
		title: props.title,
		subtitle: props.subtitle,
	})

	const stack = config.stack ?? false

	// Each producer below is memoized on what it reads, so a render whose props
	// keep their content hands the chart body and the marks the identities they
	// already hold. The marks memos then hold, and the body runs no geometry.
	const metas = useMemo(
		() => seriesMetas(data, series, config.swatch, stack),
		[data, series, config.swatch, stack],
	)

	// Read off every series' values, so a legend toggle (which drops a series
	// from `visible`) leaves the key steady and only a real data change swaps it.
	const dataKey = useMemo(() => seriesDataKey(metas.map((meta) => meta.values)), [metas])

	// A hidden series keeps its place in the layout while it plays its exit. The
	// legend and the emphasis read `hidden` at once. The marks swap their
	// generation on `dataKey`, so a data change ends the hold.
	const plays = playsExit(props.animate, frame.width)

	const { landed, land: landSeries } = useLandedHidden(hidden, plays, dataKey)

	// A hidden rule keeps its value in the domain while it falls, so the axis
	// holds its scale until the rule has gone. The rules stay through a data
	// change, so they hold across it. A new list of rules gives a held index to
	// another rule, so it ends the hold.
	const { landed: landedReferences, land: landReferences } = useLandedHidden(
		referenceHidden,
		plays,
		JSON.stringify(ruleKeys(references ?? [])),
	)

	// Toggled-off series leave the scales and readout; slot colors stay put
	// because each meta's paint keyed off its original index.
	const visible = useMemo(() => metas.filter((meta) => !landed.has(meta.index)), [metas, landed])

	// One tile set over every visible slot, so that each filled mark of a chart
	// resolves its fill: the bars and the area washes of a combo alike.
	const slots = useMemo(() => visible.map((meta) => meta.slot), [visible])

	const tex = useChartTexture(props.texture ?? false, slots)

	const stackMode = resolveStackMode(config)

	const { y: scaleY, y2: scaleY2 } = axisScales(axes, stackMode)

	// The scales and the marks read the series as they plot. On a log axis a value
	// at or below zero is a gap there, while the readout keeps it.
	const plotted = useMemo(
		() => plottedSeries(visible, { y: scaleY, y2: scaleY2 }),
		[visible, scaleY, scaleY2],
	)

	// The value axes at the number format and the titles of a policy. The
	// measured box reads one policy, and the prepaint reads one for each step of
	// its search. A cache here would be a mutable object that the render reads,
	// which the React Compiler does not allow (CONVENTIONS §10.7), so the
	// prepaint holds its own ({@link cartesianPrepaint}).
	const valueAxes = useCallback(
		({ compactFormat, axisTitles }: Pick<ChartPolicy, 'compactFormat' | 'axisTitles'>) =>
			resolveValueAxes(
				{ formatValue, references },
				axes,
				plotted,
				stackMode,
				data,
				landedReferences,
				compactFormat,
				axisTitles,
				locale,
			),
		[formatValue, references, axes, plotted, stackMode, data, landedReferences, locale],
	)

	// The readout formatter keys only on the two formatters and the locale, apart
	// from the axes above. A reference toggle or a compact tier change then keeps
	// the readout thunk, and the hidden table formats no cell again.
	const yFormat = axes.y?.format ?? formatValue

	const y2Format = axes.y2?.format ?? formatValue

	const formatAxisValue = useMemo(
		() => axisReadoutFormat(yFormat, y2Format, locale),
		[yFormat, y2Format, locale],
	)

	// A date label waits for hydration, because the date data of the server and
	// of the browser can write different text (see `resolveCategories`).
	const hydrated = useHydrated()

	const dates = useMemo(
		() => (hydrated ? { locale, timeZone } : null),
		[hydrated, locale, timeZone],
	)

	// Walks every row to detect a date axis, then again to label it, so it is
	// memoized rather than re-run on every render: a hover, a legend toggle, or
	// a resize commit does not change any of its inputs.
	const {
		categories,
		rawCategories,
		kind: bandKind,
		dates: dated,
	} = useMemo(
		() => resolveCategories(data, xKey, timeAxis, axes.x?.format, dates, times),
		[data, xKey, timeAxis, axes.x?.format, dates, times],
	)

	// The public category-activation callback resolved to the hit layer's
	// index-based contract: one mapping here instead of one per chart. It carries
	// the raw category, not the formatted label, so a cross-filter keys off the
	// underlying value the way the time axis's callback already does.
	const { onCategoryClick } = props

	const onBandClick = onCategoryClick
		? (index: number, press: ChartPress) =>
				onCategoryClick(rawCategories[index] ?? '', index, press)
		: undefined

	// The held selection keys off the same raw category that a click reports.
	const selected = useMemo(
		() => selectedIndices(rawCategories, props.selectedCategories),
		[rawCategories, props.selectedCategories],
	)

	// A number, so a new `valueHeadroom` function on each render changes no memo.
	const markInset = markReach(visible, config.points, stack)

	const ownHeadroom = config.valueHeadroom?.(visible, formatAxisValue)

	const visibleValues = useMemo(
		() => plotted.map((meta) => ({ values: meta.values, axis: meta.axis, index: meta.index })),
		[plotted],
	)

	// Measured before the layout: the room of a horizontal callout is the width
	// of its pill.
	const referenceLabels = useReferenceLabelWidth(references, formatAxisValue)

	const room = useCalloutRoom(
		references,
		rawCategories,
		visibleValues,
		orientation,
		referenceLabels.width,
		ownHeadroom,
	)

	const zeroRule = config.categoryRule === 'zero' && config.zeroBaseline

	const priority = axes.priority

	const source: CartesianSource = useMemo(
		() => ({
			input: {
				zeroBaseline: config.zeroBaseline,
				categories,
				bandKind,
				times,
				locale,
				timeZone,
				count: data.length,
				markInset,
				visibleValues,
			},
			dates: dated,
			orientation,
			draw,
			axes,
			priority,
			plotted,
			zeroRule,
			valueAxes,
			room,
		}),
		[
			config.zeroBaseline,
			categories,
			bandKind,
			times,
			locale,
			timeZone,
			data.length,
			markInset,
			visibleValues,
			dated,
			orientation,
			draw,
			axes,
			priority,
			plotted,
			zeroRule,
			valueAxes,
			room,
		],
	)

	// The sizing gives a new policy on each render, so the box holds it while its
	// fields keep their values.
	const stablePolicy = useStableValue(policy, sameFields)

	const box = useMemo(
		() => ({ width: frame.width, height: frame.height, policy: stablePolicy }),
		[frame.width, frame.height, stablePolicy],
	)

	// Spark stands the band labels down with the rest of the axis chrome.
	const labelled = draw && policy.tier !== 'spark'

	const { drawing, hostRef: bandHostRef } = useCartesianDrawing(source, box, labelled)

	// One host for the band labels and the standing reference labels.
	const textHostRef = useComposedRefs(bandHostRef, referenceLabels.hostRef)

	// A cached thunk, never a value: building the readout formats every category
	// × series cell, which at dense sizes outweighs drawing the marks. So the
	// mount-critical render only decides whether one exists (cheap), and leaves
	// materializing to the first consumer that needs the cells: the tooltip on
	// hover, or the deferred table a beat after mount
	// ({@link ChartReadoutSource}). The visible series and the formatter keep
	// their identity while their inputs do, so a parent render keeps the thunk,
	// and the hidden table formats no cell again.
	const cells = useMemo(
		() =>
			xKey && data.length > 0 && visible.length > 0
				? once(() => chartReadout(categories, visible, formatAxisValue))
				: null,
		[data, visible, formatAxisValue, xKey, categories],
	)

	// The notes of the category rules join the cells apart from them, so a chip
	// toggle formats no cell again.
	const readout = useMemo(
		() =>
			cells &&
			once(() => ({
				...cells(),
				notes: referenceNotes(references, rawCategories, referenceHidden, orientation),
			})),
		[cells, references, rawCategories, referenceHidden, orientation],
	)

	// The tooltip lists its rows in the marks' visible order (a vertical stack
	// reversed, else the legend's value order); the readout keeps series order for
	// the hidden table. Empty without a readout to order.
	const readoutOrder = useMemo(
		() => (readout ? orderReadout(visible, stack, orientation, config.legendByValue, metas) : []),
		[readout, visible, stack, orientation, config.legendByValue, metas],
	)

	const callouts = useMemo(
		() =>
			policy.tier === 'spark'
				? []
				: calloutInputs(references, rawCategories, referenceLabels.width),
		[policy.tier, references, rawCategories, referenceLabels.width],
	)

	// Reference lines map onto their own axis's scale the way the rules do, kept
	// aligned to the prop so the keyboard's active-rule index names the rule it
	// draws; a rule toggled off through its chip drops its stop with its rule.
	const referencePositions = useMemo(
		() =>
			buildReferences(
				references,
				{ y: drawing.valueScale, y2: drawing.value2Scale },
				referenceHidden,
			),
		[references, drawing.valueScale, drawing.value2Scale, referenceHidden],
	)

	// A category rule marks the leading edge of its slot on a chart that draws
	// bars, so every series counts, and a legend toggle does not move the rule.
	const bars = metas.some((meta) => meta.swatch === 'rect')

	const categoryReferencePositions = useMemo(
		() => buildCategoryReferences(references, rawCategories, drawing.band, bars, referenceHidden),
		[references, rawCategories, drawing.band, bars, referenceHidden],
	)

	const formatCategory = useMemo(() => {
		const rows = categoryRows(rawCategories)

		return (category: string) => categories[rows.get(category) ?? -1] ?? category
	}, [rawCategories, categories])

	// Reference chips resolve regardless; the frame mounts the legend (and with
	// it these) only when `legendItems` is non-null, so they join a shown legend
	// and never force one of their own.
	// A chip whose rule draws nothing, as outside a pinned domain, recedes nothing.
	const referenceItems = useMemo(
		() =>
			referenceLegendItems(references, legendEntries, {
				format: formatAxisValue,
				formatCategory,
				value: resolvedLegend.referenceValue,
				orientation,
			}).map((item) =>
				(referencePositions[item.index] ?? categoryReferencePositions[item.index] ?? null) === null
					? { ...item, drawn: false }
					: item,
			),
		[
			references,
			legendEntries,
			formatAxisValue,
			formatCategory,
			resolvedLegend.referenceValue,
			orientation,
			referencePositions,
			categoryReferencePositions,
		],
	)

	const ruleRows = useMemo(
		() => ruleNotes(references, formatAxisValue, orientation),
		[references, formatAxisValue, orientation],
	)

	const legendItems = useMemo(
		() =>
			cartesianLegendItems(metas, legend, config.legendByValue, listedReferences.size, switchedOff),
		[metas, legend, config.legendByValue, listedReferences.size, switchedOff],
	)

	// A chart that mounts after hydration measures before its first paint, so it
	// lays out no prepaint. A box that does not follow its width takes no
	// prepaint. No memo: the source holds only
	// closures, and the frame runs its step search once for the mount.
	const prepainted = usePrepaint(frame.width, !hydrated && frameAt !== null)

	// A plain date draws no text before the hydration, but it takes its room in
	// the layout, so the plot does not move when the text shows. The clock and
	// the zone decide if the text shows a year, and they can differ between the
	// server and the browser. Thus the room holds the month and the day only,
	// and with no locale from the provider it holds the text of one locale.
	const prepaintSource = () => {
		if (!dated || timeAxis) return source

		const dates = { locale: locale ?? 'en-US', timeZone, referenceYear: null }

		const { categories } = resolveCategories(data, xKey, timeAxis, axes.x?.format, dates, times)

		return { ...source, input: { ...source.input, categories } }
	}

	const prepaint =
		prepainted && frameAt
			? cartesianPrepaint(prepaintSource(), frameAt(stackedLegendRows(legendItems)), {
					references,
					rawCategories,
					bars,
					hidden: referenceHidden,
					callouts: calloutInputs(references, rawCategories, referenceLabels.width),
				})
			: null

	return {
		...drawing,
		drawing,
		ref,
		textHostRef,
		frame,
		legendRows: policy.legendRows,
		scales: { y: scaleY, y2: scaleY2 },
		resolvedLegend,
		tex,
		metas,
		dataKey,
		visible,
		hidden,
		landSeries,
		toggleSeries: toggle,
		readout,
		readoutOrder,
		legendItems,
		referenceItems,
		ruleNotes: ruleRows,
		listedReferences,
		referenceLabelWidth: referenceLabels.width,
		referenceLabelCut: referenceLabels.cut,
		referenceHidden,
		landReferences,
		toggleReference,
		referencePositions,
		categoryReferencePositions,
		callouts,
		formatCategory,
		formatAxisValue,
		rawCategories,
		onBandClick,
		selected,
		prepaint,
	}
}
