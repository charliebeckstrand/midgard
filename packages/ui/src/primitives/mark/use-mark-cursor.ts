'use client'

import { useCallback } from 'react'
import { k } from '../../recipes/kata/mark'
import { useMarkMotionReader } from './context'
import { dropMark, moveMark } from './mark-travel'

/**
 * The cursor mark of a list whose roving code marks the active row with
 * `data-active` on the DOM, such as a combobox list or a command palette. One
 * mark moves to the active row, and travels from the row that was active, so a
 * move of the cursor renders no row. When no row is active, the mark leaves
 * the list. The mark paints the wash and the outline of the cursor
 * (`k.cursor` of the mark kata). Each row is `relative` (`hannou.active`), so
 * the mark fills its row. Give the list `isolate`: the mark is `-z-1`, so it
 * paints under the content of each row and over the panel.
 * The mark follows only an option (`[role="option"]`), because other elements
 * in a row can use `data-active` for other states.
 *
 * @remarks The mark is an element that the hook makes, not one that React
 * renders. A `MutationObserver` reads each change of `data-active` in the list.
 * Its callback runs before the next paint, so the mark never paints on a row
 * that is not active. The cursor never paints on the server, because a list
 * opens on the client.
 * @returns A ref for the element of the list.
 * @internal
 */
export function useMarkCursor() {
	const motion = useMarkMotionReader()

	return useCallback(
		(list: HTMLElement | null) => {
			if (list === null) return undefined

			const marker = document.createElement('span')

			marker.dataset.slot = 'mark'

			marker.setAttribute('aria-hidden', 'true')

			marker.className = k().cursor

			const follow = () => {
				const row = list.querySelector('[role="option"][data-active]')

				if (row === null) dropMark(marker)
				else moveMark(marker, row, 'y', motion())
			}

			follow()

			const observer = new MutationObserver(follow)

			observer.observe(list, { subtree: true, childList: true, attributeFilter: ['data-active'] })

			return () => {
				observer.disconnect()

				dropMark(marker)
			}
		},
		[motion],
	)
}
