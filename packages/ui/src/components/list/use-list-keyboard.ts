'use client'

import type { RefObject } from 'react'
import { useCallback } from 'react'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import type { KeyboardLiftBracket } from '../../hooks/use-keyboard-lifted'
import { useKeyboardReorder } from '../../hooks/use-keyboard-reorder'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import type { Orientation } from '../../types/orientation'
import type { ReorderDetail } from '../../types/reorder-detail'
import { accessibleName } from '../../utilities/accessible-name'
import { querySlot } from '../../utilities/query-slot'

/**
 * Accessible name of a list item, for announcements: the name of its content
 * area. The row also holds its other controls, such as a Remove button, whose
 * names are not the name of the item.
 *
 * @internal
 */
export const listItemName = (container: ParentNode | null, id: string) =>
	accessibleName(
		querySlot(container, 'list-item', 'item-id', id)?.querySelector(
			':scope > [data-slot="list-item-content"]',
		) ?? null,
	)

type Options<T> = {
	items: readonly T[]
	getKey: (item: T) => string
	orientation: Orientation
	onReorder?: (next: T[], detail: ReorderDetail) => void
	/** Called when a lift starts and when it ends. See `useKeyboardLifted`. */
	bracket?: KeyboardLiftBracket
	/** Whether the surface takes a lift. See `useKeyboardLifted`. */
	enabled: boolean
	/** List root; scopes item lookups so concurrent lists with overlapping ids don't cross-match. */
	containerRef: RefObject<HTMLElement | null>
}

/**
 * The step of a key along the list's axis, or `null` for a key off it. A horizontal list follows
 * the reading order, so its keys swap in RTL.
 *
 * @internal
 */
function listStep(key: string, orientation: Orientation, container: HTMLElement | null) {
	const next = orientation === 'horizontal' ? logicalArrowKey('ArrowRight', container) : 'ArrowDown'

	const previous =
		orientation === 'horizontal' ? logicalArrowKey('ArrowLeft', container) : 'ArrowUp'

	if (key === next) return 1

	return key === previous ? -1 : null
}

/**
 * Keyboard reordering for flat sortable lists. Space toggles "lifted" state,
 * arrow keys focus neighbors (or move the lifted item), Enter drops, and Escape
 * puts the lifted item back at its place at the lift start.
 * Pairs with the dnd-kit parts of `useListDnd`, which own the pointer drag; mirrors
 * `useKanbanKeyboard`. The model is
 * `useKeyboardReorder`, with a step of one along the list's axis.
 */
export function useListKeyboard<T>({
	items,
	getKey,
	orientation,
	onReorder,
	bracket,
	enabled,
	containerRef,
}: Options<T>) {
	const focusItem = useCallback(
		(id: string) => {
			const row = querySlot(containerRef.current, 'list-item', 'item-id', id)

			// The row's stop is its content area when that area is activatable (a link or a
			// button is already focusable, so it takes the reorder keys and there is only one
			// Tab stop per row); otherwise the `<li>` itself holds them. `ListItem` decides
			// which, and the `tabindex` it wrote is what says so here.
			const content = row?.querySelector<HTMLElement>('[data-slot="list-item-content"][tabindex]')

			focusFromInput(content ?? row)
		},
		[containerRef],
	)

	return useKeyboardReorder({
		items,
		getKey,
		onReorder,
		bracket,
		focusItem,
		itemName: (id) => listItemName(containerRef.current, id),
		stepFor: (key) => listStep(key, orientation, containerRef.current),
		enabled,
	})
}
