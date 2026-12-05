'use client'

import { dataAttr } from '../../core/data-attr'

/**
 * The mark of a roving container: an element whose keys move the focus
 * between its items, such as the arrows of a tab list. `useA11yRoving` puts it
 * on its container while it navigates. A part that moves the focus with keys
 * of its own spreads {@link rovingRootProps} on its container.
 *
 * Two rules read it. A roving container that holds another one leaves the keys
 * of the inner items to it (`useA11yRoving`). The focus ring travels only for a
 * move in one roving container ({@link rovesBetween}).
 *
 * @internal
 */
export const ROVING_ROOT = 'data-roving-root'

/**
 * The props that mark a container as a roving container while `roves` is set,
 * for a part that moves the focus with keys of its own.
 *
 * @param roves - Whether the keys of the part move the focus now.
 * @internal
 */
export function rovingRootProps(roves = true): { [ROVING_ROOT]: '' | undefined } {
	return { [ROVING_ROOT]: dataAttr(roves) }
}

/**
 * Whether `from` and `to` are radio buttons of one native group. The browser
 * moves the focus between them with the arrow keys.
 */
function sameRadioGroup(from: Element, to: Element): boolean {
	return (
		from instanceof HTMLInputElement &&
		to instanceof HTMLInputElement &&
		from.type === 'radio' &&
		to.type === 'radio' &&
		from.name !== '' &&
		from.name === to.name &&
		from.form === to.form
	)
}

/**
 * Whether a move of the focus from `from` to `to` stays in one roving widget:
 * a roving container holds the two elements, or the two elements are radio
 * buttons of one native group. A container out from the nearest one counts
 * too, so a move from a button of a Toolbar to a Segment in it stays in the
 * Toolbar.
 *
 * @internal
 */
export function rovesBetween(from: Element, to: Element): boolean {
	if (sameRadioGroup(from, to)) return true

	const selector = `[${ROVING_ROOT}]`

	for (
		let root = to.closest(selector);
		root !== null;
		root = root.parentElement?.closest(selector) ?? null
	) {
		if (root.contains(from)) return true
	}

	return false
}
