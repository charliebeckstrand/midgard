import { maxHeightIn } from '../../utilities/measure-box'

/**
 * The tallest a dialog is drawn at: the height between the insets of the panel.
 *
 * The panel floats 1rem in from each edge, and from the bottom edge also clear
 * of the home indicator. Its cap is a `calc()` that the browser can give back as a
 * formula, and `maxHeightIn` then gives the room, which is the same height.
 *
 * A `fit` panel reads it to know that it stands at its cap (`usePanelFit`).
 *
 * @internal
 */
export function dialogCeiling(panel: HTMLElement, viewport: number): number {
	const style = getComputedStyle(panel)

	const room = viewport - Number.parseFloat(style.top) - Number.parseFloat(style.bottom)

	return maxHeightIn(panel, room)
}
