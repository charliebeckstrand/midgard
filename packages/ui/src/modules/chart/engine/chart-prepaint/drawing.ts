/**
 * The attribute of a drawing of a prepaint: an element that shows marks at
 * each width where it shows. A prepaint with steps marks the scene of each
 * step, and a prepaint that draws at each width marks its drawing. Each
 * prepaint spreads it, so {@link hasVisiblePrepaint} finds each drawing.
 *
 * @internal
 */
export const PREPAINT_DRAWING = { 'data-prepaint-drawing': '' } as const

/**
 * Whether the plot shows a drawing of its prepaint ({@link PREPAINT_DRAWING})
 * at the width of its box. The container queries of the steps decide, so the
 * result agrees with the drawing that the reader sees.
 *
 * @param plot - The plot region, which holds the prepaint.
 * @internal
 */
export function hasVisiblePrepaint(plot: Element): boolean {
	return [...plot.querySelectorAll('[data-prepaint-drawing]')].some((drawing) =>
		drawing.checkVisibility(),
	)
}
