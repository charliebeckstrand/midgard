'use client'

import type { ComponentProps, MouseEvent } from 'react'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useGridNavContext } from './context'
import { GRID_CELL_PROPS } from './engine/grid-cell-controls'
import { GRID_ROLE } from './engine/grid-constants'
import { fromInteractiveContent } from './engine/grid-row/cell'

/**
 * The props of the cell that holds the cursor stop of a one-stop row: the
 * leading cell of a group header (client or manual) or of a group total, or
 * the cell of a detail panel. An aggregate cell beside it takes none. The
 * props are the element id that `aria-activedescendant` names, the `gridcell`
 * role, and a press that seats the cursor on the stop. A press on interactive
 * content in the cell, such as the header's toggle or a control in a panel,
 * stands down, as on a data cell. A press in a grid nested in a panel also
 * stands down, because that grid seats its own cursor. The props are empty
 * while the cursor is off.
 *
 * @internal
 */
export function useGridNavStopProps(key: string): ComponentProps<'td'> {
	const store = useGridNavContext()

	if (!store.enabled) return NO_STOP_PROPS

	return {
		id: store.stopId(key),
		role: 'gridcell',
		...GRID_CELL_PROPS,
		onMouseDown: (event: MouseEvent<HTMLTableCellElement>) => {
			const target = event.target instanceof Node ? event.target : null

			if (!target || !event.currentTarget.contains(target) || fromInteractiveContent(target)) return

			const grid = event.currentTarget.closest<HTMLElement>(GRID_ROLE)

			const element = target instanceof Element ? target : target.parentElement

			if (element?.closest(GRID_ROLE) !== grid) return

			// As on a data cell, the pressed cell is in view, so the focus does not scroll.
			focusFromInput(grid, { preventScroll: true })

			store.seatStop(key)
		},
	}
}

/** The props of a one-stop cell while the cursor is off: none. @internal */
const NO_STOP_PROPS: ComponentProps<'td'> = {}
