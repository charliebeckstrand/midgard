'use client'

import { useEffect } from 'react'
import { focusFromInput } from '../../utilities/last-input'

/**
 * Moves focus to `node` whenever `when` flips true: initial focus for a panel
 * that opens, a step that activates, etc. The target needs to be focusable
 * (e.g. `tabIndex={-1}`). A false `when` is a no-op, and a toggle from false to
 * true focuses again.
 *
 * The focus scrolls nothing. A floating panel takes focus before it is placed,
 * at the origin of its wrapper. Thus a focus that scrolled would take the page
 * to the top.
 *
 * @param node - The target, held as state from a callback ref
 * (`ref={setNode}`) rather than read from an object ref. A portaled panel
 * attaches a commit after `when` flips true. A `RefObject` reports that
 * arrival to nothing, so the probe would read `null` once and never run again.
 * @param when - Whether the target takes focus now.
 *
 * @internal
 */
export function useA11yAutoFocus(node: HTMLElement | null, when: boolean) {
	useEffect(() => {
		if (when) focusFromInput(node, { preventScroll: true })
	}, [when, node])
}
