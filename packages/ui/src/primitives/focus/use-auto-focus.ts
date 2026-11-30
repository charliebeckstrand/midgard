'use client'

import { useEffect } from 'react'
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
 * selected option. When it gives `null`, `node` takes the focus.
 *
 * @internal
 */
export function focusArrival(
	node: HTMLElement | null,
	target?: (node: HTMLElement) => HTMLElement | null,
): void {
	if (!node || node.contains(node.ownerDocument.activeElement)) return

	focusFromInput(target?.(node) ?? node, { preventScroll: true })
}

/**
 * Moves focus into `node` whenever `when` flips true: initial focus for a panel
 * that opens, a step that activates, etc. The move follows
 * {@link focusArrival}: a focus that is already in `node` stays. The target
 * needs to be focusable (e.g. `tabIndex={-1}`). A false `when` is a no-op, and
 * a toggle from false to true focuses again.
 *
 * The hook is a passive effect, so it runs after the layout effects of the
 * commit. A surface around the panel that drops `inert` on a reopen
 * (`FloatingSurface`) has done so by then.
 *
 * @param node - The target, held as state from a callback ref
 * (`ref={setNode}`) rather than read from an object ref. A portaled panel
 * attaches a commit after `when` flips true. A `RefObject` reports that
 * arrival to nothing, so the probe would read `null` once and never run again.
 * @param when - Whether the target takes focus now.
 *
 * @internal
 */
export function useAutoFocus(node: HTMLElement | null, when: boolean) {
	useEffect(() => {
		if (when) focusArrival(node)
	}, [when, node])
}
