import { getTabbableElements, getTabStops } from '../../utilities/tabbable'
import { focusFromInput } from './focus-from-input'

/**
 * The ancestors of `element`, nearest first, below `<body>`. A surface notes
 * the path of its trigger as it opens, so that it can give the focus back near
 * the trigger when the trigger is gone at the close ({@link returnFocus}).
 *
 * @internal
 */
export function returnPath(element: Element | null): Element[] {
	const path: Element[] = []

	const body = element?.ownerDocument.body

	for (let node = element?.parentElement; node && node !== body; node = node.parentElement) {
		path.push(node)
	}

	return path
}

/**
 * The elements that can get the focus back, in order. The first is the target,
 * if it is in the page, and then its tabbable elements. A trigger can be a
 * wrapper around its control, and the focus then goes to the control. Then come the elements of each ancestor of the old
 * target that is still in the page, nearest first: the ancestor, if it can get
 * the focus, else its tabbable elements. The focus then stays near the place
 * of the action, and does not fall to `<body>` (WCAG 2.4.3). This covers a
 * button in a table row that the surface deleted, and a trigger that is in the
 * page but hidden, such as a control in a sidebar that a setting of the
 * surface hid.
 */
function* candidates(target: Element | null, path: readonly Element[]): Generator<HTMLElement> {
	if (target instanceof HTMLElement && target.isConnected) {
		// The target is the body when no element had the focus as the surface
		// opened, such as a surface that is open in the server render. The body
		// cannot get the focus, but a call to `focus()` on it seems to take,
		// because the focus is on the body already. Thus the first tab stop of
		// the page gets the focus.
		if (target !== target.ownerDocument.body) yield target

		yield* getTabbableElements(target)
	}

	// An ancestor can be in the page but hold no control, such as a list whose
	// last row the surface deleted. The walk then goes on up the path.
	for (const node of path) {
		if (!node.isConnected || !(node instanceof HTMLElement)) continue

		yield* getTabStops(node)
	}
}

/**
 * Gives the focus back to `target`, else to the first tabbable element of
 * `target`, or, when `target` is gone, to the nearest element on its `path`
 * that can get the focus. A modal overlay
 * (`useFocusReturn`) and a floating panel (`useFloatingFocusReturn`) give the focus
 * back by this one rule.
 *
 * @remarks A call to `focus()` does nothing on an element that cannot get the
 * focus, such as a hidden one. The active element then tells if the call took,
 * and the walk goes on to the next candidate.
 *
 * @param target - The element that gets the focus back.
 * @param path - The ancestors of the old target ({@link returnPath}).
 * @param options - The focus options, without `focusVisible`.
 * @internal
 */
export function returnFocus(
	target: Element | null,
	path: readonly Element[],
	options?: Omit<FocusOptions, 'focusVisible'>,
): void {
	const doc = (target ?? path[0])?.ownerDocument

	if (!doc) return

	for (const element of candidates(target, path)) {
		focusFromInput(element, options)

		if (doc.activeElement === element) return
	}
}
