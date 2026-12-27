/** How the next map takes the focus, or `null` where it takes none. */
export type HeldFocus = FocusOptions | null

/**
 * The focus that an element in `root` has, as the options that give it to
 * another element. The other element shows a focus ring only where the first
 * one did, so a click on a region puts no ring on the map that it opens.
 * `null` where no element in `root` has the focus.
 */
export function heldFocus(root: Element): HeldFocus {
	const active = document.activeElement

	if (active === null || active === root || !root.contains(active)) return null

	return { preventScroll: true, focusVisible: active.matches(':focus-visible') }
}
