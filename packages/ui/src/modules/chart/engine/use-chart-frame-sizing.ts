'use client'

import type { ResolvedLegend } from '../../../plot/legend/schema'
import { legendAside, legendBands } from '../../../plot/legend/schema'
import type { FrameReserve, FrameSizing, PlotFrameRef } from '../../../plot/use-plot-frame'
import { resolveFrameSizing, usePlotFrame } from '../../../plot/use-plot-frame'
import { chartFrameLayout } from './chart-frame/sizing'
import type { ChartChrome, ChartPolicy, ChartTier } from './chart-tier'
import {
	CHART_LEGEND_ROW_HEIGHT,
	chartChromeReserve,
	chartPolicy,
	findStepWidth,
	headerLineCount,
	ladderFloor,
	policyPlotHeight,
} from './chart-tier'

/** The inputs of {@link useChartFrameSizing}. @internal */
type ChartFrameSizingInput = {
	/** An explicit drawing width, or `undefined` to measure the container. */
	width: number | undefined
	/**
	 * The plot-only sizing, resolved from the props ({@link chartFrameSizing}). The
	 * hook moves a live ratio to the figure ({@link chartFrameLayout}).
	 */
	sizing: FrameSizing
	/** The resolved `legend` prop. */
	legend: ResolvedLegend['value']
	/** How many entries the legend lists, which decides whether it shows by default. */
	entries: number
	/**
	 * A legend entry is switched off. It holds the default legend open, as
	 * `legendVisible` states.
	 */
	switchedOff: boolean
	/** The `title` prop, which the header draws above the plot. */
	title?: string
	/** The `subtitle` prop, which the header draws above the plot. */
	subtitle?: string
	/**
	 * A side legend and the plot are one group, as the legend and the pie are.
	 * The figure then carries a live ratio from `@sm` ({@link chartFrameLayout}).
	 */
	beside?: boolean
}

/**
 * The box that `ChartFrame` lays out: the sizes of the plot and the figure,
 * and the tier that the frame publishes. A chart passes it whole as the `frame`
 * prop.
 *
 * @internal
 */
export type ChartFrameBox = {
	/** The drawing width in px; `0` renders the frame shell without the SVG. */
	width: number
	/** The explicit `width` prop, which fixes the wrapper instead of filling the container. */
	fixedWidth?: number
	/** The drawing height in px; `0` until the width is measured. */
	height: number
	/**
	 * How the plot box reserves its height from its own width through CSS, or
	 * `null` to use the pixel `height`. CSS reservation keeps the height stable
	 * before the width is measured and across animation replays.
	 */
	reserve: FrameReserve | null
	/**
	 * The plot takes the height its region already holds rather than reserving
	 * one: a `flex-1` child grown into the space the legend leaves. Set for the
	 * height-measured frames: a ratio shared with the legend (paired with {@link
	 * ChartFrameBox.aspect}), and the free-form container-filling frame
	 * (`aspectRatio={false}`). A definite-height parent then no longer collapses
	 * the plot to nothing.
	 */
	fill: boolean
	/**
	 * The `width / height` the figure wrapper carries as CSS `aspect-ratio`. The
	 * whole chart (plot and legend together) therefore holds the ratio as a
	 * preference a definite-height parent can clamp. The plot fills what the
	 * legend's natural size leaves. Unset, no wrapper ratio: the plot box reserves its own
	 * (a side legend banding beside it) or the frame is fixed / free-form.
	 */
	aspect?: number
	/**
	 * The resolved anatomy tier, published on the root as `data-tier` so a
	 * dashboard tile can co-style its own chrome with the chart's resolution.
	 * The frame also owns the tier's spark posture. At `'spark'` it stands the
	 * tooltip and keyboard down, veils the header, and renders the drawing
	 * pointer-inert. It republishes the tier through `ChartTierContext`, so the
	 * interactive layers inside stand themselves down. A sparkline is read-only
	 * without any per-chart gating. Omitted, no attribute renders and the frame
	 * treats the chart as framed (`'standard'`).
	 */
	tier?: ChartTier
	/**
	 * The width of the chart, in px, below which it is spark, while the frame
	 * has no width. The server cannot measure the width, so the frame then
	 * paints the chrome of both sides of this width, and a container query
	 * shows the side that applies. Omitted, a frame with no width paints the
	 * chrome of `tier`.
	 */
	sparkWidth?: number
	/**
	 * The width of the chart, in px, from which a stacked legend takes two rows,
	 * while the frame has no width ({@link ChartPolicy.legendRows}). Until its
	 * first fit, the legend clips to the rows that a container query gives from
	 * this width. Omitted, the legend clips to its `maxRows` cap.
	 */
	legendWidth?: number
}

/** What {@link useChartFrameSizing} returns. @internal */
type ChartFrameSize = {
	/** Attach to the plot box, so that the hook measures it. */
	ref: PlotFrameRef
	/** The box that the chart passes to `ChartFrame`. */
	frame: ChartFrameBox
	/**
	 * The tier of the box at the floor of the width on the ladder, and the
	 * budgets that the tier sets.
	 */
	policy: ChartPolicy
	/** The legend is a side panel, so it bands beside the plot. */
	aside: boolean
	/**
	 * Gives the box at each width, while the box has no width yet
	 * ({@link FrameAt}), from the rows of the stacked legend. It is `null` once
	 * the box is measured, and for a `fill` frame, whose height does not follow
	 * its width.
	 */
	frameAt: ((legendRows: LegendRowsAt) => FrameAt) | null
}

/**
 * The drawing box that a frame takes at a whole `width` before the measure:
 * the height that its sizing gives the width, and the policy of that box. It
 * reads the rule that the measured frame reads, so a drawing laid out at a
 * width is the drawing that the measure gives.
 *
 * @internal
 */
export type FrameAt = (width: number) => { height: number; policy: ChartPolicy }

/**
 * The rows that a stacked legend takes in a chart of a `width`, up to a `cap`
 * of rows (`stackedLegendRows`).
 *
 * @internal
 */
export type LegendRowsAt = (width: number, cap: number) => number

/** The rows of a frame that gives no legend: the one row that {@link chartChromeReserve} keeps. @internal */
const ONE_ROW: LegendRowsAt = () => 1

/** The sizing of a frame that {@link isSparkAt} reads. @internal */
type SparkSizing = {
	sizing: FrameSizing
	aspect: number | undefined
	chrome: ChartChrome
}

/**
 * Whether a frame is spark at a whole `width`, with the height that its sizing
 * gives that width. It reads the policy that the measured frame reads, so
 * {@link findStepWidth} gives the step that the measure takes.
 *
 * @internal
 */
function isSparkAt(frame: SparkSizing, width: number): boolean {
	return boxAt(frame, width).policy.tier === 'spark'
}

/**
 * Whether a stacked legend takes less than two rows in a frame of a whole
 * `width`, as {@link isSparkAt} reads the spark tier.
 *
 * @internal
 */
function isOneLegendRowAt(frame: SparkSizing, width: number): boolean {
	return boxAt(frame, width).policy.legendRows < 2
}

/**
 * The box of a frame at a whole `width`, before the measure ({@link FrameAt}).
 * It is the box that the measure gives that width: the figure of the ratio,
 * less the header and the rows of the stacked legend. The policy comes from
 * {@link framePolicy}, as the policy of the measured box does, so the two take
 * the same decisions. The spark tier draws no chrome, so its plot takes the
 * whole figure. The tier and the row cap of the legend do not read the rows, so
 * a frame with no `legendRows` gives them too.
 *
 * @internal
 */
function boxAt(
	{ sizing, aspect, chrome }: SparkSizing,
	width: number,
	legendRows: LegendRowsAt = ONE_ROW,
) {
	const { natural } = resolveFrameSizing(sizing, width, 0)

	const figure = aspect === undefined ? 0 : width / aspect

	const policyAt = (height: number) =>
		framePolicy({
			sizing,
			aspect,
			chrome,
			beside: false,
			box: { width, height, natural, containerWidth: width, containerHeight: figure },
			fixedWidth: undefined,
		})

	const plot = policyPlotHeight(natural, width, aspect, chrome)

	const { tier, legendRows: cap } = policyAt(plot)

	if (tier === 'spark') {
		const height = policyPlotHeight(natural, width, aspect, { headerLines: 0, legend: false })

		return { height, policy: policyAt(height) }
	}

	// The reserve of the chrome holds one row of the legend. Only a figure that
	// carries the ratio gives the height of more rows from the plot.
	const rows = chrome.legend && aspect !== undefined ? legendRows(width, cap) : 1

	const height = Math.max(0, plot - (rows - 1) * CHART_LEGEND_ROW_HEIGHT)

	return { height, policy: policyAt(height) }
}

/**
 * The width that the decisions of a frame read: the floor of `width` on the
 * ladder ({@link ladderFloor}). A frame of a fixed width does not resize, so
 * its decisions read its own width.
 *
 * @internal
 */
function frameFloor(width: number, fixedWidth: number | undefined): number {
	return fixedWidth === undefined ? ladderFloor(width) : width
}

/**
 * The box that the decisions of a frame read: the width of {@link frameFloor},
 * and the share of `height` that the sizing gives it ({@link floorShare}). The
 * label fits of a chart read this box. Thus a label changes only at a step of
 * the ladder.
 *
 * @internal
 */
export function ladderBox(
	sizing: FrameSizing,
	width: number,
	height: number,
	fixedWidth?: number,
): { width: number; height: number } {
	const floor = frameFloor(width, fixedWidth)

	const share = floorShare(sizing, width, floor)

	// A cap does not follow the width, so the floor box keeps a cap that is
	// under the height that the sizing gives the floor.
	const natural = resolveFrameSizing(sizing, width, 0).natural

	return { width: floor, height: natural > 0 ? Math.min(height, natural * share) : height * share }
}

/**
 * The share of its height that a box keeps at the `floor` of its `width`. It
 * is the height that the sizing gives the floor over the height that it gives
 * the width. A height that does not follow the width, such as a fixed height
 * or a fill, keeps its height.
 *
 * @internal
 */
function floorShare(sizing: FrameSizing, width: number, floor: number): number {
	if (floor >= width) return 1

	const at = resolveFrameSizing(sizing, width, 0).natural

	const atFloor = resolveFrameSizing(sizing, floor, 0).natural

	return at > 0 && atFloor > 0 ? atFloor / at : 1
}

/**
 * The height of the plot in the measured box of its figure, less the chrome:
 * the `natural` height of a plot beside a `beside` panel. It is the measured
 * plot `height` until the figure is measured.
 *
 * @internal
 */
function figurePlotHeight(height: number, figureHeight: number, chrome: ChartChrome): number {
	return figureHeight > 0 ? Math.max(0, figureHeight - chartChromeReserve(chrome)) : height
}

/** What {@link framePolicy} reads. @internal */
type FramePolicyInput = SparkSizing & {
	/** A `beside` panel bands beside the plot in a figure that carries the ratio. */
	beside: boolean
	/** The measured box ({@link usePlotFrame}), or the box of {@link boxAt} before the measure. */
	box: {
		width: number
		height: number
		natural: number
		containerWidth: number
		containerHeight: number
	}
	/** The fixed width of the caller, where it sets one. */
	fixedWidth: number | undefined
}

/**
 * The policy of a frame, from its measured box, or from the box that
 * {@link boxAt} works out before the measure. The decisions read the box at the floor of
 * the width on the ladder ({@link frameFloor}). A height that follows the
 * width takes its share of the floor box there. A cap does not follow the
 * width, so the floor box keeps a cap that is under the height that the
 * sizing gives the floor. The `fitHeight` is the drawing at the floor: in a
 * stacked figure that carries the ratio, the floor figure less the
 * chrome of the box. Thus the label fits do not read the estimate of the chrome. A plot
 * that shares its box with a side legend reads the spark tier from the floor of
 * that box, which the legend does not change.
 *
 * @internal
 */
export function framePolicy({
	sizing,
	aspect,
	chrome,
	beside,
	box: { width, height, natural, containerWidth, containerHeight },
	fixedWidth,
}: FramePolicyInput): ChartPolicy {
	const floor = frameFloor(width, fixedWidth)

	const containerFloor = containerWidth > 0 ? frameFloor(containerWidth, fixedWidth) : floor

	const share = floorShare(sizing, width, floor)

	const floorPlot = Math.min(height, natural * share)

	// The plot of a `beside` panel is a square at most, and the ratio of the
	// figure does not give its height from the width of the plot. Thus the plot
	// at the floor is the measured plot, capped at the square of the floor. The
	// figure at the floor is that plot and the measured chrome. A cap of the
	// figure then holds at each width of a step, and a wider box never reads a
	// shorter plot.
	if (beside && aspect !== undefined) {
		const besidePlot = Math.min(height, floor)

		const besideFigure = containerHeight > 0 ? besidePlot + (containerHeight - height) : 0

		return {
			...chartPolicy(
				floor,
				besidePlot,
				false,
				Math.min(figurePlotHeight(besidePlot, besideFigure, chrome), floor),
				containerFloor,
			),
			fitHeight: besidePlot,
		}
	}

	// A stacked figure that carries the ratio has the height of the ratio at the
	// floor, or less where a parent caps it. A box with no figure height reads the
	// height of its plot.
	const floorFigure =
		aspect !== undefined && containerHeight > 0 ? Math.min(containerHeight, floor / aspect) : 0

	return {
		...chartPolicy(
			floor,
			policyPlotHeight(floorPlot, floor, aspect, chrome, containerHeight),
			sizing.mode === 'fill',
			policyPlotHeight(natural * share, floor, aspect, chrome),
			containerFloor,
		),
		fitHeight: floorFigure > 0 ? Math.max(0, floorFigure - (containerHeight - height)) : floorPlot,
	}
}

/**
 * Measures a chart frame, and resolves the tier of the measured box at the
 * floor of its width on the ladder ({@link frameFloor}). The cartesian charts, the scatter, the pie, and the seat chart share it. A live
 * ratio moves to the figure, unless a side legend bands beside the plot
 * ({@link chartFrameLayout}).
 *
 * The tier reads the plot height of {@link policyPlotHeight}. A stacked
 * aspect-fill figure therefore resolves the tier from its `width / ratio` less
 * the header and the stacked legend, and not from the plot height that this
 * chrome changes. In the free-form `fill` mode, {@link chartPolicy} resolves the
 * decisions that change the chrome from the width alone.
 *
 * A width-derived box is a preference that a parent of definite height caps.
 * The drawing and the plot-internal anatomy then take the capped height. The
 * decisions that change the chrome read the height before the cap.
 *
 * @remarks Destructure `ref` where you call the hook. The compiler then does not
 * read the other fields as refs.
 * @internal
 */
export function useChartFrameSizing(input: ChartFrameSizingInput): ChartFrameSize {
	const aside = legendAside(input.legend)

	const { sizing, aspect } = chartFrameLayout(input.sizing, aside, input.beside)

	const { ref, width, height, natural, containerWidth, containerHeight, reserve } = usePlotFrame(
		input.width,
		sizing,
		aside,
	)

	const chrome = {
		headerLines: headerLineCount(input.title, input.subtitle),
		legend: legendBands(input.legend, input.entries, input.switchedOff),
	}

	// A parent of definite height can cap the box. The plot-internal anatomy then
	// reads the capped plot, and the decisions that change the chrome read the
	// plot that the width gives, so a cap never feeds the chrome back into itself.
	// The plot of a `beside` panel in a figure that carries the ratio is a square.
	// From `@sm`, it has a part of the width of the figure, so the ratio does not
	// give its height from its width. Its decisions read the box of the figure
	// less the chrome, which the tier does not change either. Below `@sm`, the
	// legend under the plot is in that box too, so the square caps it at the
	// width of the plot.
	const policy = framePolicy({
		sizing,
		aspect,
		chrome,
		beside: aside && input.beside === true,
		box: { width, height, natural, containerWidth, containerHeight },
		fixedWidth: input.width,
	})

	const fill = sizing.mode === 'fill' || sizing.mode === 'aspect-fill'

	// The server has no width, so the frame paints the chrome of both sides of the
	// spark width, and a container query shows one. The query reads the width of
	// the chart, and the policy reads the width of the plot. The policy of a plot
	// with a side legend reads the box that the plot shares with the legend, and
	// the query does not read that box, so a frame with a side legend gets no query.
	const sparkSizing = { sizing, aspect, chrome }

	const sparkWidth =
		width > 0 || aside
			? undefined
			: findStepWidth((chartWidth) => isSparkAt(sparkSizing, chartWidth))

	// The tier gives the rows of a stacked legend from the width too, so the
	// legend clips to the rows of each side of that step until its first fit.
	// A frame with no stacked legend has no such step.
	const legendWidth =
		width > 0 || !chrome.legend
			? undefined
			: findStepWidth((chartWidth) => isOneLegendRowAt(sparkSizing, chartWidth))

	// The server has no width, so a chart draws its prepaint from the box of each
	// width. A free-form fill frame takes its height from its parent, so its
	// box does not follow its width.
	const frameAt =
		width > 0 || sizing.mode === 'fill'
			? null
			: (legendRows: LegendRowsAt) => (chartWidth: number) =>
					boxAt(sparkSizing, chartWidth, legendRows)

	const frame = {
		width,
		fixedWidth: input.width,
		height,
		reserve,
		fill,
		aspect,
		tier: policy.tier,
		sparkWidth,
		legendWidth,
	}

	return { ref, frame, policy, aside, frameAt }
}
