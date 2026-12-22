import { maxHeightIn, measureContentBox } from '../../utilities/measure-box'

/**
 * The shortest a drawer with nothing to give resizes to: a grip and a little
 * under it. It is therefore still a panel, and still has something to pull back
 * up by.
 *
 * A floor of last resort. {@link drawerFloor} measures the real one, which is
 * taller on any panel that has chrome.
 */
const MIN_HEIGHT = 140

/**
 * The body of a drawer: the one part that gives as the panel shrinks, and that
 * {@link drawerFloor} reads.
 *
 * @internal
 */
export function drawerBody(panel: HTMLElement): HTMLElement | null {
	return panel.querySelector<HTMLElement>('[data-slot="drawer-body"]')
}

/**
 * The shortest a drawer resizes to: everything in it that does not scroll.
 *
 * Measured, not a constant, because it is the consumer's chrome: a title, a
 * footer of actions. The drawer cannot know how much of that there is. Fall
 * short of it and the body has already given all it has. The next pixel then
 * comes out of the footer, which slides off the bottom of the screen with the
 * buttons on it.
 *
 * It is the drawer's own because the floor is a fact about what a panel holds,
 * rather than about the axis it resizes on. `usePanelResize` takes it as an
 * argument for exactly that reason.
 *
 * @internal
 */
export function drawerFloor(panel: HTMLElement, height: number): number {
	const body = drawerBody(panel)

	if (body === null) return MIN_HEIGHT

	// What the panel measures now, less the one part of it that can give: the
	// content of the scrolling body, because the body keeps its padding. A body
	// already collapsed reports zero and the floor is the whole panel, which is
	// right: there is nothing left to take.
	return height - measureContentBox(body).height
}

/**
 * The tallest a drawer is drawn at: the box it docks in, or the cap its own variant sets.
 *
 * `auto` stops short of the top edge, and a drag that ignored that would commit
 * and report a height the element never takes.
 *
 * It answers for the fit as well as the gesture, so this number decides two
 * things. The first is where a drag stops. The second is where a `fit` panel is
 * standing at its ceiling, and squares the top corners it now meets the screen
 * edge with. Re-tune it and
 * both move.
 *
 * @internal
 */
export function drawerCeiling(panel: HTMLElement, viewport: number): number {
	// A `%` cap is a share of the box that the panel docks in.
	return maxHeightIn(panel, viewport)
}
