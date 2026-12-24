'use client'

import { useLayoutEffect, useRef } from 'react'
import { outerFocusKeep, useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { elementAtPath, elementPath } from '../../utilities/element-path'
import { querySlot } from '../../utilities/query-slot'
import { sameElements } from '../../utilities/same-elements'
import { getTabbableElements, isTabbable } from '../../utilities/tabbable'

/** The keys of the rows, before and after the last change of the rows. */
type RowOrder = { prev: readonly string[]; now: readonly string[] }

/** Options for {@link useListKeepFocus}. @internal */
type ListKeepFocusOptions = {
	/** The keys of the rows, in order. */
	ids: readonly string[]
	/** Whether the focus of a removed row goes to the row that takes its place. */
	onRemove: boolean
}

/** The row of `root` with the key `id`. */
function findRow(root: HTMLElement, id: string | undefined): HTMLElement | null {
	return id === undefined ? null : querySlot(root, 'list-item', 'item-id', id)
}

/** The element at the place of `lost` in `next`, by the child indexes from the row down. */
function sameControl(next: Element, row: Element, lost: Element): HTMLElement | SVGElement | null {
	const target = elementAtPath(next, elementPath(row, lost))

	return target instanceof HTMLElement || target instanceof SVGElement ? target : null
}

/**
 * The key of the row that takes the place of the removed row `id`: the first
 * row after it that stays, or else the last row. A search by key finds the row
 * also when more than one row leaves.
 */
function successor({ prev, now }: RowOrder, id: string): string | undefined {
	const kept = new Set(now)

	return prev.slice(prev.indexOf(id) + 1).find((key) => kept.has(key)) ?? now.at(-1)
}

/** The first tab stop after the empty list `root`, in the focus keep around the list. */
function nextTabStop(root: HTMLElement): HTMLElement | null {
	const scope = outerFocusKeep(root) ?? root.ownerDocument.body

	return (
		getTabbableElements(scope).find(
			(element) => root.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
		) ?? null
	)
}

/**
 * Keeps the focus of a row when the row leaves the DOM.
 *
 * @remarks
 * A reorderable list moves its `<ul>` into the dnd-kit parts when their module
 * arrives, and React then mounts the rows again (see `useListDnd`). The focused element leaves the DOM, and the browser moves
 * the focus to `<body>`. The focus keep (`useFocusKeep`) gives the focus to the
 * element at the same place in the new row.
 *
 * With `onRemove`, the focus of a removed row goes to the same control of the
 * row that takes its place. When that control takes no focus, the first tab
 * stop of the row takes it. With no row left, the first tab stop after the list
 * takes it. Without `onRemove`, the loss goes to a keep around the list, such as
 * the keep of an overlay.
 *
 * @param root - The root of the list. It changes at the swap.
 * @internal
 */
export function useListKeepFocus(
	root: HTMLElement | null,
	{ ids, onRemove }: ListKeepFocusOptions,
): void {
	const orderRef = useRef<RowOrder>({ prev: ids, now: ids })

	// The keep restores after the commit, so it reads the order of the rows from
	// before and after the commit here.
	useLayoutEffect(() => {
		const { now } = orderRef.current

		if (!sameElements(now, ids)) orderRef.current = { prev: now, now: ids }
	}, [ids])

	useFocusKeep(root, {
		restore: (lost) => {
			const row = lost.closest('[data-slot="list-item"]')

			const id = row?.getAttribute('data-item-id')

			if (!root || !row || !id) return null

			const same = findRow(root, id)

			if (same) return sameControl(same, row, lost)

			if (!onRemove) return null

			const next = findRow(root, successor(orderRef.current, id))

			if (!next) return nextTabStop(root)

			const target = sameControl(next, row, lost)

			return target instanceof HTMLElement && isTabbable(target)
				? target
				: (getTabbableElements(next)[0] ?? null)
		},
	})
}
