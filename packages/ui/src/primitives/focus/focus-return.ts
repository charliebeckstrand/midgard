import { inStickyBar } from '../../utilities/sticky-cover'
import { getTabStops, getTabbableElements } from '../../utilities/tabbable'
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
		yield target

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
 * Gives the focus to the body for a moment, so that the next Tab goes to the
 * first tab stop of the page, as it does after the page loads. The focus then
 * stays on the body, with no ring.
 *
 * @remarks The body is the old focus when no element had the focus as the
 * surface opened. Examples are a surface that is open in the server render,
 * and a button that a click in Safari does not focus. The focus is on the body
 * already at the close, but the browser starts the next Tab from the place of
 * the panel that it removed. That place is at the end of the page, so the Tab
 * leaves the page. A focus on the body moves the start of the Tab to the top.
 * The body takes the focus only while it has a `tabindex`.
 */
function restartTabOrder(body: HTMLElement): void {
	const tabIndex = body.getAttribute('tabindex')

	body.tabIndex = -1

	focusFromInput(body, { preventScroll: true })

	if (tabIndex === null) body.removeAttribute('tabindex')
	else body.setAttribute('tabindex', tabIndex)
}

/**
 * Gives the focus back to `target`, else to the first tabbable element of
 * `target`, or, when `target` is gone, to the nearest element on its `path`
 * that can get the focus. A modal overlay
 * (`useFocusReturn`) and a floating panel (`useFloatingFocusReturn`) give the focus
 * back by this one rule. When `target` is the body, the focus stays on the
 * body, and the next Tab goes to the first tab stop of the page
 * ({@link restartTabOrder}).
 *
 * @remarks A call to `focus()` does nothing on an element that cannot get the
 * focus, such as a hidden one. The active element then tells if the call took,
 * and the walk goes on to the next candidate.
 *
 * An element in a sticky bar is in view, so its focus does not scroll. The browser
 * sees it as covered, because the `scroll-padding` of the page is the height of the bar
 * (`layoutBars`), and a focus that scrolls moves the page by half a screen.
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

	if (target === doc.body) {
		restartTabOrder(doc.body)

		return
	}

	for (const element of candidates(target, path)) {
		focusFromInput(element, inStickyBar(element) ? { ...options, preventScroll: true } : options)

		if (doc.activeElement === element) return
	}
}
