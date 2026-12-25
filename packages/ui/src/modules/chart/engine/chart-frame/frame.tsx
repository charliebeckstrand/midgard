'use client'

import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ReactElement, ReactNode, Ref, RefObject } from 'react'
import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { announce } from '../../../../core/announcer'
import { cn } from '../../../../core/cn'
import { dataAttr } from '../../../../core/data-attr'
import { useStableEvent } from '../../../../hooks/use-stable-event'
import { legendBandRow } from '../../../../plot/legend/band'
import type { ChartLegendPlacement } from '../../../../plot/legend/schema'
import { legendAside } from '../../../../plot/legend/schema'
import { PlotBox } from '../../../../plot/plot-box'
import type { ChartPress } from '../../../../plot/press'
import type { FrameReserve } from '../../../../plot/use-plot-frame'
import { selectedText, usePlotPickSpeech } from '../../../../plot/use-plot-pick-speech'
import type { PlotTabStopProps } from '../../../../plot/use-plot-tab-stop'
import { useIntl } from '../../../../primitives/intl/context'
import type { IntlShape } from '../../../../primitives/intl/types'
import { k } from '../../../../recipes/kata/chart'
import type { AccessibleName } from '../../../../types/accessible-name'
import { clientWidthFrom } from '../../../../utilities/client-width-from'
import { createValueStore } from '../../../../utilities/emitter'
import { holdTextSelection } from '../../../../utilities/hold-text-selection'
import type { ChartContextMenuOptions, ChartContextMenuTarget } from '../chart-context-menu'
import { ChartContextMenu } from '../chart-context-menu'
import { ChartHeader } from '../chart-header'
import { createChartHoverStore } from '../chart-hover-store'
import { ChartMenuButton } from '../chart-menu-button'
import { chartMessages } from '../chart-messages'
import type { ChartOrientation } from '../chart-orientation'
import type { ChartSnap } from '../chart-snap'
import { ChartTable } from '../chart-table'
import type { ChartTier } from '../chart-tier'
import { ChartTooltip, describeReadout } from '../chart-tooltip'
import type {
	ChartActions,
	ChartEmphasis,
	ChartHoverState,
	ChartMarkRef,
	ChartMenuMark,
	ChartRangeActions,
	ChartRangeSpan,
	ChartSelectionKey,
	ChartTarget,
} from '../context'
import {
	ChartActionsContext,
	ChartEmphasisContext,
	ChartHoverContext,
	ChartLegendWidthContext,
	ChartMarkEmphasisContext,
	ChartMarkEmphasisStoreContext,
	ChartPlotReserveContext,
	ChartRangeContext,
	ChartSeriesEmphasisContext,
	ChartTierContext,
	chartMarkEmphasis,
	sameTarget,
	targetMark,
} from '../context'
import type { ChartReadoutNote, ChartReadoutSource } from '../types'
import { ChartEntryContext, useChartEntry } from '../use-chart-entry'
import type { ChartFrameBox } from '../use-chart-frame-sizing'
import type { ChartCursorPoint, ChartFocusTargets, ChartKeyboardRange } from '../use-chart-keyboard'
import { useChartKeyboard } from '../use-chart-keyboard'
import { useChartMenuReadsMark } from '../use-chart-menu'
import type { ChartMarkAt } from '../use-chart-pointer'
import type { ChartRangeSource } from '../use-chart-range'
import { useChartRange } from '../use-chart-range'

/** The stable no-op the keyboard takes when its stops name no single series. @internal */
function ignoreActiveSeries(_series: number | null): void {}

/** The default for a chart that hides no series. @internal */
const NONE_HIDDEN: ReadonlySet<number> = new Set()

/** The default for a chart with no value rule. @internal */
const NO_RULE_NOTES: readonly (ChartReadoutNote | null)[] = []

/** The props of a chart that its chrome reads ({@link chartChrome}). @internal */
type ChromeProps = {
	title: string | undefined
	/** The id of the title line, or `undefined` for a header that must not take the id. */
	titleId: string | undefined
	subtitle: string | undefined
	legend: ReactNode
	footer: ReactNode
}

/** The parts of the chrome that the tier decides. @internal */
type Chrome = {
	header: ReactNode
	sparkVeil: ReactNode
	legend: ReactNode
	footer: ReactNode
	labelledBy?: string
	corner: ReactNode
	rootClass?: string
	/**
	 * The spark width of the chrome before the measure, which
	 * {@link SparkWidthStyle} reads. It is `undefined` once the frame has a width.
	 */
	sparkWidth?: number
	/**
	 * The width from which a stacked legend takes two rows, before the measure,
	 * which the legend reads ({@link ChartLegendWidthContext}). It is
	 * `undefined` once the frame has a width.
	 */
	legendWidth?: number
}

/**
 * The header, spark veil, and legend a framed chart draws at its resolved tier.
 * A framed tier bands the header above the plot, and keeps the legend beside or
 * below it. With an `aspect`, the header is inside the aspect box. With no
 * `aspect`, as on the heatmap, the plot keeps its own height, and the header
 * adds height above it. Spark strips both to bare marks. The header
 * leaves the flow for a centered hover / focus veil over the plot. The legend
 * drops entirely, so the `flex-1` plot reclaims the whole aspect box and draws
 * as a pure sparkline. It therefore never wraps under a legend band that
 * crushes it to a sliver of dashes. The series then read on the hover tooltip,
 * as the title does on the veil. The footer under the figure drops with the
 * legend. A chart with no title or subtitle draws no header either way.
 *
 * The figure takes its name from the title of an inline header, through
 * `aria-labelledby`. A `figcaption` would not do: the header row also holds the
 * touch menu button, and the name of a figcaption includes the name of that
 * button.
 *
 * A chart that draws no inline header puts the touch menu button in the top
 * end corner of the chart root, and the root then anchors it (`rootClass`).
 * That is a chart with no title or subtitle, and a spark chart, whose header
 * is the veil. The button shows only with `contextMenu.button`. A touch hold opens the menu either way.
 *
 * @internal
 */
function chartChrome(
	tier: ChartTier | undefined,
	{ title, titleId, subtitle, legend, footer }: ChromeProps,
): Chrome {
	const spark = tier === 'spark'

	const head =
		title || subtitle ? (
			<ChartHeader
				title={title}
				titleId={titleId}
				subtitle={subtitle}
				veil={spark}
				action={<ChartMenuButton place="header" />}
			/>
		) : null

	// The veil shows no action, so a spark chart puts the button in the corner.
	const header = spark ? null : head

	return {
		header,
		sparkVeil: spark ? head : null,
		legend: spark ? null : legend,
		footer: spark ? null : footer,
		labelledBy: !spark && title ? titleId : undefined,
		corner: header ? null : <ChartMenuButton place="corner" />,
		rootClass: header ? undefined : 'relative',
	}
}

/** Props for {@link SparkSide}. @internal */
type SparkSideProps = {
	/** The side of the spark width that draws the part. */
	side: 'framed' | 'spark'
	/** The spark width, which scopes the part to the rule of its own chart. */
	sparkWidth: number
	children: ReactNode
}

/**
 * A part of the chrome that only one side of the spark width draws, before the
 * measure ({@link unmeasuredChrome}). A chart whose prepaint changes at the
 * spark width also puts each side of its prepaint in one. The wrapper takes no box (`contents`),
 * so the part lays out as it does with no wrapper. {@link SparkWidthStyle}
 * removes the wrapper on the side that does not draw the part.
 *
 * @internal
 */
export function SparkSide({ side, sparkWidth, children }: SparkSideProps) {
	if (!children) return null

	return (
		<div data-spark-side={side} data-spark-width={sparkWidth} className="contents">
			{children}
		</div>
	)
}

/**
 * The style that shows one side of each {@link SparkSide}: the spark side
 * below `sparkWidth` px, and the framed side from `sparkWidth` px and up. The
 * query starts at {@link clientWidthFrom} of the spark width. A rule selects
 * only the sides of its spark width, so two charts with other widths do not
 * share a rule. It renders in place with its chart, so it leaves nothing in
 * the head when the chart unmounts. With no spark width, it renders nothing.
 *
 * @internal
 */
function SparkWidthStyle({ sparkWidth }: { sparkWidth: number | undefined }) {
	if (sparkWidth === undefined) return null

	const side = (name: SparkSideProps['side']) =>
		`[data-spark-side=${name}][data-spark-width="${sparkWidth}"]`

	const edge = `${clientWidthFrom(sparkWidth)}px`

	const rule = `@container chart (width < ${edge}){${side('framed')}{display:none}}@container chart (width >= ${edge}){${side('spark')}{display:none}}`

	return <style>{rule}</style>
}

/**
 * The chrome of a frame that has no width yet, such as the server render. It
 * is the chrome of the tier that the frame has with no width, which is framed,
 * and the chrome of the spark tier. Each part is in its {@link SparkSide}, and
 * a container query shows one side. A stacked legend takes its rows and its
 * cut at the width of the chart in the same way, from `legendWidth`
 * ({@link ChartLegendWidthContext}). The first paint is thus the chrome that
 * the measure resolves, and the measure only removes the side that does not
 * show.
 *
 * The figure takes its name from the title of the framed header. The veil
 * takes no id, so the id stays unique. A part that is the same on both sides,
 * such as the corner button of a chart with no header, takes no side.
 *
 * @internal
 */
function unmeasuredChrome(
	sparkWidth: number,
	legendWidth: number | undefined,
	tier: ChartTier | undefined,
	props: ChromeProps,
): Chrome {
	const framed = chartChrome(tier, props)

	const spark = chartChrome('spark', { ...props, titleId: undefined })

	// Each part goes in the side that draws it, scoped to this spark width.
	const side = (name: SparkSideProps['side'], part: ReactNode) => (
		<SparkSide side={name} sparkWidth={sparkWidth}>
			{part}
		</SparkSide>
	)

	return {
		header: side('framed', framed.header),
		sparkVeil: side('spark', spark.sparkVeil),
		legend: side('framed', framed.legend),
		footer: side('framed', framed.footer),
		labelledBy: framed.labelledBy,
		corner: framed.corner ?? side('spark', spark.corner),
		rootClass: spark.rootClass,
		sparkWidth,
		legendWidth,
	}
}

/**
 * The chrome of a frame. A frame with no width yet that knows its spark width
 * paints the chrome of both sides of it ({@link unmeasuredChrome}). Every other
 * frame paints the chrome of its tier ({@link chartChrome}).
 *
 * @internal
 */
function resolveChrome(
	width: number,
	tier: ChartTier | undefined,
	sparkWidth: number | undefined,
	legendWidth: number | undefined,
	props: ChromeProps,
): Chrome {
	return width <= 0 && sparkWidth !== undefined
		? unmeasuredChrome(sparkWidth, legendWidth, tier, props)
		: chartChrome(tier, props)
}

/** The accessible-name attributes of the plot region. @internal */
type PlotName = { 'aria-label'?: string; 'aria-labelledby'?: string }

/**
 * The accessible name of the plot region, picked by name. A chart hands the
 * frame the rest of its props, so a prop that the chart does not take off
 * reaches the frame too. The pick keeps such a prop off the `role="img"` region.
 *
 * @internal
 */
export function plotName(label: PlotName): PlotName {
	return { 'aria-label': label['aria-label'], 'aria-labelledby': label['aria-labelledby'] }
}

/**
 * Whether something answers the keyboard cursor: the tooltip, a click that Enter
 * and Space fire, a range that Shift extends, or a context menu that reads the mark under it. A
 * sparkline reads no mark, so its cursor has none.
 */
function keyboardAnswers(
	tooltip: boolean,
	onActivate: ChartFrameProps['onActivate'],
	range: ChartRangeSource | undefined,
	menuReadsMark: boolean,
	spark: boolean,
): boolean {
	return !spark && (tooltip || onActivate !== undefined || range !== undefined || menuReadsMark)
}

/**
 * The plot region's attributes: the keyboard tab stop and its focus ring when
 * `keyboard` makes the region navigable, else a plain non-focusable region. It
 * takes the space its siblings leave: `flex-1` along the figure's main axis,
 * shrinkable across it. A side legend therefore narrows it (`min-w-0`), and a
 * height-driven frame grows it into the room the legend leaves (`min-h-0`).
 *
 * A capped frame reserves its box from its width, and a parent of definite
 * height can make the region shorter. The region is then a column that the
 * box shrinks in, and the box centers in the room that the region has.
 *
 * The plot of a `beside` panel in a figure that holds a ratio takes a square
 * box. From `@sm`, the square takes the height of the figure, not the room that
 * the panel leaves. The plot and the panel then center in the figure as one
 * group. A narrow figure shrinks the square on the inline axis, down to the
 * spark width, and the pie fits the box that is left. Below `@sm`, the square
 * takes the full width, and the panel goes under it. A parent of definite
 * height can make the square shorter (`min-h-0`), and the pie fits the box.
 *
 * @internal
 */
function plotRegionProps(
	keyboard: PlotTabStopProps | null,
	aside: boolean,
	beside: boolean,
	fill: boolean,
	capped: boolean,
) {
	// From `@sm`, the square needs a height that the figure gives, not the drawing.
	const square = aside && beside && fill

	return {
		...keyboard,
		className: cn(
			'relative rounded-sm',
			keyboard && k.focus.plot,
			// The square keeps the spark width (`SPARK_WIDTH`), as the panel leaves it.
			square ? 'aspect-square w-full @sm:w-auto @sm:min-w-40' : (aside || fill) && 'flex-1',
			aside && !square && 'min-w-0',
			(fill || capped) && 'min-h-0',
			capped && !fill && 'flex flex-col justify-center',
		),
	}
}

/**
 * The cap of a frame. A frame that reserves its height from its width (a ratio
 * or a content fit) takes that height as a preference. A parent of definite
 * height caps the root, each box in it shrinks, and the plot measures the capped
 * height. A parent of auto height ignores the cap, so the chart takes its
 * preferred height. A fixed or a fill frame has no cap.
 *
 * The root keeps `min-height: auto`. In a flex column, the root therefore does
 * not shrink under its preferred height to share the column with its siblings.
 * A column of charts that is taller than the room scrolls, as before. A caller
 * that wants the chart to take the room its siblings leave puts `min-h-0` on it.
 *
 * The root takes the height of its content (`h-fit`), so it does not stretch on
 * the cross axis of its parent. A taller cell of a grid or a flex row therefore
 * does not make the chart taller. The alignment of the parent still applies.
 * A caller that wants the chart to fill more room sizes the root itself, such as
 * with `flex-1` in a column. The figure then grows into that room.
 *
 * @internal
 */
function frameCap(
	aspect: number | undefined,
	reserve: FrameReserve | null,
): { capped: boolean; capClass?: string } {
	const capped = aspect !== undefined || reserve !== null

	return capped ? { capped, capClass: 'max-h-full h-fit' } : { capped }
}

/**
 * The HTML layer over the SVG ({@link ChartFrameProps.layer}), at the pixel
 * size of the drawing. With no layer, or before the width is measured, it
 * renders nothing.
 *
 * @internal
 */
function PlotLayer({ width, height, layer }: { width: number; height: number; layer: ReactNode }) {
	if (!layer || width === 0) return null

	return (
		<div
			aria-hidden="true"
			data-slot="chart-layer"
			// biome-ignore lint/plugin/no-physical-side: the layer keeps the physical axis of the drawing that it covers
			className="pointer-events-none absolute left-0 top-0"
			style={{ width, height }}
		>
			{layer}
		</div>
	)
}

/**
 * The overlay node, and the plot's reference to it. See {@link ChartFrameProps.overlay}.
 *
 * @internal
 */
function describingOverlay(overlay: ReactNode, id: string) {
	return overlay
		? { describedBy: id, node: <div id={id}>{overlay}</div> }
		: { describedBy: undefined, node: null }
}

/**
 * The series of the one pointed mark, for a chart whose marks read the series
 * emphasis alone, such as a pie. It is `null` where the marks read the pointed
 * target themselves (`emphasizeMarks`).
 *
 * @internal
 */
function pointedSeries(pointed: ChartTarget | null, emphasizeMarks: boolean): number | null {
	return emphasizeMarks ? null : (targetMark(pointed)?.series ?? null)
}

/**
 * The series emphasis of a frame: the series that a legend entry, the keyboard
 * cursor, or a pie slice points at, and its setter.
 *
 * @param hidden - The series that cannot hold the emphasis.
 * @param count - The number of series, or `undefined` for no bound.
 * @param pointed - The series of the pointed mark, which wins, or `null` for none.
 * @returns The emphasis, or `null` while the pointed series is hidden or past
 * the count, and the setter, which keeps its identity.
 * @internal
 */
function useSeriesEmphasis(
	hidden: ReadonlySet<number>,
	count: number | undefined,
	pointed: number | null,
): [number | null, (index: number | null) => void] {
	const [focus, setFocus] = useState<number | null>(null)

	const series = pointed ?? focus

	const held = series !== null && !hidden.has(series) && (count === undefined || series < count)

	return [held ? series : null, setFocus]
}

/**
 * How a chart with no shared categories, such as a scatter, finds the one point
 * that its context menu targets.
 *
 * @internal
 */
export type ChartMenuPoints = {
	/** The row in `data` of a drawn mark, or `null` for a mark that draws nothing. */
	row: (mark: ChartMarkRef) => number | null
	/** The mark at a stop of the keyboard cursor. */
	stop: (column: number, stop: number) => ChartMarkRef | null
	/** The hit test of the pointer, for a readout that a pointer opened. */
	at: ChartMarkAt
}

/** The menu target of `mark`, or of the hover `index` on a chart with shared categories. @internal */
function menuMark(
	index: number | null,
	mark: ChartMarkRef | null,
	points: ChartMenuPoints | undefined,
): ChartMenuMark | null {
	if (!points) return index === null ? null : { index, series: null }

	const row = mark && points.row(mark)

	return mark === null || row === null ? null : { index: row, series: mark.series }
}

/**
 * The mark that the context menu of a key press targets: the category of the
 * shown readout, which is that of the keyboard cursor. It is `null` with no
 * readout, so a per-mark menu item does not show. A menu that a pointer opens
 * takes its target from the mark under it ({@link ChartActions.targetMenu}).
 *
 * With `points`, it is the one point that the readout reads. For a readout of the
 * pointer, the hit test runs again where the readout stands, with its mark held.
 * So the mark wins over a disc that it overlaps, and new data cannot leave the
 * target on a mark that is gone. Else it is the point at the `stop` of the
 * keyboard cursor.
 *
 * @internal
 */
function keyMenuTarget(
	{ index, point, onData, mark: read }: ChartHoverState,
	snaps: boolean,
	points: ChartMenuPoints | undefined,
	stop: number | undefined,
): ChartMenuMark | null {
	if (index === null || point === null || !(onData || snaps)) return null

	if (!points) return menuMark(index, null, points)

	if (read !== null) return menuMark(index, points.at(point.x, point.y, read, index), points)

	return menuMark(index, stop === undefined ? null : points.stop(index, stop), points)
}

/** Props for {@link ChartFrame}; the accessible name spreads onto the `role="img"` plot region. @internal */
export type ChartFrameProps = AccessibleName & {
	/**
	 * Measuring ref from `usePlotFrame`, attached to the plot region: the box
	 * the drawing actually fills, so a side legend never inflates the width.
	 */
	ref: RefObject<HTMLDivElement | null>
	/**
	 * Receives the chart root, which is inside the chart's font context. A chart
	 * that measures its label text (`useChartTextWidth`) passes its `hostRef`. A
	 * chart that also measures the root box composes the two refs, as the heatmap
	 * does.
	 */
	textHostRef?: Ref<HTMLDivElement>
	/** The box that the frame lays out ({@link ChartFrameBox}). */
	frame: ChartFrameBox
	/**
	 * The chart title, drawn above the plot. With an `aspect`, it is inside the
	 * aspect box, so the drawing fills the height it leaves. With no `aspect`, it
	 * adds height above the plot. It is clipped to one line with a reveal tooltip. At
	 * the spark tier it leaves the flow for a centered hover / focus veil over the
	 * marks instead.
	 */
	title?: string
	/** The chart subtitle, muted under the {@link ChartFrameProps.title | title}, sharing its clip and spark veil. */
	subtitle?: string
	/** The prepared legend row, or `null` to omit it (single series). */
	legend: ReactNode
	/**
	 * Where the legend sits: a row under or above the plot, or a static panel
	 * beside it. A row is centered at all widths. A panel sits side by side once
	 * the chart's own container is wide enough, and under the chart below that
	 * width.
	 * @defaultValue 'bottom'
	 */
	legendPlacement?: ChartLegendPlacement
	/**
	 * A side panel and the plot are one group, for a round plot such as a pie.
	 * From `@sm`, the figure holds the ratio, the plot is a square next to the
	 * panel, and the two center in the figure. Below `@sm`, the figure drops the
	 * ratio. The plot is a square of the full width, and the panel wraps under
	 * it, so the chart gets taller and the plot keeps its size.
	 * @defaultValue false
	 */
	legendBeside?: boolean
	/**
	 * The legend is a color-scale rail, not a categorical panel. A rail beside
	 * the plot keeps the wider gap that the choropleth's rail keeps, so the two
	 * color-scaled charts match.
	 * @defaultValue false
	 */
	rail?: boolean
	/**
	 * The values behind the marks as a cached thunk, or `null` when there is
	 * nothing to read. A thunk so the mount-critical render never formats the
	 * cells ({@link ChartReadoutSource}). The tooltip materializes it on the first
	 * hover, and the deferred data table a low-priority beat after mount.
	 */
	readout: ChartReadoutSource | null
	/**
	 * The series indices, in the order the tooltip lists {@link readout}'s rows:
	 * the marks' own visible top-to-bottom order. Omitted, the rows keep the
	 * readout's series order. The hidden data table always reads in series order.
	 */
	readoutOrder?: number[]
	/**
	 * The readout row of each rule, aligned with the `references` prop, or `null`
	 * for a rule with nothing to say. Where the pointer emphasizes the data, the
	 * tooltip adds the row of each rule that it emphasizes with it.
	 */
	ruleNotes?: readonly (ChartReadoutNote | null)[]
	/**
	 * The series that cannot hold the series emphasis: the series the legend
	 * toggled off, and for a pie the rows that draw no slice. An emphasis on one of
	 * them resolves to `null`, because to dim each mark against an invisible series
	 * would read as a broken chart. Empty by default.
	 */
	hidden?: ReadonlySet<number>
	/**
	 * The number of series, and for a pie the number of rows. An emphasis at or
	 * past it resolves to `null`: the data can drop the series that a still
	 * pointer or a legend entry held. Omitted, no bound applies.
	 */
	seriesCount?: number
	/**
	 * The series emphasis joins the {@link ChartMarkEmphasis} that the marks and the
	 * tooltip read. The tooltip then dims each other row, as the marks do. A chart
	 * whose marks read {@link ChartSeriesEmphasisContext} themselves, such as the
	 * pie, leaves it off.
	 * @defaultValue false
	 */
	emphasizeMarks?: boolean
	/** Mount the hover tooltip. */
	tooltip: boolean
	/**
	 * A tooltip that the chart draws in place of the shared {@link ChartTooltip}.
	 * It mounts under the same gate: `tooltip` on, a tier above spark, a readout,
	 * and a measured width. It reads the hover through `useChartHover`, as the
	 * shared one does. The heatmap reads one cell with it, not a category.
	 */
	customTooltip?: ReactNode
	/** Snap targets when the crosshair snaps, carrying the tooltip to the intersection. */
	snap?: ChartSnap
	/**
	 * Per-category anchor points that make the plot a keyboard tab stop: the
	 * arrow keys walk them through the same hover the pointer drives. Absent (or
	 * empty), the region stays a plain non-focusable `role="img"`.
	 */
	focus?: ChartFocusTargets
	/**
	 * The text of the reference line at an index of {@link focus}'s `references`,
	 * or `null` for none. A key that moves the cursor onto the line speaks this
	 * text through the shared polite live region, because the rule's tooltip sits
	 * in the `aria-hidden` plot. Absent, a stop on a rule speaks nothing.
	 */
	describeReference?: (reference: number) => string | null
	/**
	 * The text of the point at a stop of {@link focus}, for a chart whose stops do
	 * not index {@link readout}'s categories, or whose readout cell holds more than
	 * one point. It takes the hover index, the series, and the place of the stop in
	 * its category. A key that moves the cursor onto the point speaks this text.
	 * Absent, the frame speaks the readout at the index of the stop. The heatmap
	 * names one cell with it, because its stops write a row-major cell index and
	 * its readout has one category for each column. The scatter names one point,
	 * because its readout joins the points that share an x.
	 */
	describePoint?: (index: number, series: number | null, stop: number) => string | null
	/**
	 * The text that names the mark at a context-menu target, for its label
	 * ({@link ChartContextMenuTarget}), for a chart whose hover index does not index
	 * {@link readout}'s categories. Absent, the label is the readout category at the
	 * index. The heatmap names one cell with it. The scatter names one point, by its
	 * row and its series.
	 */
	nameMark?: (index: number, series: number | null) => string | null
	/**
	 * Finds the one point that the context menu targets, for a chart whose points
	 * have no shared categories. Absent, the menu targets the hover index.
	 */
	menuPoints?: ChartMenuPoints
	/**
	 * The keyboard cursor emphasizes the series it lands on (`null` off any), in
	 * the same channel as the legend. The marks then recede the rest and the
	 * tooltip dims their rows. Off, keyboard navigation leaves the emphasis alone:
	 * a chart whose stops name no single series.
	 * @defaultValue false
	 */
	keyboardEmphasis?: boolean
	/**
	 * The click callback of the chart, as Enter and Space on the plot fire it: the
	 * hover index of the data point under the keyboard cursor, the key press, and
	 * the place of its stop in the category. Absent, the plot leaves both keys to
	 * the browser.
	 */
	onActivate?: (index: number, press: ChartPress, stop: number) => void
	/** What a range select reads. Absent, a drag and Shift with an arrow draw no range. */
	range?: ChartRangeSource
	/**
	 * The keys of the held selection, or `null`: hover indices, or the keys
	 * that {@link selectionKey} gives. Marks that read the mark emphasis keep full
	 * strength on these and recede elsewhere. A hover does not take the emphasis
	 * while a selection is held. The keyboard cursor says "selected" on a stop at
	 * one of these, and speaks the new state after Enter or Space picks it. Where the
	 * stops index {@link readout}'s categories (no {@link describePoint}), the
	 * data table also names the row of each one "selected".
	 */
	selected?: ReadonlySet<number> | null
	/**
	 * The keys of {@link selected}, for a chart whose selection names data points
	 * by another key than the hover index, such as a scatter. Absent, a mark keys
	 * on its datum and a keyboard stop on its hover index.
	 */
	selectionKey?: ChartSelectionKey
	/**
	 * Which way a cartesian chart faces, so the snapped tooltip anchor transposes.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
	className?: string
	/**
	 * HTML layered over the SVG inside the plot region: a donut's center content.
	 *
	 * @remarks The plot takes the overlay as its description (`aria-describedby`).
	 * The plot is `role="img"`, whose children assistive tech does not read, so the
	 * reference is what lets a screen reader read the overlay, such as a donut's total.
	 */
	overlay?: ReactNode
	/**
	 * HTML drawn over the SVG, in the units of the drawing: a pixel from the top
	 * left of the SVG is a pixel from the top left of the layer. It is hidden
	 * from assistive tech and takes no pointer, so it holds marks that the
	 * readout and the visually-hidden list already read, such as the callouts.
	 * It draws once the width is measured, as the SVG does.
	 */
	layer?: ReactNode
	/**
	 * Content under the figure, out of the aspect box: the reference rules of a
	 * stacked legend, as a row of chips or as notes. It adds to the height of the
	 * chart, and takes none from the plot. Spark drops it with the legend.
	 */
	footer?: ReactNode
	/** Visually-hidden HTML beside the data table: reference-line parity outside the plot. */
	annotations?: ReactNode
	/**
	 * The options of the right-click context menu, forwarded from the prop of the
	 * chart. `false` removes the menu. `true` or no value shows the default
	 * actions alone.
	 * @see {@link ChartContextMenu}
	 */
	contextMenu?: boolean | ChartContextMenuOptions
	/**
	 * A fresh copy of the whole chart for the menu's fullscreen view: a live
	 * re-mount, so hover and keyboard keep working at the dialog size. Ignored
	 * when the frame is itself rendering inside the fullscreen dialog.
	 */
	fullscreen?: ReactElement
	/**
	 * The drawing before the width is measured, in place of the SVG.
	 *
	 * @remarks A chart gives one only when its fit needs no measure, such as a
	 * seat chart, a cartesian chart, whose text widths come from
	 * a table of the font, or a point chart, whose gutter takes an estimate of
	 * its tick labels. The drawing must then sit where the
	 * measured SVG draws it, at each size. Without it, the box stays empty until
	 * the width is measured. Each drawing spreads `PREPAINT_DRAWING`, so the
	 * first marks rest only where the reader sees a drawing.
	 */
	prepaint?: ReactNode
	/** The SVG content: axes, gridlines, marks, and the hit layer. */
	children: ReactNode
}

/**
 * The text of the point at a keyboard stop: its readout, which says "selected"
 * where the chart holds the point selected. A chart that gives `describePoint`
 * names the point through it. Else the text is the readout at the hover index
 * of the stop.
 *
 * @internal
 */
function pointText(
	intl: IntlShape,
	isSelected: StopSelected,
	describePoint: ChartFrameProps['describePoint'],
	readout: ChartReadoutSource | null,
	order: number[] | undefined,
): (index: number, series: number | null, stop: number) => string | null {
	return (index, series, stop) => {
		const text = describePoint
			? describePoint(index, series, stop)
			: readout && describeReadout(readout(), index, series, order)

		return text && selectedText(intl, text, isSelected(index, series, stop))
	}
}

/** The indexes that read lit: those of a range that runs, else the held selection. @internal */
function litIndexes(
	span: ChartRangeSpan | null,
	selected: ReadonlySet<number> | null,
): ReadonlySet<number> | null {
	if (span === null) return selected

	return new Set(
		Array.from({ length: span.last - span.first + 1 }, (_, offset) => span.first + offset),
	)
}

/**
 * The range that the keyboard draws. Each step speaks the range, and the key
 * that ends it arms the pick speech first ({@link useChartPickSpeech}). It is
 * `undefined` where the chart takes no range.
 *
 * @internal
 */
function keyboardRange(
	range: ChartRangeActions,
	source: ChartRangeSource | undefined,
	intl: IntlShape,
	arm: () => void,
): ChartKeyboardRange | undefined {
	if (source === undefined) return undefined

	return {
		running: range.running,
		drop: range.drop,
		step: (from, to) => {
			if (!range.running()) range.start(from)

			const span = range.extend(to)

			if (span === null) return

			const { first, last } = span

			announce(
				intl.formatMessage(chartMessages.range, {
					first: source.labels[first] ?? '',
					last: source.labels[last] ?? '',
					count: last - first + 1,
				}),
			)
		},
		end: (press) => {
			arm()

			range.end(press)
		},
	}
}

/** Whether the held selection holds the point at a keyboard stop. @internal */
type StopSelected = (index: number, series: number | null, stop: number) => boolean

/**
 * Whether the held selection holds the point at a keyboard stop: its hover
 * index, or the key that `key` gives for it.
 *
 * @internal
 */
function stopSelected(
	selected: ReadonlySet<number> | null,
	key: ChartSelectionKey | undefined,
): StopSelected {
	return (index, series, stop) => {
		if (selected === null) return false

		const at = key ? key.stop(index, series, stop) : index

		return at !== null && selected.has(at)
	}
}

/**
 * The click callback that Enter and Space fire, which arms the pick speech
 * first, or `undefined` for a chart with no click callback. The keys then stay
 * with the browser.
 *
 * @internal
 */
function pickActivation(
	onActivate: ChartFrameProps['onActivate'],
	arm: () => void,
): ChartFrameProps['onActivate'] {
	return (
		onActivate &&
		((index, press, stop) => {
			arm()

			onActivate(index, press, stop)
		})
	)
}

/**
 * The rows of the data table that a held selection names. The table has one row
 * for each category of the readout. The stops index those categories unless the
 * chart names its points through `describePoint`, so the selection names rows
 * only then.
 *
 * @internal
 */
function tableSelection(
	selected: ReadonlySet<number> | null,
	describePoint: ChartFrameProps['describePoint'],
): ReadonlySet<number> | null {
	return describePoint ? null : selected
}

/**
 * Speaks a keyboard pick on the chart. Enter and Space pick the point under the
 * cursor through the click callback, and the chart echoes the pick into its
 * `selected` in a later render. That render speaks the new state of the point.
 *
 * @param point - The data point under the keyboard cursor, or `null` off a point.
 * @param isSelected - Whether the held selection holds the point at a stop.
 * @param describe - The text of the point at a stop, with its selected state.
 * @returns `arm`, which the frame calls just before it fires the click callback.
 * @internal
 */
function useChartPickSpeech(
	point: ChartCursorPoint | null,
	isSelected: StopSelected,
	describe: (index: number, series: number | null, stop: number) => string | null,
): () => void {
	return usePlotPickSpeech(
		point && `${point.index}:${point.series}:${point.stop}`,
		point !== null && isSelected(point.index, point.series, point.stop),
		() => point && describe(point.index, point.series, point.stop),
	)
}

/**
 * The shared chart shell: legend and visually-hidden data table as plain
 * HTML around a `role="img"` plot region holding the `aria-hidden` SVG and
 * the tooltip overlay. Owns the hover store and provides it through
 * `ChartHoverContext`. A pointer move renders only the readers that subscribe
 * to it: the overlays and hit layers, not the frame or the marks. Owns the series emphasis too, and provides it through
 * `ChartActionsContext` and `ChartSeriesEmphasisContext`. A legend hover
 * therefore renders the frame and the readers of the emphasis, not the chart
 * body. The readout thunk and the data table keep their identity.
 *
 * @internal
 */
export function ChartFrame({
	ref,
	textHostRef,
	frame: { width, fixedWidth, height, reserve, fill, aspect, tier, sparkWidth, legendWidth },
	title,
	subtitle,
	legend,
	legendPlacement = 'bottom',
	legendBeside = false,
	rail = false,
	readout,
	readoutOrder,
	ruleNotes = NO_RULE_NOTES,
	hidden = NONE_HIDDEN,
	seriesCount,
	emphasizeMarks = false,
	tooltip,
	customTooltip,
	snap,
	focus,
	describeReference,
	describePoint,
	nameMark,
	menuPoints,
	keyboardEmphasis = false,
	onActivate,
	range: rangeSource,
	selected = null,
	selectionKey,
	orientation,
	className,
	overlay,
	layer,
	footer,
	annotations,
	contextMenu,
	fullscreen,
	prepaint,
	children,
	...label
}: ChartFrameProps) {
	// The chart root, read by the context menu to rasterize the chart for an
	// image export.
	const rootRef = useRef<HTMLDivElement>(null)

	const rootRefs = useComposedRefs(rootRef, textHostRef)

	const intl = useIntl()

	// The hover lives in a store the frame makes once. A pointer move then renders
	// only the readers that subscribe to it (tooltip, crosshair, hit layers), and
	// not the frame, its header, its legend, or its context menu.
	const [hoverStore] = useState(createChartHoverStore)

	// The mark under the pointer at the moment the right-click landed: snapshotted on the contextmenu
	// event, NOT read live from the hover store. The open menu overlays the plot, so moving the pointer toward a
	// menu item immediately leaves the plot and clears the hover; a live read would recompute the items
	// mid-interaction and drop the per-mark entry the user is about to click.
	//
	// `ChartContextMenu` takes the mark and mints the target object a function-form `items` receives.
	const [menuTarget, setMenuTarget] = useState<ChartMenuMark | null>(null)

	// The rule that a legend chip points at.
	const [pointerReference, setPointerReference] = useState<number | null>(null)

	// What the pointer emphasizes in the plot (a bar, a disc, or the lines and the
	// rules in reach), resolved by the hit layer. It recedes every mark and every
	// rule outside it, and its marks merge below with the series the legend or
	// keyboard emphasizes: the pointed marks win while they're held, the coarse
	// series emphasis stands in the rest of the time.
	const [pointed, setPointed] = useState<ChartTarget | null>(null)

	// The frame owns the series emphasis, not the chart body: a legend hover then
	// does not run the body, which would make a new readout thunk and format the
	// data table again. A pie reads its pointed slice through it too, because its
	// marks do not read the mark emphasis.
	const [seriesEmphasis, setSeriesFocus] = useSeriesEmphasis(
		hidden,
		seriesCount,
		pointedSeries(pointed, emphasizeMarks),
	)

	const point = useCallback((target: ChartTarget | null) => {
		// Bail on a no-op so sweeping within one target (or off the marks entirely
		// once already clear) costs no mark re-render, the same guard the hover store keeps.
		setPointed((prev) => (sameTarget(prev, target) ? prev : target))
	}, [])

	// Whether a key moved the cursor after the last event of the pointer.
	const keyHeld = useRef(false)

	const targetMenu = useStableEvent((index: number | null, mark: ChartMarkRef | null) =>
		setMenuTarget(menuMark(index, mark, menuPoints)),
	)

	const { span, actions: range } = useChartRange(rangeSource)

	// The setters keep their identity, so the value does too.
	const actions = useMemo<ChartActions>(
		() => ({
			point,
			pointReference: setPointerReference,
			focusSeries: setSeriesFocus,
			targetMenu,
			takePointer: () => {
				keyHeld.current = false
			},
			keyHolds: () => keyHeld.current,
			range,
		}),
		[point, setSeriesFocus, targetMenu, range],
	)

	// The frame owns the spark posture end to end: it stands the tooltip and
	// keyboard down here, veils the header and drops the legend (chartChrome), lays
	// the `k.drawing` pointer veto over the SVG so nothing inside can take a hover,
	// click, or cursor, and publishes the tier through ChartTierContext so the
	// interactive layers (hit areas, crosshair, value labels, reference hovers)
	// stand themselves down. A chart never gates any of that per call site.
	const spark = tier === 'spark'

	// Spark sheds its hover chrome with the rest of its anatomy: a sparkline reveals
	// what it is through the title veil on hover, not a data readout, so the tooltip
	// (and the keyboard cursor whose only output is that tooltip) stand down. The
	// accessible name and the data table still carry its values. Every wider tier
	// keeps the caller's `tooltip`.
	const tooltipShown = tooltip && !spark && span === null

	const menuReadsMark = useChartMenuReadsMark(contextMenu)

	const isSelected = stopSelected(selected, selectionKey)

	const describeRead = pointText(intl, isSelected, describePoint, readout, readoutOrder)

	// The tooltip is `aria-hidden`, so a key that moves the cursor onto a point
	// also speaks the text of that point through the shared polite live region. A
	// pointer move speaks nothing.
	const announceRead = (index: number, series: number | null, stop: number) => {
		const text = describeRead(index, series, stop)

		if (text) announce(text)
	}

	// The same for a key that moves the cursor onto a reference line: it speaks the
	// label and the value of that line.
	const announceReference = (reference: number) => {
		const text = describeReference?.(reference)

		if (text) announce(text)
	}

	// The arm is read at the key press, after the keyboard below gives the point.
	const activatePick = pickActivation(onActivate, () => armPick())

	// Arrow-key navigation over the value points and reference lines, driving the
	// same hover the pointer does: a tab stop only where something answers it.
	// A click callback keeps the stop with the tooltip off, so Enter and Space fire
	// what a click fires. A menu that reads the mark under the cursor keeps it too.
	// The live region then names the point alone.
	const {
		tabStop: keyboard,
		reference: activeReference,
		point: cursorPoint,
	} = useChartKeyboard(
		focus,
		orientation ?? 'vertical',
		readout !== null && keyboardAnswers(tooltip, onActivate, rangeSource, menuReadsMark, spark),
		hoverStore,
		keyboardEmphasis ? setSeriesFocus : ignoreActiveSeries,
		announceRead,
		announceReference,
		activatePick,
		// A key that moves the cursor takes the emphasis from a pointer at rest, so
		// the lit mark is the one that the readout reads.
		(onStop) => {
			keyHeld.current = onStop

			if (onStop) point(null)
		},
		keyboardRange(range, rangeSource, intl, () => armPick()),
	)

	const armPick = useChartPickSpeech(cursorPoint, isSelected, describeRead)

	// The rules recede to an emphasis: the rules that the pointer emphasizes (none
	// for a pointer on the data alone), else the rule of a pointed legend chip,
	// else the rule under the keyboard cursor. The pointer wins over a still-held
	// keyboard focus. Where the emphasis holds rules and no mark, the marks recede
	// as a whole. Where the pointer emphasizes marks, each mark outside them
	// recedes through the mark emphasis instead.
	const emphasis = useMemo<ChartEmphasis>(() => {
		const held = pointerReference ?? activeReference

		let rules: ChartEmphasis['emphasizedReferences'] = null

		if (pointed) rules = pointed.rules
		else if (held !== null) rules = [held]

		return {
			activeReference,
			pointed,
			emphasizedReferences: rules,
			marksRecede: rules !== null && rules.length > 0 && !pointed?.marks.length,
		}
	}, [pointed, pointerReference, activeReference])

	// The mark emphasis the marks and tooltip both read: the pointed marks, else
	// the series the legend or keyboard emphasizes, lifted to a whole-series
	// reference. The held selection lights only its own data under either.
	const markSeries = emphasizeMarks ? seriesEmphasis : null

	// A pointer on rules alone emphasizes no mark: the marks recede as a whole.
	const pointedMarks = pointed?.marks.length ? pointed.marks : null

	// The rows of the rules that the pointer emphasizes with the data. On rules
	// alone the readout does not show, and the tooltip of a rule reads them.
	const pointedRuleNotes = useMemo(
		() => (pointed?.rules ?? []).flatMap((rule) => ruleNotes[rule] ?? []),
		[pointed, ruleNotes],
	)

	// A range that runs lights its own data, in place of the held selection.
	const lit = useMemo(() => litIndexes(span, selected), [span, selected])

	const markEmphasis = useMemo(
		() => chartMarkEmphasis(pointedMarks, markSeries, lit, selectionKey?.mark),
		[pointedMarks, markSeries, lit, selectionKey],
	)

	// The same emphasis as a store, for the readers of one mark. It publishes after
	// the commit, and each reader that flips renders again before the paint.
	const [markStore] = useState(() => createValueStore(markEmphasis))

	const entry = useChartEntry(width > 0, ref)

	useLayoutEffect(() => markStore.set(markEmphasis), [markStore, markEmphasis])

	// The SVG renders at its committed pixel size and anchors to the box's
	// top-left, its `viewBox` matching so user units map 1:1 to pixels, never
	// `size-full`, which would scale the drawing (axis labels and all) to whatever
	// CSS size the box holds. `usePlotFrame` commits each resize before the paint,
	// so the pixel size of the drawing matches the box in the frame that resizes
	// it. Absolute, so it stays out of flow and the box owns its own size.
	// At spark `k.drawing` renders the whole drawing pointer-inert: the veto half
	// of the spark posture, killing mark hover styling and any hit target inside.
	const svg =
		width > 0 ? (
			<svg
				aria-hidden="true"
				// The drawing is physical: its geometry runs left to right, so its text
				// anchors must too. In a right-to-left page an end anchor would otherwise
				// run each label from its anchor into the plot. The bidi of the text
				// itself still reads a right-to-left label in its own order.
				direction="ltr"
				className={cn(
					// biome-ignore lint/plugin/no-physical-side: the drawing keeps its physical axis, so it sits at the left edge of the plot
					'absolute left-0 top-0 block',
					k.drawing(spark),
				)}
				width={width}
				height={height}
				viewBox={`0 0 ${width} ${height}`}
			>
				{children}
			</svg>
		) : (
			prepaint
		)

	const aside = legendAside(legendPlacement)

	// A free-form fill frame grabs the container's height itself, since no ratio
	// wrapper supplies it; a ratio-with-legend frame instead leans on the figure's
	// `aspect-ratio` and needs no container height.
	const containerFill = fill && aspect === undefined

	const { capped, capClass } = frameCap(aspect, reserve)

	// A framed tier bands the header above the plot and keeps the legend; spark
	// strips both to bare marks: the header to a centered hover / focus veil, the
	// legend gone so the plot reclaims the whole aspect box (see chartChrome).
	const titleId = useId()

	const plotOverlay = describingOverlay(overlay, useId())

	const chrome = resolveChrome(width, tier, sparkWidth, legendWidth, {
		title,
		titleId,
		subtitle,
		legend,
		footer,
	})

	const plotRegion = (
		<div
			ref={ref}
			data-slot="chart-plot"
			role="img"
			{...plotName(label)}
			aria-describedby={plotOverlay.describedBy}
			{...plotRegionProps(keyboard, aside, legendBeside, fill, capped)}
		>
			{/* PlotBox reserves the box height from its own width, steady before
			    the width is measured and across animation replays. It takes a fixed
			    pixel height instead, or (under `fill`) fills the height its region
			    already holds. The tooltip sits outside so its clip never touches it. */}
			<PlotBox reserve={reserve} height={height} fill={fill} whole>
				{svg}

				<PlotLayer width={width} height={height} layer={layer} />
			</PlotBox>

			{plotOverlay.node}

			{chrome.sparkVeil}

			{tooltipShown &&
				readout &&
				width > 0 &&
				(customTooltip ?? (
					<ChartTooltip
						plotRef={ref}
						readout={readout}
						order={readoutOrder}
						snap={snap}
						orientation={orientation}
						// The pointed marks dim the other rows too, so a hovered bar or the lines
						// in reach foreground their rows exactly as the coarse legend emphasis
						// does. The notes of the rules recede as the rules do.
						emphasis={markEmphasis.marks}
						ruleEmphasis={emphasis.emphasizedReferences}
						rules={pointedRuleNotes}
					/>
				))}
		</div>
	)

	const chartRoot = (
		<div
			ref={rootRefs}
			data-slot="chart"
			data-tier={tier}
			// A capped chart claims the height of its content. A box that can grow, such
			// as a dashboard tile in the re-pack of a narrow board, then does not cap it.
			data-content-height={dataAttr(capped)}
			// Capture phase, so the snapshot lands before the menu's own handler opens it: the menu then
			// renders from a target that stays put however the pointer travels while it is open.
			// A menu key fires the event at the focused plot region itself. Any other event starts
			// with no target, and the mark under its point then sets one.
			onContextMenuCapture={(event) =>
				setMenuTarget(
					event.target === ref.current
						? keyMenuTarget(hoverStore.get(), snap != null, menuPoints, cursorPoint?.stop)
						: null,
				)
			}
			// A held touch selects no text on the page, a chart with no context menu included.
			// The hold of the context menu itself starts on the menu surface around the root.
			onPointerDown={holdTextSelection}
			className={cn(
				// A query container so the legend lays out against the chart's own width,
				// not the viewport: a chart in a narrow column stacks its legend even on
				// a wide screen. `w-full` fills whatever box it is handed: the anatomy
				// resolves from that box (the intrinsic tiers), so a chart reads at any
				// width without a max-width cap. A `className` still overrides through
				// twMerge for a caller that wants to bound it. The container has a
				// name, so the rule of the paint before the measure (SparkWidthStyle) reads
				// the width of this chart and not of a container in it.
				// The named group scopes the spark header's hover / focus veil to the
				// chart, so it never trips on an unnamed `group-hover` inside the marks.
				'group/chart @container/chart flex flex-col gap-3',
				chrome.rootClass,
				// The whole chart, labels included, selects no text and opens no callout
				// under a hold.
				k.touch.readout,
				// A tap selects, so no double-tap zoom holds it back.
				k.touch.tap,
				fixedWidth === undefined && 'w-full',
				capClass,
				// A chart that fills its box keeps all of its boxes in that box. The touch
				// target of a legend control reaches past the control. At the bottom edge
				// of the chart, it would otherwise add scroll range to a box that scrolls,
				// such as the content box of a dashboard tile. `overflow-clip` makes no
				// scroll container, so the chart stays out of the scroll of its box.
				containerFill && 'h-full overflow-clip',
				className,
			)}
			style={fixedWidth === undefined ? undefined : { width: fixedWidth }}
		>
			<SparkWidthStyle sparkWidth={chrome.sparkWidth} />

			<ChartEntryContext value={entry}>
				<ChartTierContext value={tier ?? 'standard'}>
					<ChartRangeContext value={span}>
						<ChartLegendWidthContext value={chrome.legendWidth}>
							<ChartEmphasisContext value={emphasis}>
								<ChartMarkEmphasisContext value={markEmphasis}>
									<ChartMarkEmphasisStoreContext value={markStore}>
										<ChartActionsContext value={actions}>
											<ChartSeriesEmphasisContext value={seriesEmphasis}>
												<ChartHoverContext value={hoverStore}>
													<ChartPlotReserveContext value={reserve}>
														<ChartFigure
															plot={plotRegion}
															header={chrome.header}
															labelledBy={chrome.labelledBy}
															legend={chrome.legend}
															legendPlacement={legendPlacement}
															beside={legendBeside}
															rail={rail}
															aside={aside}
															containerFill={containerFill}
															capped={capped}
															aspect={aspect}
															height={height}
														/>
													</ChartPlotReserveContext>

													{chrome.footer}
												</ChartHoverContext>
											</ChartSeriesEmphasisContext>
										</ChartActionsContext>
									</ChartMarkEmphasisStoreContext>
								</ChartMarkEmphasisContext>
							</ChartEmphasisContext>
						</ChartLegendWidthContext>
					</ChartRangeContext>
				</ChartTierContext>
			</ChartEntryContext>

			{readout && (
				<ChartTable
					readout={readout}
					selected={tableSelection(selected, describePoint)}
					label={plotName(label)['aria-label']}
					labelledBy={plotName(label)['aria-labelledby']}
				/>
			)}

			{annotations}

			{chrome.corner}
		</div>
	)

	return (
		<ChartContextMenu
			contextMenu={contextMenu}
			rootRef={rootRef}
			readout={readout}
			title={title}
			label={plotName(label)['aria-label']}
			fullscreen={fullscreen}
			// The frame owns the hover store, and this wrapper sits outside `ChartHoverContext` (it wraps
			// the provider), so the right-clicked mark travels down as a prop for a per-mark menu item.
			target={menuTarget}
			nameTarget={nameMark}
		>
			{chartRoot}
		</ChartContextMenu>
	)
}

/** Props for {@link ChartFigure}. @internal */
type ChartFigureProps = {
	plot: ReactNode
	/** The inline header banded above the plot, or `null`. */
	header: ReactNode
	/** The id of the visible title, which names the figure, or `undefined` for no visible title. */
	labelledBy?: string
	legend: ReactNode
	legendPlacement: ChartLegendPlacement
	/** A side panel and the plot are one group, and the figure holds the ratio only from `@sm`. */
	beside: boolean
	/** The legend is a color-scale rail, which keeps a wider gap beside the plot. */
	rail: boolean
	/** The legend is a side panel, so the plot and legend lay out in a row once the container has room. */
	aside: boolean
	/** The frame fills its container height, so the figure grows to hold it. */
	containerFill: boolean
	/** The frame reserves its height from its width, and a parent can cap it. */
	capped: boolean
	/** The whole-chart `width / height`, carried as CSS `aspect-ratio`; unset reserves none. */
	aspect?: number
	/** The drawing height in px, which a `beside` body that does not stretch takes. */
	height: number
}

/**
 * The classes of the body of a figure with a side legend: a column that turns
 * into a row from `@sm`. A `beside` row centers the plot and the panel as one
 * group. From `@sm`, a `sized` body is a size container (`chart-body`), so
 * the server paint of the panel reads its height (`columnRangeRules`). A size
 * container takes no height from its content, so a body that does not stretch
 * takes the height of its plot ({@link bodyStyle}).
 *
 * @internal
 */
function asideBodyClass(
	placement: ChartLegendPlacement,
	beside: boolean,
	sized: boolean,
	rail: boolean,
	stretch: boolean,
): string {
	return cn(
		'flex min-h-0 flex-1 flex-col',
		// A rail keeps the wider gap beside the plot. Stacked under it, the rail
		// takes the figure's own gap, as a bottom bar does.
		rail ? 'gap-3 @sm:gap-4' : 'gap-2',
		stretch ? '@sm:items-stretch' : '@sm:items-center',
		beside && '@sm:justify-center',
		sized && '@sm:[container:chart-body/size]',
		sized && !stretch && '@sm:h-(--chart-body-height) @sm:flex-none',
		legendBandRow(placement),
	)
}

/**
 * The style that gives a `sized` body that does not stretch the `height` of its
 * plot ({@link asideBodyClass}).
 *
 * @internal
 */
function bodyStyle(sized: boolean, stretch: boolean, height: number): CSSProperties | undefined {
	return sized && !stretch ? ({ '--chart-body-height': `${height}px` } as CSSProperties) : undefined
}

/**
 * The style that gives a figure its `aspect` ratio. A `beside` figure holds the
 * ratio only from `@sm`, so a custom property carries it to the class of that
 * query. Below `@sm`, the panel goes under the plot, and the figure takes the
 * height of the two.
 *
 * @internal
 */
function figureStyle(aspect: number | undefined, beside: boolean): CSSProperties | undefined {
	if (aspect === undefined) return undefined

	return beside ? ({ '--chart-aspect': aspect } as CSSProperties) : { aspectRatio: aspect }
}

/**
 * The legend and plot laid out together under the whole-chart aspect-ratio. The
 * plot fills what the legend's natural size leaves, so the ratio describes the
 * chart rather than the plot alone. It holds as a preference a definite-height
 * parent can clamp (the box-law), rather than a height the drawing forces. A
 * root that its caller sizes taller lets the figure grow past it. A
 * side legend lays the two out in a row once the container has room (`@sm`).
 * The panel is under the chart below that, so a left panel reverses the row
 * instead of moving in the DOM. Else they stack, with the legend banding
 * above or below.
 *
 * @internal
 */
function ChartFigure({
	plot,
	header,
	labelledBy,
	legend,
	legendPlacement,
	beside,
	rail,
	aside,
	containerFill,
	capped,
	aspect,
	height,
}: ChartFigureProps) {
	// A height-measured or capped frame stretches the side legend and plot to one
	// height. The plot then fills its column, or its box centers in the column and
	// shrinks under a cap. A fixed frame centers them, the plot keeping its own
	// height beside the legend.
	const stretch = capped || containerFill

	// Only a side panel makes a group with the plot. A top or a bottom legend
	// keeps the ratio on the figure at each width.
	const group = aside && beside

	// The body of a group is a size container where its height does not come
	// from the plot: the figure holds a ratio or fills its container, or the
	// plot has a fixed height that the body takes. A plot that reserves its
	// height from its own width, as a pie with callouts does, sets the height
	// of the body, so the frame does not make that body a size container. The
	// rules of its side panel do, where they can give the height of the fit.
	const sized = group && (aspect !== undefined || containerFill || !stretch)

	// The plot-and-legend arrangement, filling the height the header leaves. A side
	// rail bands beside the plot in a row once the container has room (`@sm`, the
	// rail's engage width): below that it stacks under the plot at full width, and
	// a left rail reverses the row rather than moving in the DOM. A stacked legend
	// bands above or below in the figure's own column, so the wrapper takes no box
	// (`contents`). Either way the `flex-1` plot draws into the figure's remainder,
	// so the ratio describes the whole figure. The wrapper and the plot's slot in
	// it are the same in both layouts, so a legend that moves between a side and a
	// band keeps the plot mounted, and a plot that holds focus keeps it.
	const body = (
		<div
			data-slot="chart-body"
			// The box that the plot shares with a side legend. The tier reads its
			// width to strip the plot to a sparkline, because the spark tier drops
			// the legend, and the width of the plot would then grow past the line.
			{...(aside && { 'data-plot-shared-container': '' })}
			className={aside ? asideBodyClass(legendPlacement, beside, sized, rail, stretch) : 'contents'}
			style={bodyStyle(sized, stretch, height)}
		>
			{legendPlacement === 'top' && legend}

			{plot}

			{(aside || legendPlacement === 'bottom') && legend}
		</div>
	)

	return (
		// A figure, so the visible title, the plot, and the legend are one unit that
		// the title names.
		<figure
			data-slot="chart-figure"
			aria-labelledby={labelledBy}
			// The free-form fill frame's own box: its height is the tile's, unmoved by
			// the header and legend the tier mounts or drops inside it, so `usePlotFrame`
			// reads the tier's spark height off this rather than the plot's chrome-shrunk
			// remainder, which the tier would otherwise perturb into an oscillation.
			// An aspect-fill figure is the frame's own box too: its height is the ratio
			// of its width, less under a cap, or more in a root that grows. The chrome
			// inside it does not move it. A `beside` figure holds the ratio only from
			// `@sm`. Below that, the legend under the plot makes it taller.
			{...((containerFill || aspect !== undefined) && { 'data-plot-fill-container': '' })}
			// The ratio rides `aspect-ratio` as a preference, not a demand: `max-h-full`
			// lets a definite-height parent clamp the figure below what the ratio would
			// ask for, and the `flex-1` plot then measures the clamped height and draws
			// to fit (the box is law). The header bands above at its own height, so the
			// plot fills what the ratio leaves under it. An auto-height parent ignores
			// `max-h-full`, so the ratio governs as normal; `min-h-0` lets the clamp
			// actually shrink it. The ratio is also the flex basis (`grow`). A caller
			// can size the root taller than the ratio, such as with `flex-1` in a
			// column of definite height. The figure then grows into that room. A root
			// of auto height has no free room, so the figure keeps the ratio.
			className={cn(
				'flex min-h-0 flex-col gap-3',
				aspect !== undefined && 'max-h-full grow',
				aspect !== undefined && group && '@sm:aspect-(--chart-aspect)',
				containerFill && 'h-full flex-1',
			)}
			style={figureStyle(aspect, group)}
		>
			{header}

			{body}
		</figure>
	)
}
