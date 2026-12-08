'use client'

import { useFocusKeep } from '../../../primitives/focus/use-focus-keep'
import { elementAtPath, elementPath } from '../../../utilities/element-path'

/** The selector of a group of the builder. */
const GROUP = '[data-slot="query-group"]'

/**
 * The control in `builder` at the place of `lost`, when `lost` left the DOM
 * with the root group: the same child indexes from the root group down. A node
 * that leaves alone has its node wrapper on top, not a group.
 *
 * @returns `null` when the root group did not leave, or the control is gone.
 */
function sameControl(builder: HTMLElement, lost: Element): HTMLElement | SVGElement | null {
	let top = lost

	while (top.parentElement) top = top.parentElement

	const group = builder.querySelector(GROUP)

	if (!top.matches(GROUP) || group === null) return null

	const target = elementAtPath(group, elementPath(top, lost))

	return target instanceof HTMLElement || target instanceof SVGElement ? target : null
}

/**
 * Keeps the focus on the same control when the tree of a builder mounts again.
 *
 * @remarks
 * When the module of the pointer drag arrives, the tree of the builder mounts
 * again in the board of the drag (see `useQueryBuilderDnd`). The focused
 * element leaves the DOM, and the browser moves the focus to `<body>`. The
 * focus keep (`useFocusKeep`) gives the focus to the element at the same place
 * in the new tree, which has the same markup. Each other loss goes to a keep
 * around the builder.
 *
 * @param builder - The root of the builder.
 * @internal
 */
export function useQueryBuilderKeepFocus(builder: HTMLElement | null): void {
	useFocusKeep(builder, { restore: (lost) => (builder ? sameControl(builder, lost) : null) })
}
