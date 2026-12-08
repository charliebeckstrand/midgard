/**
 * The size lines that a plot of a chart or a map reads before its own frame
 * sizes it. The chart tier (`modules/chart/engine/chart-tier`) builds its
 * ladder on them.
 */

/** Width below which a chart is a bare sparkline: the marks alone. @internal */
export const SPARK_WIDTH = 160

/** Height below which a chart is a bare sparkline: the marks alone. @internal */
export const SPARK_HEIGHT = 96

/** Width below which the frame runs compact: compact tick numbers. @internal */
export const COMPACT_WIDTH = 384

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
