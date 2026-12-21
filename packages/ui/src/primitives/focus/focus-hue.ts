/**
 * Puts each turn of the hue on `element` or in it in phase with the document.
 * With the `aurora` Focus setting, the `focus-hue` utility turns the hue of each
 * ring (`core/focus/base.ts`), and a `Mark` can turn its hue with any setting.
 * Each turn starts when its ring or its mark shows, so two rings, or one ring
 * before and after a move of the focus, would have two hues. A turn that starts at the start of the document
 * timeline has the phase of each other turn, so the hue does not jump. In
 * jsdom, which has no `getAnimations`, the call does nothing.
 *
 * @param element - The element whose turns, and the turns of each element in
 * it, take the phase of the document.
 * @internal
 */
export function alignHue(element: Element): void {
	for (const animation of element.getAnimations?.({ subtree: true }) ?? []) {
		if (
			'animationName' in animation &&
			animation.animationName === 'focus-hue' &&
			animation.startTime !== 0
		) {
			animation.startTime = 0
		}
	}
}
