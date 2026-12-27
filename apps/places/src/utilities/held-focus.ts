/** The focus that a change of the view takes from an element. */
export type HeldFocus = {
	/** The element that has the focus before the change. */
	from: Element
	/** The options that give the same focus to another element. */
	options: FocusOptions
}

/**
 * The focus that an element in `root` has, or `null` where none has it. The
 * element that takes it shows a focus ring only where the first one did. Thus a
 * click on a region puts no ring on the map that it opens. The map fills the
 * screen, so the focus scrolls nothing.
 */
export function heldFocus(root: Element): HeldFocus | null {
	const from = document.activeElement

	if (from === null || from === root || !root.contains(from)) return null

	return { from, options: { preventScroll: true, focusVisible: from.matches(':focus-visible') } }
}
