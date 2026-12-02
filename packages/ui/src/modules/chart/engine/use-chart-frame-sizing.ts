'use client'

import {
	type FrameReserve,
	type FrameSizing,
	type PlotFrameRef,
	resolveFrameSizing,
	usePlotFrame,
} from '../../../hooks/use-plot-frame'
import { chartFrameLayout } from './chart-frame/sizing'
import { legendAside, legendBands, type ResolvedLegend } from './chart-legend/schema'
import type { ChartOrientation } from './chart-orientation'
import {
	type ChartChrome,
	type ChartPolicy,
	chartPolicy,
	findSparkWidth,
	headerLineCount,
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
	/** The `title` prop, which the header draws above the plot. */
	title?: string
	/** The `subtitle` prop, which the header draws above the plot. */
	subtitle?: string
	/** The direction of the bars of a cartesian chart, which the band axis reads. */
	orientation?: ChartOrientation
}

/** What {@link useChartFrameSizing} returns. @internal */
type ChartFrameSize = {
	/** Attach to the plot box, so that the hook measures it. */
	ref: PlotFrameRef
	/** The drawing width in px; `0` until the width is measured. */
	width: number
	/** The drawing height in px; `0` until the width is measured. */
	height: number
	/** How the plot box reserves its height from its own width, or `null` for a pixel height. */
	reserve: FrameReserve | null
	/** The tier of the measured box, and the budgets that the tier sets. */
	policy: ChartPolicy
	/**
	 * The plot grows into the height that its region holds, rather than reserving
	 * one: the free-form `fill` and the stacked `aspect-fill` modes.
	 */
	fill: boolean
	/**
	 * The `width / height` that the figure carries as CSS `aspect-ratio`. It is set
	 * only when a stacked legend or no legend shares the aspect box.
	 */
	aspect?: number
	/** The legend is a side panel, so it bands beside the plot. */
	aside: boolean
	/**
	 * The width of the chart below which it is spark, while the box has no
	 * width yet ({@link isSparkAt}). It is `undefined` once the box is measured,
	 * or when the width of the chart does not decide the tier.
	 */
	sparkWidth?: number
	/**
	 * The box at each width, while the box has no width yet ({@link FrameAt}).
	 * It is `null` once the box is measured, and for a `fill` frame, whose
	 * height does not follow its width.
	 */
	frameAt: FrameAt | null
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

/** The sizing of a frame that {@link isSparkAt} reads. @internal */
type SparkSizing = {
	sizing: FrameSizing
	aspect: number | undefined
	chrome: ChartChrome
	orientation: ChartOrientation | undefined
}

/**
 * Whether a frame is spark at a whole `width`, with the height that its sizing
 * gives that width. It reads the policy that the measured frame reads, so
 * {@link findSparkWidth} gives the step that the measure takes.
 *
 * @internal
 */
function isSparkAt(frame: SparkSizing, width: number): boolean {
	return boxAt(frame, width).policy.tier === 'spark'
}

/**
 * The box of a frame at a whole `width`, before the measure ({@link FrameAt}).
 * The policy of an aspect-fill figure reads the `width / ratio` of the figure
 * less its chrome. The drawing takes the same height, except at the spark tier,
 * which draws no chrome.
 *
 * @internal
 */
function boxAt({ sizing, aspect, chrome, orientation }: SparkSizing, width: number) {
	const { natural } = resolveFrameSizing(sizing, width, 0)

	const height = policyPlotHeight(natural, width, aspect, chrome)

	const policy = chartPolicy(width, height, sizing.mode === 'fill', orientation)

	// The spark tier drops the header and the legend, so the plot takes the whole
	// box of the figure.
	const plot =
		policy.tier === 'spark'
			? policyPlotHeight(natural, width, aspect, { headerLines: 0, legend: false })
			: height

	return { height: plot, policy }
}

/**
 * Measures a chart frame, and resolves the tier of the measured box. The
 * cartesian charts, the scatter, the pie, and the seat chart share it. A live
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

	const { sizing, aspect } = chartFrameLayout(input.sizing, aside)

	const { ref, width, height, natural, containerHeight, reserve } = usePlotFrame(
		input.width,
		sizing,
		aside,
	)

	const chrome = {
		headerLines: headerLineCount(input.title, input.subtitle),
		legend: legendBands(input.legend, input.entries),
	}

	// A parent of definite height can cap the box. The plot-internal anatomy then
	// reads the capped plot, and the decisions that change the chrome read the
	// plot that the width gives, so a cap never feeds the chrome back into itself.
	const policy = chartPolicy(
		width,
		policyPlotHeight(height, width, aspect, chrome, containerHeight),
		sizing.mode === 'fill',
		input.orientation,
		policyPlotHeight(natural, width, aspect, chrome),
	)

	const fill = sizing.mode === 'fill' || sizing.mode === 'aspect-fill'

	// The server has no width, so the frame paints the chrome of both sides of the
	// spark width, and a container query shows one. The query reads the width of
	// the chart, and the policy reads the width of the plot. A side legend takes a
	// part of that width from the container step of the figure, so the plot can be
	// spark where the chart is wide: a frame with a side legend gets no query.
	const sparkSizing = { sizing, aspect, chrome, orientation: input.orientation }

	const sparkWidth =
		width > 0 || aside
			? undefined
			: findSparkWidth((chartWidth) => isSparkAt(sparkSizing, chartWidth))

	// The server has no width, so a chart draws its prepaint from the box of each
	// width. A free-form fill frame takes its height from its parent, so its
	// box does not follow its width.
	const frameAt =
		width > 0 || sizing.mode === 'fill'
			? null
			: (chartWidth: number) => boxAt(sparkSizing, chartWidth)

	return { ref, width, height, reserve, policy, fill, aspect, aside, sparkWidth, frameAt }
}
