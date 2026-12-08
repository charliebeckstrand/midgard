/**
 * The child indexes from `top` down to `element`, or an empty path when `top`
 * does not hold `element`.
 *
 * @internal
 */
export function elementPath(top: Element, element: Element): number[] {
	const path: number[] = []

	for (let node = element; node !== top; ) {
		const parent = node.parentElement

		if (parent === null) return []

		path.unshift(Array.prototype.indexOf.call(parent.children, node))

		node = parent
	}

	return path
}

/**
 * The element at `path` below `top`, or `null` when `top` has no element
 * there. See {@link elementPath}.
 *
 * @internal
 */
export function elementAtPath(top: Element, path: readonly number[]): Element | null {
	let node: Element | null = top

	for (const index of path) node = node?.children[index] ?? null

	return node
}
