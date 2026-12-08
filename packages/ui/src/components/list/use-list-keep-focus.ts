'use client'

import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { elementAtPath, elementPath } from '../../utilities/element-path'
import { querySlot } from '../../utilities/query-slot'

/**
 * The control in `root` at the place of `lost`: the same row, by its id, and
 * the same child indexes from the row down. `lost` left the DOM with its row,
 * so the old row is still its ancestor.
 *
 * @returns `null` when the row or the control is gone.
 */
function sameControl(root: HTMLElement, lost: Element): HTMLElement | SVGElement | null {
	const row = lost.closest('[data-slot="list-item"]')

	const id = row?.getAttribute('data-item-id')

	if (!row || !id) return null

	const next = querySlot(root, 'list-item', 'item-id', id)

	const target = next && elementAtPath(next, elementPath(row, lost))

	return target instanceof HTMLElement || target instanceof SVGElement ? target : null
}

/**
 * Keeps the focus on the same control of a row when the row mounts again.
 *
 * @remarks
 * A reorderable list changes its `<ul>` to the `Reorder` group when the module
 * of the group arrives, and React then mounts the rows again (see
 * `useListReorder`). The focused element leaves the DOM, and the browser moves
 * the focus to `<body>`. The focus keep (`useFocusKeep`) gives the focus to the
 * element at the same place in the new row. When the row is gone, the loss goes
 * to a keep around the list, such as the keep of an overlay.
 *
 * @param root - The root of the list. It changes at the swap.
 * @internal
 */
export function useListKeepFocus(root: HTMLElement | null): void {
	useFocusKeep(root, { restore: (lost) => (root ? sameControl(root, lost) : null) })
}
