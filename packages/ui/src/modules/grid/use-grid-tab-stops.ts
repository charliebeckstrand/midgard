'use client'

import type { RefObject } from 'react'
import { useEffect } from 'react'
import { focusDropped } from '../../primitives/focus/focus-dropped'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import {
	closestFloatingPortal,
	referenceOpenedWithin,
} from '../../utilities/floating-portal-registry'
import {
	GRID_CELL_ATTR,
	entryScope,
	inSurfaceOver,
	pinControls,
	unpinControls,
} from './engine/grid-cell-controls'

/**
 * The part of `table` that focus on `target` opens to Tab (see
 * {@link entryScope}), or `null` for none. It is `undefined` for focus in a
 * floating surface that a control of the grid opened, such as the panel of a
 * listbox, because the surface gives focus back to that control. The open part
 * then stays as it is.
 */
function scopeFor(target: EventTarget | null, table: HTMLTableElement): Element | null | undefined {
	if (target instanceof Element && table.contains(target)) {
		return target === table ? null : entryScope(target, table)
	}

	const portal = closestFloatingPortal(target)

	return portal && referenceOpenedWithin(table, portal) ? undefined : null
}

/**
 * The elements that a batch of mutation records names: the target of each
 * changed attribute, and each added element. An element that the same batch
 * removed and added only moved, as a sort moves a row. Its controls keep their
 * state, so it is not one of them.
 */
function changedElements(records: MutationRecord[]): Set<Element> {
	const moved = new Set<Node>()

	for (const record of records) for (const node of record.removedNodes) moved.add(node)

	const changed = new Set<Element>()

	for (const record of records) {
		if (record.type === 'attributes') changed.add(record.target as Element)

		for (const node of record.addedNodes) {
			if (node instanceof Element && !moved.has(node)) changed.add(node)
		}
	}

	return changed
}

/**
 * Keeps a grid one tab stop. The controls in each cell of the keyboard cursor
 * leave the tab order (see {@link pinControls}), so Tab and Shift+Tab leave
 * the grid in one press. The tab stop is the `<table>`. The cursor reaches
 * each cell, and Enter or F2 moves focus to the controls of the active cell
 * (see `useGridNavigation`). `enabled` false turns the walk off. The band of
 * the column groups is the exception. The cursor does not reach it, so the
 * collapse button of each group stays in the tab order.
 *
 * The part that holds focus keeps its controls in the tab order, so Tab moves
 * through them, and from the last one out of the grid. Focus in a floating
 * surface that a control of the grid opened, such as the panel of a listbox,
 * keeps that part open to Tab, because the surface gives focus back to it.
 * Any other move of focus out of the grid closes the part. When the part that
 * holds focus leaves the document, as a removed row does, the `<table>` of the
 * cursor takes focus back.
 *
 * The walk runs again when the parts or their controls change, as rows mount,
 * a control swaps for another, or a control leaves `disabled`. It visits only
 * the elements that changed.
 *
 * @param onLeave - Runs when focus goes from the grid to an element outside it,
 *   and from a floating surface over the grid to the page. The surface sends the
 *   `<table>` no blur, so the cursor learns of that second move here. Keep its
 *   identity stable.
 * @internal
 */
export function useGridTabStops(
	tableRef: RefObject<HTMLTableElement | null>,
	enabled: boolean,
	onLeave: () => void,
): void {
	useEffect(() => {
		const table = tableRef.current

		if (!enabled || !table) return

		// The part of the grid that is open to Tab: the cell that holds focus, or
		// the row of the new-row slot. `null` while the grid's own tab stop, or
		// nothing in the grid, holds focus.
		let entered: Element | null = null

		// The element in the grid that holds focus, or that held it last while
		// focus stays in the grid or in a floating surface of the grid. `null`
		// once focus leaves the grid.
		let focused: Element | null = null

		// Whether focus is in the grid, or in a floating surface that it went to
		// from the grid (see `inSurfaceOver`).
		let held = false

		// The walk visits each of `roots` that is in the document, and each element
		// that a pending record names: a commit can change the rows and move focus
		// in one task, before the observer runs. The walk writes only the
		// attributes that differ, and it drops the records of its own writes, so
		// they start no second walk.
		const normalize = (watcher: MutationObserver, roots: Iterable<Element | null> = [table]) => {
			const pending = changedElements(watcher.takeRecords())

			for (const root of [...roots, ...pending]) {
				if (root?.isConnected) pinControls(table, entered, root)
			}

			watcher.takeRecords()
		}

		// A control that held focus and left the document, as in a removed row, a
		// row that the window unmounts, or a control that swaps for another in its
		// cell, drops focus to the page. The `<table>`, the tab stop of the
		// cursor, then takes focus back, so the keys stay in the grid (WCAG
		// 2.4.3). The cursor stays on its cell, and the focus does not scroll the
		// window back. Both the observer and the blur read the same element, so
		// the result does not change with the browser. Returns whether it took
		// focus back.
		const regain = (): boolean => {
			if (focused === null) return false

			if (focused.isConnected || !focusDropped()) return false

			focusFromInput(table, { preventScroll: true })

			return true
		}

		// A browser that sends no blur for a removal leaves the cell open. The
		// observer then finds it gone.
		const observer = new MutationObserver((records, self) => {
			regain()

			normalize(self, changedElements(records))
		})

		const follow = (target: EventTarget | null) => {
			const next = scopeFor(target, table)

			if (next === undefined || next === entered) return

			const left = entered

			entered = next

			// Only the part that focus left and the part that it entered change.
			normalize(observer, [left, next])
		}

		const onFocusIn = (event: FocusEvent) => {
			const { target } = event

			if (target instanceof Element && table.contains(target)) focused = target
			else if (scopeFor(target, table) !== undefined) focused = null

			if (target instanceof Node && table.contains(target)) held = true
			else if (held && !inSurfaceOver(target, table)) {
				held = false

				onLeave()
			}

			follow(target)
		}

		// Focus that goes to no element, as a press on the page does, closes the
		// cell. A switch of the window keeps it, so focus comes back to the same
		// control. A browser that sends a blur for a removal sends it while the
		// control is still in the document. The removal ends in the same task, so
		// a microtask reads its result (see `regain`). The microtask reads where
		// focus is then, not the order of the events: a control that took focus
		// in the same task, as an `autoFocus` control that replaces the one that
		// left, keeps its cell open.
		const onFocusOut = (event: FocusEvent) => {
			if (event.relatedTarget !== null || !document.hasFocus()) return

			queueMicrotask(() => {
				if (regain() || table.contains(document.activeElement)) return

				focused = null

				held = false

				follow(null)
			})
		}

		document.addEventListener('focusin', onFocusIn)

		table.addEventListener('focusout', onFocusOut)

		observer.observe(table, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['tabindex', 'href', 'disabled', GRID_CELL_ATTR],
		})

		if (document.activeElement && table.contains(document.activeElement)) {
			focused = document.activeElement

			held = true
		}

		follow(document.activeElement)

		normalize(observer)

		return () => {
			observer.disconnect()

			document.removeEventListener('focusin', onFocusIn)

			table.removeEventListener('focusout', onFocusOut)

			unpinControls(table)
		}
	}, [tableRef, enabled, onLeave])
}
