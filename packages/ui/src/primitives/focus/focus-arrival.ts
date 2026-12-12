'use client'

import { focusFromInput } from './focus-from-input'

/**
 * Gives a floating panel its arrival focus. A focus that is already in `node`
 * stays, as in `useInitialFocus`: React focuses a control with `autoFocus` in
 * the commit, before the effects, and a panel can seat the focus itself, as a
 * menu that a key opens does. Otherwise the focus goes to `target(node)`, else
 * to `node`.
 *
 * The focus scrolls nothing. A floating panel takes focus before it is placed,
 * at the origin of its wrapper. Thus a focus that scrolled would take the page
 * to the top.
 *
 * @param node - The panel, or the element that takes the focus.
 * @param target - Gives the element in `node` that takes the focus, such as the
 * selected option. When it gives `null`, `node` takes the focus. When it gives
 * `false`, the focus does not move.
 *
 * @internal
 */
export function focusArrival(
	node: HTMLElement | null,
	target?: (node: HTMLElement) => HTMLElement | null | false,
): void {
	if (!node || node.contains(node.ownerDocument.activeElement)) return

	const to = target?.(node) ?? node

	if (to) focusFromInput(to, { preventScroll: true })
}
