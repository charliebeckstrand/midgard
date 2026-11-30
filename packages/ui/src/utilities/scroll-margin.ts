/**
 * The distance in pixels from the top of the scroll content of `scroller` to
 * the content box of `list`: the padding of the scroller, the content above
 * the list, and the top border of the list. A virtualizer takes it as its
 * `scrollMargin`, so each row has its real position in the scroll content.
 *
 * @internal
 */
export function readScrollMargin(list: HTMLElement, scroller: HTMLElement): number {
	return (
		list.getBoundingClientRect().top -
		scroller.getBoundingClientRect().top -
		scroller.clientTop +
		scroller.scrollTop +
		list.clientTop
	)
}

/**
 * Observes each ancestor of `list` from its parent up to the child of
 * `scroller` that holds the list. A resize of each of these boxes can move the
 * list in the scroll content, so the caller measures {@link readScrollMargin}
 * again in the callback of `observer`.
 *
 * @remarks
 * A ResizeObserver reports a size, not a position. A box above the parent can
 * grow and move the list, so the function observes each of these ancestors. A
 * list whose parent is the scroller observes the scroller.
 *
 * @internal
 */
export function observeAncestors(
	observer: ResizeObserver,
	list: HTMLElement,
	scroller: HTMLElement,
): void {
	for (let node: HTMLElement | null = list.parentElement ?? list; node; node = node.parentElement) {
		observer.observe(node)

		if (node === scroller || node.parentElement === scroller) break
	}
}
