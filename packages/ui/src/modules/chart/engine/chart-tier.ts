/**
 * Pure tier resolution for the chart frame: the per-element anatomy budget a
 * chart draws at a given plot-box size. Kept React-free beside `chart-layout.ts`
 * so the breakpoint math is unit-testable in isolation, the same posture as the
 * scale, frame-layout, and geometry cores.
 *
 * A chart resolves its anatomy from the box it is handed, never the viewport.
 * Each element binds to the dimension that pays for it. The value gutter and
 * the number format bind to width. The band row of a vertical chart binds to
 * height. The tick count of a vertical value axis binds to the length of the
 * axis, less the band row and the top pad ({@link valueTickTarget}). The
 * horizontal value axis, the scatter x axis, and the time axis read the height
 * target of the policy. The elements yield in a fixed order as the box
 * shrinks. One chart therefore stays legible from a wide tile down to a
 * sparkline, rather than rendering a squeezed copy of itself.
 * The marks, the tooltip, the keyboard layer, and the visually-hidden data table
 * are never on the ladder; only the chrome around them is.
 */

import { TICK_TARGET } from './chart-constants'
import type { ChartOrientation } from './chart-orientation'

/**
 * A chart's resolved anatomy tier, narrowest to widest:
 *
 * - `spark` is pure marks, a sparkline with the chrome stripped.
 * - `compact` is a narrow or a short box.
 * - `standard` and `expanded` carry the full frame, and split at a width.
 *
 * Two tiers set anatomy. `spark` strips the chrome, and `compact` labels one
 * axis only ({@link ChartPolicy.axisLabels}). Apart from that, each part of the
 * chrome binds to the dimension that pays for it, not to the tier. A narrow box
 * takes the compact number format. A short, wide box is also `compact`, but it
 * keeps the full number format. The tier is also a readable summary, and a
 * label that a dashboard tile can style through `data-tier`.
 */
export type ChartTier = 'spark' | 'compact' | 'standard' | 'expanded'

/**
 * How the band axis presents: every fitting label {@link ChartBandAxisMode
 * thinned} to every nth, or nothing.
 * @internal
 */
export type ChartBandAxisMode = 'thinned' | 'off'

/**
 * Which axes have room for their tick labels: `'both'`, or one axis only in a
 * `'narrow'` box or in a `'short'` box. A box that is both narrow and short
 * reads the side that is further under its compact line.
 * @internal
 */
export type ChartAxisLabels = 'both' | 'narrow' | 'short'

/**
 * The per-element anatomy a chart draws at its resolved {@link ChartTier}. Each
 * field answers one drawing decision the frame and layout read. A chart composes
 * them with the caller's own intent, where an explicit `axes={false}` still wins
 * over a live gutter. The policy therefore stays a pure function of the box.
 *
 * @internal
 */
export type ChartPolicy = {
	/** The resolved tier: the readable summary, and the `data-tier` styling hook. */
	tier: ChartTier
	/**
	 * The plot height, in px, that the decisions of the policy read. For a
	 * figure that carries a ratio and stacks its chrome, it is the height that
	 * the ratio gives the width less the chrome, or less where a parent caps the
	 * figure. For each other frame, such as a plot beside a `beside` panel, it is
	 * the measured plot height. A vertical value axis reads its ticks from no
	 * more than it ({@link tickHeight}).
	 */
	height: number
	/** Whether the band axis thins its labels or stands down. */
	bandAxis: ChartBandAxisMode
	/**
	 * How many ticks a horizontal value axis or a time axis aims for, driven by
	 * height (about one per {@link TICK_SPACING} px). The fixed `TICK_TARGET`
	 * caps it, so space can only take ticks away, never add past the cap. `0` at
	 * spark, where the axis is off. A vertical value axis aims for the gap on its
	 * own length instead ({@link valueTickTarget}).
	 */
	tickTarget: number
	/**
	 * Format the value-axis tick labels compactly (`48.2k`, `1.3M`) so the gutter
	 * stays cheap in a narrow box. The readout (tooltip and hidden table) keeps
	 * full precision regardless; only the tick labels compact.
	 */
	compactFormat: boolean
	/** Whether the value-axis titles have room to draw. */
	axisTitles: boolean
	/**
	 * Which axes have room for their tick labels. A `compact` box has room for
	 * one axis, and the chart picks it ({@link labelAxis}). The other axis
	 * gives its gutter or its band row to the plot. The gridlines stay.
	 */
	axisLabels: ChartAxisLabels
	/** Whether the hairline gridlines draw. */
	grid: boolean
	/**
	 * How many rows a stacked (top / bottom) legend band can take before the rest
	 * collapse into a `+N` overflow chip:
	 *
	 * - Two where the frame is tall and wide.
	 * - One in a narrow or short frame.
	 * - None at spark, where the legend is gone with the chrome.
	 *
	 * The cap bounds what the band takes from the aspect box, so the plot can never
	 * be crushed below its floor. A side rail pages or fits its height instead,
	 * and ignores this.
	 */
	legendRows: 0 | 1 | 2
}

/** Width below which a chart is a bare sparkline: the marks alone. @internal */
export const SPARK_WIDTH = 160

/** Height below which a chart is a bare sparkline: the marks alone. @internal */
export const SPARK_HEIGHT = 96

/** Width below which the frame runs compact: compact tick numbers, and labels on one axis only. @internal */
export const COMPACT_WIDTH = 384

/** Height below which the tier reads `compact`: labels on one axis only. @internal */
export const COMPACT_HEIGHT = 176

/** Width at or above which the frame reads `expanded`: a styling label, not an anatomy change. @internal */
export const EXPANDED_WIDTH = 672

/** Height below which the band-axis row is dropped, returning its band to the plot. @internal */
export const BAND_ROW_HEIGHT = 128

/** Width the value-axis titles need before they draw. @internal */
export const AXIS_TITLE_WIDTH = 512

/** Height the value-axis titles need before they draw. @internal */
export const AXIS_TITLE_HEIGHT = 224

/** Height a stacked legend needs before it can take a second row rather than one. @internal */
export const TWO_ROW_LEGEND_HEIGHT = 224

/** Plot height one tick of a horizontal value axis or a time axis is given, so a taller plot targets more ticks (`TICK_TARGET` still caps it). @internal */
export const TICK_SPACING = 44

/** Fewest value ticks a live axis targets, so a short-but-drawn axis still reads two. @internal */
export const MIN_TICK_TARGET = 2

/**
 * The least distance, in px, between two value ticks on a vertical value axis.
 * It holds a tick label and the space under it, so the labels do not crowd.
 *
 * @internal
 */
export const MIN_TICK_GAP = 24

/**
 * The tick target of a vertical value axis: the most ticks that keep
 * {@link MIN_TICK_GAP} between them along the `length` of the axis, from
 * {@link MIN_TICK_TARGET} to `TICK_TARGET`. The axis reads the length that its
 * ticks span, not the height of the frame. The band row and the top pad thus
 * do not count. A band row that drops gives its length to the plot and not to
 * the ticks, so the target changes in one direction as the box shrinks.
 *
 * A domain that does not start at zero rounds each bound out to a step, so it
 * can hold one interval more than the target. `gap` gives the least gap of the
 * ticks that a target draws, and the target drops until that gap holds or the
 * target is {@link MIN_TICK_TARGET}.
 *
 * @param tickTarget - The tick target of the policy. At `0` (spark) the axis
 * has no ticks, and the result is `0`.
 * @param gap - The least distance, in px, between two ticks at a target.
 * @internal
 */
export function valueTickTarget(
	length: number,
	tickTarget: number,
	gap: (target: number) => number,
): number {
	if (tickTarget <= 0) return 0

	let target = Math.max(MIN_TICK_TARGET, Math.min(Math.floor(length / MIN_TICK_GAP), TICK_TARGET))

	while (target > MIN_TICK_TARGET && gap(target) < MIN_TICK_GAP) target--

	return target
}

/**
 * The height, in px, of the box that the ticks of a vertical value axis read:
 * the drawn `height`, but no more than the height of the policy. A parent can
 * grow a box past the height that its sizing gives the width, such as a
 * `flex-1` chart in a taller column. That box keeps the ticks of the height of
 * its policy, as it keeps each other decision of the policy. The server knows
 * that height and not the grown one, so the prepaint and the measured drawing
 * take the same ticks. A box that a parent caps reads the capped height, so
 * its ticks keep {@link MIN_TICK_GAP}.
 *
 * @internal
 */
export function tickHeight(height: number, policy: Pick<ChartPolicy, 'height'>): number {
	return Math.min(height, policy.height)
}

/**
 * Height, in px, of one clipped header line: a title or a subtitle. The header
 * never wraps (each line truncates to one line), so its height is a fixed
 * multiple of this. A two-line header adds {@link CHART_HEADER_LINE_GAP} between
 * the pair. It is the `leading-6` line box that each header line sets on itself.
 * The inherited font size and the density scope do not change it, so the
 * {@link chartChromeReserve} budget matches the box that the figure lays out.
 * `chart-chrome-reserve.test.tsx` measures it in the browser.
 * @internal
 */
export const CHART_HEADER_LINE_HEIGHT = 24

/** Gap, in px, between the title and subtitle lines of a two-line header: the header's `gap-0.5`. @internal */
export const CHART_HEADER_LINE_GAP = 2

/**
 * Height, in px, of one stacked legend row: the height of a legend switch, a
 * `size="sm"` Button. The explicit size makes the switch its own density scope,
 * so the row keeps this height at every density.
 * @internal
 */
export const CHART_LEGEND_ROW_HEIGHT = 32

/**
 * Gap, in px, between the figure's stacked flex children (the header, the plot,
 * and a stacked legend band), with one gap between each adjacent pair.
 * @internal
 */
export const CHART_FIGURE_GAP = 12

/** The tier a non-spark box reads, widest to narrowest. @internal */
function getTier(width: number, height: number): Exclude<ChartTier, 'spark'> {
	if (width < COMPACT_WIDTH || height < COMPACT_HEIGHT) return 'compact'

	return width < EXPANDED_WIDTH ? 'standard' : 'expanded'
}

/**
 * Which axes of a non-spark box have room for their tick labels: both above
 * the compact lines, else one. The side that is further under its compact line
 * is the side that is short of room.
 *
 * @internal
 */
function getAxisLabels(width: number, height: number): ChartAxisLabels {
	if (width >= COMPACT_WIDTH && height >= COMPACT_HEIGHT) return 'both'

	return width / COMPACT_WIDTH <= height / COMPACT_HEIGHT ? 'narrow' : 'short'
}

/**
 * The axis that keeps its tick labels where a box has room for one axis only,
 * or `undefined` where both axes label. The chart gives the axis that it
 * prefers (`priority`). A band axis that the box already drops
 * (`bandAxis: 'off'`) cannot keep its labels, so the value axis keeps them in
 * its place, and the chart always keeps the labels of one axis.
 *
 * @param priority - The axis that the chart prefers: the `priority` of its
 * `axes`, else the default of the chart.
 * @internal
 */
export function labelAxis(
	policy: Pick<ChartPolicy, 'axisLabels' | 'bandAxis'>,
	priority: 'x' | 'y',
): 'x' | 'y' | undefined {
	if (policy.axisLabels === 'both') return undefined

	return priority === 'x' && policy.bandAxis === 'off' ? 'y' : priority
}

/**
 * How the band axis presents in a non-spark box:
 *
 * - Dropped in a short vertical frame, where its row costs height. A
 *   horizontal chart puts its band labels in a column that the width pays
 *   for, so a short frame keeps them.
 * - Thinned otherwise. The thinning keeps each label that has room, at every
 *   width.
 *
 * @internal
 */
function getBandAxis(height: number, orientation: ChartOrientation): ChartBandAxisMode {
	return orientation === 'vertical' && height < BAND_ROW_HEIGHT ? 'off' : 'thinned'
}

/**
 * Whether a plot box is small enough to strip to a bare sparkline: under the
 * spark width or the spark height. This is the spark threshold on its own. A
 * module that sizes its own frame before the policy resolves therefore reads the
 * same line the tier does, rather than duplicating it. The pie is one, weighing
 * whether a callout band would starve the plot to this floor.
 *
 * @internal
 */
export function isSparkBox(width: number, height: number): boolean {
	return width < SPARK_WIDTH || height < SPARK_HEIGHT
}

/**
 * Whether a frame strips to a bare sparkline. A fill frame reads the width
 * alone, and every other frame reads {@link isSparkBox}. A box with no width
 * yet reads only a height that it knows before the measure, which only a fixed
 * `height` gives.
 *
 * @internal
 */
function sparkFrame(width: number, height: number, fill: boolean): boolean {
	if (width <= 0) return !fill && height > 0 && height < SPARK_HEIGHT

	return fill ? width < SPARK_WIDTH : isSparkBox(width, height)
}

/**
 * Resolves the anatomy {@link ChartPolicy} for a plot box of `width` × `height`,
 * capping the height-driven tick target at {@link TICK_TARGET}. Pure
 * and space-only. It reads the box the frame measured and never the viewport,
 * and it never consults the caller's `axes` / `grid` intent. A chart composes
 * those at the layout boundary. A policy is therefore deterministic in its box
 * alone, and testable without a render.
 *
 * @param width - The plot box's width in px: pays for the value gutter, the
 * number format, and the band-label density.
 * @param height - The plot box's height in px: pays for the tick count and the
 * band-axis row.
 * @param fill - The frame fills its container (`aspectRatio={false}`), so the
 * measured `height` is the remainder the chart's own chrome leaves: a value
 * every chrome decision perturbs. Spark dropping the header and legend (or the
 * legend taking another row) moves the very remainder that decided it. That is a
 * feedback loop with no fixed point, which a resize drives to React's update
 * depth. No container measurement escapes it, since an indefinite-height parent
 * collapses any ancestor box to that same content. So under `fill` the
 * chrome-affecting decisions (spark and the legend-row cap) resolve from the
 * width alone, which no chrome can move. The plot-internal anatomy (tick target,
 * band row, titles, the tier label) still reads the measured height it cannot
 * feed back into. A very short fill box draws a cramped-but-stable frame
 * rather than a sparkline; a caller wanting spark-by-height passes a `height`
 * or ratio instead.
 * @param orientation - The direction of the bars, which decides the dimension
 * that pays for the band axis.
 * @param natural - The height that the ratio or the fit gives the width, before
 * a parent of definite height caps the box. The chrome-affecting decisions
 * (spark and the legend-row cap) read it, because the capped `height` is the
 * remainder that the chrome leaves in the cap. The plot-internal anatomy reads
 * the capped `height`, which the drawing fills. A cap thus changes the drawing,
 * not the chrome. The default is `height`, for a box with no cap.
 * @remarks A `width` of `0` is a box that has no measurement yet: the server
 * render, and the client render before the first measure. It is spark only
 * when a height known before the measure (a fixed `height`) is under the spark
 * height. Else it resolves the full anatomy at the narrowest framed tier. The
 * frame then paints the chrome of each side of the spark width, and gives a
 * stacked legend the rows of each side of the width of a second row
 * ({@link findStepWidth}). A container query shows the side that applies.
 * The plot box keeps its reserved size and stays empty until it has a width.
 * Then the axes and the marks draw, and the marks of an `animate` chart play
 * their reveal.
 * @internal
 */
export function chartPolicy(
	width: number,
	height: number,
	fill = false,
	orientation: ChartOrientation = 'vertical',
	natural = height,
): ChartPolicy {
	if (sparkFrame(width, natural, fill)) {
		return {
			tier: 'spark',
			height,
			bandAxis: 'off',
			tickTarget: 0,
			compactFormat: true,
			axisTitles: false,
			// No axis draws at spark, so no axis gives way.
			axisLabels: 'both',
			grid: false,
			legendRows: 0,
		}
	}

	return {
		tier: getTier(width, height),
		height,
		bandAxis: getBandAxis(height, orientation),
		tickTarget: Math.max(MIN_TICK_TARGET, Math.min(Math.floor(height / TICK_SPACING), TICK_TARGET)),
		compactFormat: width < COMPACT_WIDTH,
		axisTitles: width >= AXIS_TITLE_WIDTH && height >= AXIS_TITLE_HEIGHT,
		axisLabels: getAxisLabels(width, height),
		grid: true,
		// A stacked band takes two rows only where it has both the width to pack them
		// and the height to spend on them; a narrow or short frame holds one row and
		// chips the rest. A fill frame grants by width alone: its measured height
		// already contains the rows it would be granting, so a height check flips
		// forever in the band a second row spans.
		legendRows: width < COMPACT_WIDTH || (!fill && natural < TWO_ROW_LEGEND_HEIGHT) ? 1 : 2,
	}
}

/**
 * The widest frame, in px, that {@link findStepWidth} reads. A frame that is
 * below the step at this width is below it at each width.
 *
 * @internal
 */
const STEP_SEARCH_LIMIT = 8192

/**
 * Finds the least whole width, in px, at which a frame is not `below` a step
 * of its anatomy. The server cannot measure the width, so it paints each side
 * of such a step, and a container query on the width of the chart shows the
 * side that applies. The steps are:
 *
 * - The spark width: the frame is spark below it, as below {@link SPARK_WIDTH}
 *   for the width alone.
 * - The width of a second legend row: a stacked legend takes one row below it
 *   ({@link ChartPolicy.legendRows}).
 *
 * `below` reads the same {@link chartPolicy} that the measured frame reads, so
 * the query and the measure have one rule. The search assumes that a wider
 * frame is never below the step where a narrower one is not. Each sizing gives
 * a height that does not fall as the width grows, so this holds for each step.
 *
 * @param below - Whether a frame of a whole width, in px, is below the step.
 * @returns The width of the step, or `undefined` when the frame is below the
 * step at each width.
 * @internal
 */
export function findStepWidth(below: (width: number) => boolean): number | undefined {
	if (below(STEP_SEARCH_LIMIT)) return undefined

	// `low` is below the step and `high` is not: the answer is in `(low, high]`.
	let low = 0

	let high = STEP_SEARCH_LIMIT

	while (high - low > 1) {
		const middle = Math.floor((low + high) / 2)

		if (below(middle)) low = middle
		else high = middle
	}

	return high
}

/**
 * The aspect-box chrome a chart draws around its plot, for the
 * {@link chartChromeReserve} budget. It is the header lines above the plot, and
 * whether a stacked legend bands below it. It is read from the chart's props,
 * never the tier. The budget therefore stays a pure function of the props, and
 * cannot feed the tier it helps resolve back into itself.
 *
 * @internal
 */
export type ChartChrome = {
	/** Header lines above the plot: `0` (none), `1` (a title or subtitle alone), or `2` (both). */
	headerLines: 0 | 1 | 2
	/** A stacked (top / bottom) legend bands inside the aspect box below the plot. */
	legend: boolean
}

/** The header lines a `title` and `subtitle` draw above the plot: 0, 1, or 2. @internal */
export function headerLineCount(title?: string, subtitle?: string): 0 | 1 | 2 {
	return ((title ? 1 : 0) + (subtitle ? 1 : 0)) as 0 | 1 | 2
}

/**
 * The height an aspect-fill figure's chrome takes from the box its ratio sets:
 * the header, a stacked legend, and the {@link CHART_FIGURE_GAP} gaps flanking
 * the plot. Subtracted from the figure's `width / ratio`, it recovers the plot's
 * own height without measuring a plot the tier's spark decision would resize. A
 * single legend row is budgeted: a second row only appears past the compact
 * width, where the extra height can't flip the tier. Computed, never measured
 * (the same posture as the tick-gutter estimate), so nothing the tier decides
 * feeds back into it.
 *
 * @internal
 */
export function chartChromeReserve({ headerLines, legend }: ChartChrome): number {
	const header =
		headerLines > 0
			? headerLines * CHART_HEADER_LINE_HEIGHT + (headerLines - 1) * CHART_HEADER_LINE_GAP
			: 0

	const legendBand = legend ? CHART_LEGEND_ROW_HEIGHT : 0

	// The plot always sits in the figure; the header and legend each add a flex
	// child, so one gap joins each to the plot.
	const gaps = ((headerLines > 0 ? 1 : 0) + (legend ? 1 : 0)) * CHART_FIGURE_GAP

	return header + legendBand + gaps
}

/**
 * The plot height the {@link chartPolicy} tier resolves against. A stacked
 * aspect-fill figure shares its ratio box with the header and legend. The plot's
 * *measured* remainder therefore shrinks while the tier keeps that chrome, and
 * jumps when spark drops it. Feeding that remainder back into the tier
 * oscillates with no fixed point.
 *
 * Under that mode the height is derived from the figure's own `width / ratio`
 * less the {@link chartChromeReserve chrome reserve}. No tier decision perturbs
 * that value, and the drawing still fills the measured remainder.
 *
 * Every other frame mode's measured height passes through untouched. A fixed or
 * side-legend frame's is already tier-independent. A free-form `fill` frame's is
 * the same shared-box remainder, with no ratio to derive a safe height from. It
 * is defused inside {@link chartPolicy} instead, whose `fill` flag resolves the
 * chrome-affecting decisions from the width alone.
 *
 * @param measuredHeight - The plot's measured drawing height, still the drawing's.
 * @param width - The measured plot (and figure) width.
 * @param figureAspect - The `width / height` the figure carries: set only for the
 * stacked aspect-fill frame, `undefined` otherwise, which passes the measured
 * height straight through.
 * @param chrome - The header and stacked legend the figure lays out around the plot.
 * @param figureHeight - The measured height of the figure, or `0` before it is
 * measured. A parent of definite height can cap the figure under its
 * `width / ratio`, and the plot then takes the capped box less the chrome. The
 * figure carries the ratio, so its height does not move with the chrome.
 * @internal
 */
export function policyPlotHeight(
	measuredHeight: number,
	width: number,
	figureAspect: number | undefined,
	chrome: ChartChrome,
	figureHeight = 0,
): number {
	if (!figureAspect || width <= 0) return measuredHeight

	const box = width / figureAspect

	const capped = figureHeight > 0 && figureHeight < box - 1 ? figureHeight : box

	return Math.max(0, capped - chartChromeReserve(chrome))
}
