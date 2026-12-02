/**
 * The sizing policy of a chart frame. An explicit `height`, an aspect ratio, and
 * the legend placement resolve to the {@link FrameSizing} that the plot box
 * measures through. It holds no React, so the policy is unit-testable in
 * isolation. {@link useChartFrameSizing} measures the box through it.
 */

import type { FrameSizing } from '../../../../hooks/use-plot-frame'
import { parseAspectRatio } from '../../../../utilities/aspect-ratio'

/**
 * A chart's aspect ratio: a `width / height` number, a `"16/9"` string, or
 * `false` to leave the frame free-form. A free-form frame takes an explicit
 * `height`, else it fills the height of its container. The ratio is a
 * preference, not a demand. A definite-height parent shorter than it clamps the
 * chart. The chart then fills the height that leaves, rather than overflowing:
 * the box is law.
 *
 * A stacked (top / bottom) legend folds into the aspect box. The ratio there
 * governs the whole chart, so a legended chart fills a fixed-aspect tile
 * without the band spilling past it. A side (left / right) legend instead bands
 * beside the plot at its own width. The ratio there governs the plot alone, and
 * the drawing never squeezes to fit the panel.
 */
export type ChartAspectRatio = number | `${number}/${number}` | false

/**
 * The ratio of a chart in the fullscreen dialog. The dialog panel is sized for
 * a 16/9 chart, the default ratio of the cartesian charts.
 *
 * @internal
 */
const FULLSCREEN_ASPECT_RATIO: ChartAspectRatio = '16/9'

/**
 * The aspect ratio that a chart resolves its sizing through, for a chart whose
 * default ratio fits its own content:
 *
 * - The caller's explicit `aspectRatio` when set.
 * - Else {@link FULLSCREEN_ASPECT_RATIO} while the chart is the copy in the
 *   fullscreen dialog. A content fit, such as the square of a pie or the shape
 *   of a heatmap grid, can be taller than the panel, and the copy then
 *   overruns the height cap of the panel.
 * - Else `fit`, the chart's own default. `undefined` leaves the frame
 *   free-form.
 *
 * @internal
 */
export function chartAspectRatio<Fit extends ChartAspectRatio | undefined>(
	aspectRatio: ChartAspectRatio | undefined,
	fit: Fit,
	fullscreen: boolean,
): ChartAspectRatio | Fit {
	return aspectRatio ?? (fullscreen ? FULLSCREEN_ASPECT_RATIO : fit)
}

/**
 * Resolves a chart frame's sizing policy from its props. An explicit `height`
 * always wins as a fixed pixel box. Otherwise a live `aspectRatio` derives the
 * height from the width, and with the ratio off (or unparseable) the frame is
 * free-form and fills its container. Density never sets a height, so it can't
 * conflict with the ratio. A ratio is a preference: a parent of definite height
 * caps the box, and the drawing takes the height of the capped box.
 *
 * @remarks The plot-only sizing: the ratio governs the drawing box alone. The
 * cartesian charts, the scatter, the pie, and the seat chart measure through
 * {@link useChartFrameSizing}, which reads it through {@link chartFrameLayout}.
 * That function moves a live ratio to the figure, unless a side legend bands
 * beside the plot. The pie reads it through {@link sectorFrameSizing} when a
 * `height` or an `aspectRatio` is set. {@link HeatmapChart} reads it as it is,
 * its range legend never sharing the box.
 * @internal
 */
export function chartFrameSizing(
	height: number | undefined,
	aspectRatio: ChartAspectRatio,
): FrameSizing {
	if (height !== undefined) return { mode: 'fixed', height }

	const ratio = parseAspectRatio(aspectRatio)

	return ratio === null ? { mode: 'fill' } : { mode: 'aspect', ratio, cap: true }
}

/**
 * Resolves a chart frame's sizing under the box-law. A live aspect ratio is a
 * preference a definite-height parent can clamp. It is never a height the
 * drawing forces on the box. An explicit `height` is a fixed pixel box and a
 * ratio-off frame fills its container, both legend-agnostic.
 *
 * A live ratio hands the ratio to the figure wrapper as a CSS `aspect-ratio`. It
 * measures the plot's own resolved height through `aspect-fill`. A parent
 * shorter than the ratio's preference therefore clamps the whole chart, and the
 * plot fills whatever height actually resolved. The drawing fits the box rather
 * than overflowing it, a stacked legend's band folding into the same box.
 *
 * The measurement falls back to the full `width / ratio` until it lands. A
 * server render, an explicit `width`, or a test frame therefore still resolves a
 * deterministic height from the width alone.
 *
 * A side legend keeps the ratio on the plot box itself (`aspect`). It bands
 * beside the plot at its own width. The drawing therefore holds its ratio next
 * to the panel, rather than sharing a box with it. A `beside` panel, which is
 * one group with the plot, shares the box of the figure instead. From `@sm`,
 * the plot takes the height of the figure, and the plot and the panel center
 * in its width. Below `@sm`, the figure holds no ratio, and the panel wraps
 * under a square plot.
 *
 * @param sizing - The plot-only sizing, from {@link chartFrameSizing} or
 * {@link sectorFrameSizing}.
 * @param aside - Whether the legend bands beside the plot (a left / right panel)
 * rather than above or below it. A side legend keeps the ratio on the plot box.
 * Every other live-ratio frame carries it on the figure, so the parent can clamp
 * the chart.
 * @param beside - The side legend and the plot are one group, so the figure
 * carries the ratio as for a stacked legend.
 * @returns The `sizing` that {@link usePlotFrame} measures the plot box through,
 * and the `aspect`: the `width / height` that the figure reserves through CSS
 * `aspect-ratio`. The plot then fills the space that the natural size of the
 * legend leaves. `aspect` is `undefined` when the plot box carries the ratio
 * itself, or when nothing reserves one.
 * @internal
 */
export function chartFrameLayout(
	sizing: FrameSizing,
	aside: boolean,
	beside = false,
): { sizing: FrameSizing; aspect?: number } {
	// A fixed, free-form, or content frame is legend-agnostic. A side legend bands
	// beside the plot at its own width, so the plot box holds the ratio itself and
	// the drawing never squeezes to fit the panel. A `beside` panel is the
	// exception: the figure holds the ratio, and the plot and the panel share it.
	if (sizing.mode !== 'aspect' || (aside && !beside)) return { sizing }

	// No legend or a stacked band: the figure carries the ratio and the plot
	// measures its resolved height, so a definite-height parent clamps the chart
	// (the box is law) rather than the drawing overflowing it.
	return { sizing: { mode: 'aspect-fill', ratio: sizing.ratio }, aspect: sizing.ratio }
}
